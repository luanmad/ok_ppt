# OK PPT 部署手册：macOS + Docker Desktop

适用版本：仓库 `main`（2026-12-02）
部署形态：Docker Desktop 内运行 Docker Compose 双容器（NestJS API + Nginx 静态站），数据目录绑定到 Mac 本机。
适用场景：本地验收、设计/运营演示、内网单机使用。

> 正式公网生产建议使用 Ubuntu 24.04 服务器 + HTTPS，参见 [`部署-Ubuntu24.04-Docker.md`](部署-Ubuntu24.04-Docker.md)。Mac 版默认只监听 `127.0.0.1:8080`，不对局域网/公网开放。

---

## 1. 先确认这 5 件事

1. **数据不在 Git 里。** 当前约 3,821 条在架资料、6,548 个原件文件、24,473 张预览图；原件约 16.7 GB，预览与上传约 5.2 GB，合计约 22 GB。
2. **Docker Desktop 需要预留磁盘。** 建议至少 60 GB 可用空间（22 GB 数据 + 镜像/构建缓存 + 备份）。
3. **8080 仅绑定本机回环地址。** `deploy/docker-compose.yml` 使用 `127.0.0.1:8080:80`，浏览器请访问 `http://localhost:8080`；不要用 `http://Mac的局域网IP:8080` 登录。
4. **登录 Cookie 是 `Secure`。** 本机 `localhost` 可正常使用；如果用局域网 IP 或公网 IP 访问，浏览器会拒绝登录态。需要给别人访问时，请加 HTTPS 反向代理，或改用 Ubuntu 生产部署。
5. **预览生成已内置到 API 镜像。** 镜像包含 LibreOffice Impress、PyMuPDF、Pillow、中文字体和预览脚本，详情页“立即生成预览”可在容器内完成；Word 预览仍走导入流水线。Apple Silicon 上建议给 Docker Desktop 至少 8 GB 内存。

### 架构

```text
Mac 浏览器
  │ http://localhost:8080
  ▼
Docker Desktop
  ├─ okppt-web（Nginx：前端 + /api 反代）
  │    │ http://api:3000
  │    ▼
  └─ okppt-api（NestJS）
       ├─ ~/ok-ppt/data/db/app.db
       ├─ ~/ok-ppt/data/materials/ppt
       ├─ ~/ok-ppt/data/materials/preview
       └─ ~/ok-ppt/data/materials/uploads
```

---

## 2. Mac 环境要求

| 项目 | 建议 |
| --- | --- |
| macOS | 13 Ventura 及以上 |
| 芯片 | Apple Silicon（M1/M2/M3/M4）或 Intel 均可 |
| Docker Desktop | 4.30+，启用 Docker Compose v2 |
| Docker 资源 | ≥ 4 CPU、≥ 8 GB 内存、≥ 60 GB 磁盘 |
| 目录位置 | 放在 `~/ok-ppt`，不要放 iCloud Drive、外接机械盘或网络盘 |

Apple Silicon 会构建 `linux/arm64` 镜像，Node 与 Nginx 官方镜像均支持；不需要 `--platform`。如果误用了 x86 镜像，容器会走 Rosetta，速度明显变慢。

---

## 3. 安装 Docker Desktop

1. 从 Docker 官网下载对应芯片的 Docker Desktop for Mac。
2. 拖入 Applications，首次打开授权，等待 Docker Engine 启动。
3. 菜单栏鲸鱼图标变绿后，终端确认：

```bash
docker version
docker compose version
```

4. Docker Desktop → Settings → Resources：
   - Memory 至少 8 GB；
   - Disk image size 至少 60 GB；
   - 如果资料放在非默认目录，在 File sharing 中加入该目录（放在 `~/ok-ppt` 时通常无需额外配置）。

---

## 4. 获取代码

```bash
mkdir -p ~/ok-ppt
cd ~/ok-ppt
git clone https://github.com/luanmad/ok_ppt.git .
git log -1 --oneline
```

如果 `~/ok-ppt` 已存在，先确认里面没有未提交改动，再决定是否复用。

---

## 5. 准备数据目录

### 5.1 创建骨架

```bash
cd ~/ok-ppt
mkdir -p data/db data/materials/ppt data/materials/preview \
  data/materials/uploads data/tmp
```

### 5.2 搬入已有数据

`data/` 不会随 Git 下载，必须单独复制。目录对应关系：

| 内容 | 目标位置 |
| --- | --- |
| SQLite | `data/db/app.db` |
| 原始 PPT | `data/materials/ppt/`，保留 `file_key` 的相对层级 |
| 预览图 | `data/materials/preview/<code>/p*.jpg` |
| 后台上传、配套 Word、Logo | `data/materials/uploads/` |
| 临时目录 | `data/tmp/`，空目录即可 |

**方式 A：从已有 Linux 服务器拉取（推荐）**

```bash
cd ~/ok-ppt

# 先停源站，再在源站做 sqlite3 .backup，避免 WAL 未落盘
ssh deploy@SERVER "sqlite3 /srv/ok-ppt/data/db/app.db \".backup '/tmp/okppt-app.db'\""
scp deploy@SERVER:/tmp/okppt-app.db data/db/app.db

rsync -av --progress \
  deploy@SERVER:/srv/ok-ppt/data/materials/ppt/ data/materials/ppt/
rsync -av --progress \
  deploy@SERVER:/srv/ok-ppt/data/materials/preview/ data/materials/preview/
rsync -av --progress \
  deploy@SERVER:/srv/ok-ppt/data/materials/uploads/ data/materials/uploads/
```

> 示例里的 `deploy@SERVER` 是 SSH 用户和主机占位，替换成实际账号与地址。

**方式 B：从当前 Windows 机器搬（移动硬盘 / 局域网）**

当前 Windows 的 `data/materials` 里只有预览图和上传目录，原始 PPT 在：

```text
D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本
```

需要把该目录**里面的内容**放到 Mac 的 `data/materials/ppt/`，保留：

```text
9000份专业职业生涯规划书【word➕ppt】成品/
通用【PPT】模板(成长&就业赛道均可用)/
```

不要再多套一层源目录，否则数据库里的 `file_key` 会找不到文件。6,500 多个小文件建议打包后拷贝，避免逐个 `scp`：

```bash
# Windows Git Bash 示例
tar -cf okppt-materials.tar \
  -C "/d/BaiduNetdiskDownload/music/高清/2025职业生涯规划书/2025职业生涯规划书 - 副本" .

# 传到 Mac 后
tar -xf okppt-materials.tar -C ~/ok-ppt/data/materials/ppt
```

数据库请先在 Windows 本机停止 API 后做 `sqlite3 .backup`，把生成的单个 `.db` 文件拷到 Mac；不要直接拷贝正在写入的 `app.db` 和 `-wal`。

### 5.3 核对

```bash
cd ~/ok-ppt
sqlite3 data/db/app.db "select count(*) from materials where status='enabled';"
find data/materials/ppt -type f | wc -l
find data/materials/preview -mindepth 1 -maxdepth 1 -type d | wc -l
du -sh data
```

参考值：在架资料 `3821`，原件约 `6,548` 个文件，预览目录约 `1,943` 个，总数据约 `22 GB`。

> Docker Desktop 会通过文件共享层读取这些文件；首次扫描 2 万多个预览图可能较慢。把数据放本机 APFS 分区，不要放外接盘/iCloud。

---

## 6. 本机环境变量

```bash
cd ~/ok-ppt
cp deploy/.env.production.example deploy/.env.production
chmod 600 deploy/.env.production
```

生成两个密钥：

```bash
openssl rand -hex 32   # JWT_SECRET
openssl rand -hex 32   # SETTINGS_SECRET
```

### 6.1 本机验收配置

编辑 `deploy/.env.production`：

```dotenv
APP_ORIGINS=http://localhost:8080
ADMIN_EMAIL=admin@okppt.local
ADMIN_PASSWORD=换成本机测试密码
JWT_SECRET=<第一段随机值>
SETTINGS_SECRET=<第二段随机值>

# 本机没有配 SMTP 时，允许验证码回显/打日志
MAIL_DEV_FALLBACK=true
CAPTCHA_DEBUG=true
CAPTCHA_ENABLED=true
```

`CAPTCHA_DEBUG=true` 会在登录页显示图形验证码、接口回传邮箱验证码，**仅限本机验收，不能用于公网**。管理员登录本身不依赖邮箱，配好 SMTP 前也可以直接进后台。

### 6.2 接入真实邮件

把 `MAIL_DEV_FALLBACK` 改回 `false`、`CAPTCHA_DEBUG` 改回 `false`，并填写：

```dotenv
SMTP_HOST=smtp.163.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=你的发件邮箱
SMTP_AUTH_CODE=163邮箱授权码
MAIL_FROM_NAME=职业规划资料站
```

也可以在首次登录后台后，在「站点设置 → 注册邮件发送」里填写；后台保存的授权码会用 `SETTINGS_SECRET` 加密，之后不要更换该密钥。

---

## 7. 构建、初始化、启动

所有命令在 `~/ok-ppt` 执行。

### 7.1 构建

```bash
docker compose -f deploy/docker-compose.yml build
```

Apple Silicon 首次构建会拉取 arm64 基础镜像；如果 Docker Hub 超时，检查代理或配置可信镜像加速，不要反复重试到超时。

### 7.2 初始化数据库

已有 `app.db`：

```bash
docker compose -f deploy/docker-compose.yml run --rm api npx prisma migrate deploy
```

空库首次安装，额外执行一次种子：

```bash
docker compose -f deploy/docker-compose.yml run --rm api npx prisma db seed
```

不要在 API 已运行时执行迁移；先 `stop`，否则 SQLite 可能报 `database is locked`。

### 7.3 启动

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml ps
```

查看日志：

```bash
docker compose -f deploy/docker-compose.yml logs -f api
```

本机验证：

```bash
curl -fsS http://localhost:8080/api/site | head -c 300
```

浏览器打开 `http://localhost:8080`。空库首次安装时用 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 登录后台；迁移已有数据库时请用原站现有管理员账号，环境变量里的 `ADMIN_PASSWORD` 不会覆盖旧密码。

> 如果 Safari 登录后立即掉线、Chrome 正常，优先用 Chrome；仍异常时用 HTTPS（见第 8 节）。`NODE_ENV=production` 会设置 `Secure` Cookie，局域网 IP 的 HTTP 访问一定不可用。

---

## 8. 局域网访问与 HTTPS

默认只允许本机 `localhost`。如果要让同一局域网的另一台设备访问：

1. 不建议把 compose 的端口改成 `0.0.0.0:8080` 后直接用 HTTP 登录；
2. 推荐在本机加一层 TLS 反向代理（Nginx / Caddy / Cloudflare Tunnel），再由它转发 `http://127.0.0.1:8080`；
3. 正式对外服务请直接使用 Ubuntu 服务器方案。

一个最小 Caddy 方案（本机已安装 Caddy）：

```caddyfile
ppt.local {
    reverse_proxy 127.0.0.1:8080
}
```

如果使用自签证书，浏览器需要先信任证书；否则登录态仍可能异常。不要把 8080 直接映射到公网。

---

## 9. 预览生成与宿主机补图（可选）

API 镜像已内置 LibreOffice Impress、PyMuPDF、Pillow、中文字体和预览脚本，容器内“立即生成预览”可直接使用。已有预览图直接读取；没有预览的 PPT 点击按钮后通常 30–120 秒完成，期间详情页显示进度。

首次使用建议先确认容器内环境：

```bash
docker compose -f deploy/docker-compose.yml exec api soffice --version
docker compose -f deploy/docker-compose.yml exec api \
  /opt/venv/bin/python -c "import pymupdf, PIL; print(pymupdf.__version__)"
```

如果容器内生成失败，先看 `api` 日志：

```bash
docker compose -f deploy/docker-compose.yml logs -f api
```

需要临时排障或在容器外批量补图时，再在 Mac 宿主机安装工具：

```bash
brew install --cask libreoffice
brew install python
python3 -m venv .venv-preview
.venv-preview/bin/pip install pymupdf pillow
```

确认 LibreOffice CLI：

```bash
ls -l /Applications/LibreOffice.app/Contents/MacOS/soffice
```

停 API，准备宿主机脚本读取的环境文件（绝对路径）：

```bash
cd ~/ok-ppt
docker compose -f deploy/docker-compose.yml stop api

cat > apps/api/.env <<EOF
STORAGE_MODE=copy
MATERIALS_ROOT=$HOME/ok-ppt/data/materials/ppt
UPLOAD_ROOT=$HOME/ok-ppt/data/materials/uploads
PREVIEW_ROOT=$HOME/ok-ppt/data/materials/preview
TMP_ROOT=$HOME/ok-ppt/data/tmp
EOF
```

> 如果 `apps/api/.env` 已存在，先备份；这个文件不参与容器运行，只供宿主机脚本使用。

执行单份或批量：

```bash
cd ~/ok-ppt
SOFFICE_BIN=/Applications/LibreOffice.app/Contents/MacOS/soffice \
  .venv-preview/bin/python scripts/export-previews.py --codes PPT00010

# 按分类 / 数量批量，见脚本帮助
.venv-preview/bin/python scripts/export-previews.py --help

docker compose -f deploy/docker-compose.yml start api
```

Word 预览由导入流水线生成，不走这里；新增 Word 需要 WPS/Word 或 LibreOffice 导入流程。

---

## 10. 日常运维

### 10.1 日志与状态

```bash
cd ~/ok-ppt
docker compose -f deploy/docker-compose.yml ps
docker compose -f deploy/docker-compose.yml logs --tail=200 api
docker compose -f deploy/docker-compose.yml logs --tail=100 web
docker stats --no-stream okppt-api okppt-web
```

### 10.2 停止与重启

```bash
docker compose -f deploy/docker-compose.yml stop
docker compose -f deploy/docker-compose.yml start
docker compose -f deploy/docker-compose.yml restart api
```

`stop` 不会删除数据；不要随手执行 `down -v`。当前 compose 使用宿主机绑定目录，不是匿名卷，但养成习惯仍应避免 `-v`。

### 10.3 备份

```bash
cd ~/ok-ppt
mkdir -p backups

sqlite3 data/db/app.db ".backup 'backups/app-$(date +%F).db'"
tar czf "backups/preview-$(date +%F).tar.gz" -C data/materials preview
tar czf "backups/uploads-$(date +%F).tar.gz" -C data/materials uploads
```

原件 `data/materials/ppt` 约 16.7 GB，首次全量备份到另一块盘或 NAS；之后原件基本不变，只需备份数据库、预览、上传目录。

### 10.4 升级

```bash
cd ~/ok-ppt

# 1. 备份数据库
sqlite3 data/db/app.db ".backup 'backups/app-before-upgrade.db'"

# 2. 停服务，释放 SQLite 锁
docker compose -f deploy/docker-compose.yml stop

# 3. 更新代码与镜像
git pull
docker compose -f deploy/docker-compose.yml build

# 4. 迁移
docker compose -f deploy/docker-compose.yml run --rm api npx prisma migrate deploy

# 5. 启动
docker compose -f deploy/docker-compose.yml up -d

curl -fsS http://localhost:8080/api/site | head -c 200
```

不要每次升级都跑 `db seed`。

### 10.5 清理构建缓存

磁盘紧张时：

```bash
docker system df
docker builder prune
```

不要执行 `docker system prune -a --volumes`，会删掉其他项目镜像/卷，且可能误伤数据。

---

## 11. 排障

| 现象 | 原因 / 处理 |
| --- | --- |
| `Cannot connect to the Docker daemon` | Docker Desktop 未启动，等鲸鱼图标稳定后重试 |
| `port is already allocated` | 8080 被占用：`lsof -nP -iTCP:8080 -sTCP:LISTEN`，先停掉占用进程 |
| 容器启动后立刻退出 | `docker compose logs api`；常见是 `deploy/.env.production` 不存在、数据库为空或迁移未执行 |
| 页面打开但登录失败 | 用了 `http://Mac的IP:8080`；改用 `http://localhost:8080`，或按第 8 节加 HTTPS |
| 8080 从局域网访问不到 | 这是有意设计：端口绑定 `127.0.0.1`；不要为图方便直接改成 `0.0.0.0` |
| 文件共享很慢 / CPU 高 | 22 GB、2.4 万文件放在外接盘或 iCloud；移到本机 `~/ok-ppt`，并确认 Docker Desktop File sharing 设置 |
| 上传 413 | 先看 `web` 容器内的 `client_max_body_size 120m`；如果前置了 Caddy/Nginx，也要同步调大 |
| 下载 404 / 0 字节 | `data/materials/ppt` 层级不对，或 `data/materials` 没挂到 `web`；检查 `/data/materials/ppt/<file_key>` |
| `database is locked` | API 在跑时做迁移，或误开了两个 API；保持单副本，迁移前 `stop` |
| 立即生成预览失败 | 先看 `docker compose logs api` 和容器内 `soffice --version`；仍失败时按第 9 节在宿主机补图 |
| 磁盘不足 | `docker system df`、`docker builder prune`；备份移到外接盘/NAS |

常用检查：

```bash
docker compose -f deploy/docker-compose.yml exec web \
  sh -c 'ls -l /data/materials/ppt | head'

docker compose -f deploy/docker-compose.yml exec api \
  sh -c 'ls -l /app/data/db/app.db /app/data/materials/preview | head'
```

---

## 12. 本机验收清单

- [ ] Docker Desktop 正常运行，Docker 资源 ≥ 8 GB 内存 / ≥ 60 GB 磁盘
- [ ] `~/ok-ppt/data` 下数据库、原件、预览、上传四类数据齐全
- [ ] `deploy/.env.production` 已创建，`JWT_SECRET` / `SETTINGS_SECRET` 已换随机值
- [ ] 已执行 `prisma migrate deploy`；只有空库才执行过 `db seed`
- [ ] `http://localhost:8080/api/site` 返回 200，`stats.materialCount` 为 `3821`
- [ ] 首页、专业分类、搜索、详情预览、下载可用
- [ ] 管理员登录、后台设置、Logo 上传、资料上传可用
- [ ] 游客 / 普通会员 / VIP / 超管四种角色各验证一次
- [ ] `sqlite3 data/db/app.db ".backup ..."` 备份成功
- [ ] 选一份没有预览的 PPT 点“立即生成预览”，容器内成功产出 `p1.jpg` 并回填页数
- [ ] 未把 8080 暴露到公网，正式发布改用 Ubuntu + HTTPS 方案

---

## 13. 离线镜像包（Apple 芯片）

如果拿到已经构建好的镜像包，不需要再执行 `--build`，按下面步骤加载：

```bash
# 1. 确认包内镜像架构是 arm64
shasum -a 256 -c SHA256SUMS.txt
docker load -i okppt-images-arm64-20261202.tar.gz
docker image inspect okppt-api:20261202 --format '{{.Architecture}} {{.Os}}'
docker image inspect okppt-web:20261202 --format '{{.Architecture}} {{.Os}}'
# 期望输出均为 arm64 linux

# 2. 镜像已包含 LibreOffice/PyMuPDF/预览脚本，直接启动
cd ~/ok-ppt
docker compose -f deploy/docker-compose.yml up -d
```

`deploy/docker-compose.yml` 已固定 `image: okppt-api:20261202`、`image: okppt-web:20261202`。仓库源码里的这份编排同时保留 `build` 配置，方便重新构建；离线包里的编排只保留 `image`，不包含 `build`。**有镜像包时不要加 `--build`**，否则 Docker 会重新构建并拉取依赖。数据目录、环境变量、迁移步骤仍按第 5～7 节执行。

包内镜像与本次预览改造是同一次构建，`scripts/export-previews.py`、API 环境变量与前端静态文件保持一致；换包时要连 `docker-compose.yml` 一起替换。
