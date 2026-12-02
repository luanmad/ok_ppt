# OK PPT 部署手册：Ubuntu 24.04 + Docker

适用版本：仓库 `main`（2026-12-02）
部署形态：Docker Compose 双容器（NestJS API + Nginx 静态站），SQLite 与资料目录通过宿主机 `data/` 挂载。
适用场景：正式生产、单机长期运行。

---

## 1. 部署前必须知道的 5 件事

1. **资料不在 Git 仓库里。** 当前约 3,821 条在架资料、6,548 个原件文件、24,473 张预览图；原件约 16.7 GB，预览与上传约 5.2 GB，部署数据合计约 22 GB，必须单独同步。
2. **单机 SQLite，不要横向扩容。** `api` 只能跑 1 个副本，多个容器同时写 SQLite 会锁库。
3. **预览生成已内置到 API 镜像。** 镜像包含 LibreOffice Impress、PyMuPDF、Pillow、中文字体和 `scripts/export-previews.py`，详情页“立即生成预览”可在容器内完成。Word 预览仍由导入流水线生成，不在这个接口里处理。
4. **正式访问必须走 HTTPS。** `NODE_ENV=production` 时登录 Cookie 带 `Secure`，用 `http://服务器IP:8080` 登录会失败。调试请用 SSH 端口转发到本机 `localhost`，正式环境按第 8 节配 HTTPS。
5. **8080 只监听回环地址。** `deploy/docker-compose.yml` 已固定为 `127.0.0.1:8080:80`，外网不能直连；由宿主机 Nginx / Caddy 反向代理并终止 TLS。

### 架构

```text
浏览器
  │ HTTPS 443
  ▼
宿主机 Nginx（TLS、域名、上传大小限制）
  │ http://127.0.0.1:8080
  ▼
okppt-web（Nginx 容器：前端静态文件 + /api 反向代理）
  │ 容器网络 http://api:3000
  ▼
okppt-api（NestJS）
  ├─ /app/data/db/app.db（SQLite）
  ├─ /app/data/materials/ppt（原件，只读挂载给 web）
  ├─ /app/data/materials/preview（预览图）
  └─ /app/data/materials/uploads（后台 Logo / Word / 上传）
```

---

## 2. 服务器规格与目录

建议：

| 项目 | 最低 | 推荐 |
| --- | --- | --- |
| CPU / 内存 | 2C4G | 4C8G |
| 系统盘 | 40 GB | 60 GB |
| 资料盘 | 与系统盘合计 ≥ 40 GB 空闲 | 独立数据盘 |
| 系统 | Ubuntu 24.04 LTS x86_64 / arm64 | 同左 |

目录约定，下文的 `/srv/ok-ppt` 可按需替换：

```text
/srv/ok-ppt/
├── apps/                  # 代码
├── deploy/
│   ├── docker-compose.yml
│   └── .env.production    # 自己创建，权限 600
└── data/
    ├── db/app.db
    ├── materials/
    │   ├── ppt/           # 原始 PPT，保留原目录层级
    │   ├── preview/       # 预览图 <code>/p1.jpg...
    │   └── uploads/       # 后台上传、配套 Word、Logo
    └── tmp/
```

> 原件目录必须保留数据库 `file_key` 的相对层级。当前库里的 `file_key` 形如 `9000份专业职业生涯规划书【word➕ppt】成品/...`、`通用【PPT】模板.../...`，所以这些子目录要原样放到 `data/materials/ppt/` 下。

---

## 3. 安装 Docker（Ubuntu 24.04）

```bash
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker

docker version
docker compose version
```

如果 `docker pull` 卡在 Docker Hub，可在 `/etc/docker/daemon.json` 配公司/云厂商的镜像加速地址后执行 `sudo systemctl restart docker`。不要使用来路不明的公共加速站。

设置时区，避免写请求时间戳校验偏移：

```bash
sudo timedatectl set-timezone Asia/Shanghai
timedatectl status
```

---

## 4. 获取代码

```bash
sudo mkdir -p /srv/ok-ppt
sudo chown "$USER":"$USER" /srv/ok-ppt

git clone https://github.com/luanmad/ok_ppt.git /srv/ok-ppt
cd /srv/ok-ppt
git log -1 --oneline
```

---

## 5. 准备 `data/`（关键步骤）

### 5.1 目录骨架

```bash
sudo apt install -y rsync sqlite3
cd /srv/ok-ppt
mkdir -p data/db data/materials/ppt data/materials/preview \
  data/materials/uploads data/tmp
```

### 5.2 迁移已有站点数据（推荐）

先在**源机器停止写入**（停掉 API / 本地站点），避免 SQLite WAL 不一致。然后：

**A. 数据库做一致性备份，不要直接复制正在写入的 `app.db`**

源机器有 `sqlite3` 时：

```bash
sqlite3 data/db/app.db ".backup '/tmp/okppt-app.db'"
```

没有 `sqlite3` 时用 Python：

```bash
python - <<'PY'
import sqlite3
src = sqlite3.connect('data/db/app.db')
dst = sqlite3.connect('/tmp/okppt-app.db')
with dst:
    src.backup(dst)
src.close(); dst.close()
PY
```

把 `/tmp/okppt-app.db` 传到服务器并命名为 `data/db/app.db`。不要同时复制 `app.db-wal` / `app.db-shm`。

**B. 原件目录同步到 `data/materials/ppt`**

当前项目的 `MATERIALS_ROOT` 指向 `D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本`，其下有两个关键子目录：

- `9000份专业职业生涯规划书【word➕ppt】成品/`
- `通用【PPT】模板(成长&就业赛道均可用)/`

要把 **`MATERIALS_ROOT` 里面的内容**同步到 `data/materials/ppt/`，不是把父目录再套一层。

Linux / macOS 源机：

```bash
rsync -av --progress "$MATERIALS_ROOT/" \
  deploy@SERVER:/srv/ok-ppt/data/materials/ppt/
```

> `deploy@SERVER` 是 SSH 用户与主机占位，按实际账号/地址替换。

Windows 源机（Git Bash / WSL 示例）：

```bash
rsync -av --progress \
  "/d/BaiduNetdiskDownload/music/高清/2025职业生涯规划书/2025职业生涯规划书 - 副本/" \
  deploy@SERVER:/srv/ok-ppt/data/materials/ppt/
```

没有 `rsync` 时，用移动硬盘或打包后 `scp`，但一定要保留中文目录层级。

**C. 同步预览图、上传目录**

```bash
rsync -av --progress data/materials/preview/ \
  deploy@SERVER:/srv/ok-ppt/data/materials/preview/

rsync -av --progress data/materials/uploads/ \
  deploy@SERVER:/srv/ok-ppt/data/materials/uploads/
```

**D. 服务器上核对数量**

```bash
cd /srv/ok-ppt
sqlite3 data/db/app.db "select count(*) from materials where status='enabled';"
find data/materials/ppt -type f | wc -l
find data/materials/preview -mindepth 1 -maxdepth 1 -type d | wc -l
du -sh data/materials/ppt data/materials/preview data/materials/uploads
```

当前基线参考值：在架资料 `3821`，原件约 `6,548` 个文件，预览目录约 `1,943` 个，总数据约 `22 GB`。

### 5.3 从零建空站

如果只是验收空站，可跳过 5.2，直接按第 7 节初始化数据库；然后在后台建分类、上传资料。注意：空站没有现成的 3,821 条目录数据。

---

## 6. 生产环境变量

```bash
cd /srv/ok-ppt
cp deploy/.env.production.example deploy/.env.production
chmod 600 deploy/.env.production
```

生成两个独立密钥：

```bash
openssl rand -hex 32   # JWT_SECRET
openssl rand -hex 32   # SETTINGS_SECRET
```

编辑 `deploy/.env.production`，至少修改：

```dotenv
APP_ORIGINS=https://ppt.example.com
ADMIN_EMAIL=admin@your-domain.com
ADMIN_PASSWORD=换成一个强密码
JWT_SECRET=<第一段随机值>
SETTINGS_SECRET=<第二段随机值>
SMTP_AUTH_CODE=<163 邮箱授权码，不是登录密码>
MAIL_DEV_FALLBACK=false
CAPTCHA_DEBUG=false
```

注意：

- `DATABASE_URL`、`STORAGE_MODE`、`MATERIALS_ROOT`、`UPLOAD_ROOT`、`PREVIEW_ROOT`、`TMP_ROOT`、`ACCEL_REDIRECT` 已由 compose 固定为容器内路径，不要在 `.env.production` 里改成宿主机路径。
- `SETTINGS_SECRET` 用于加密后台保存的邮件授权码；上线后不要再随意更换，否则已保存的授权码无法解密。
- `ADMIN_PASSWORD` 只在**空库第一次 seed** 时生效，已有库不会覆盖现有管理员密码。
- `APP_ORIGINS` 用正式域名；多个来源用英文逗号分隔。

---

## 7. 构建、初始化、启动

所有命令都在仓库根目录 `/srv/ok-ppt` 执行。

### 7.1 构建

```bash
docker compose -f deploy/docker-compose.yml build
```

仓库根目录已有 `.dockerignore`，不会把 `data/`、`node_modules/` 打进构建上下文。

### 7.2 初始化 / 升级数据库

**已有数据库迁移到新版本：**

```bash
docker compose -f deploy/docker-compose.yml run --rm api npx prisma migrate deploy
```

**仅空库首次安装，追加种子数据：**

```bash
docker compose -f deploy/docker-compose.yml run --rm api npx prisma db seed
```

不要在 API 已运行时执行迁移；SQLite 会报 `database is locked`。升级时先 `stop`，再迁移。

### 7.3 启动

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml ps
docker compose -f deploy/docker-compose.yml logs -f api
```

本机验证：

```bash
curl -fsS http://127.0.0.1:8080/api/site | python3 -m json.tool | head -30
```

期望返回 `success: true`，且 `stats.materialCount` 与第 5 节核对的数量一致。

### 7.4 首次登录

远程服务器未配 HTTPS 前，不要用 `http://服务器IP:8080` 登录。用 SSH 隧道把 8080 映射到本机：

```bash
ssh -N -L 8080:127.0.0.1:8080 deploy@SERVER
```

然后浏览器打开 `http://localhost:8080`。空库首次安装时用 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 登录；如果迁移的是已有数据库，请用原站现有管理员账号，`ADMIN_PASSWORD` 不会覆盖旧密码。首次登录后立即改密。

---

## 8. HTTPS（正式上线必做）

宿主机安装 Nginx 与 Certbot，容器继续只监听 `127.0.0.1:8080`：

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

创建站点配置：

```bash
sudo tee /etc/nginx/sites-available/okppt >/dev/null <<'EOF'
server {
    listen 80;
    server_name ppt.example.com;

    client_max_body_size 120m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 300s;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/okppt /etc/nginx/sites-enabled/okppt
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ppt.example.com
```

申请证书后确认：

```bash
curl -I https://ppt.example.com
curl -fsS https://ppt.example.com/api/site | head -c 200
```

然后把 `deploy/.env.production` 的 `APP_ORIGINS` 改为 `https://ppt.example.com`，重启 API：

```bash
docker compose -f deploy/docker-compose.yml up -d --force-recreate api
```

防火墙只放行 22 / 80 / 443，不要放行 8080：

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

安全验收：

```bash
# 直连内部目录必须 404
curl -o /dev/null -s -w '%{http_code}\n' https://ppt.example.com/protected/ppt/
# 正常页面必须 200
curl -o /dev/null -s -w '%{http_code}\n' https://ppt.example.com/
```

---

## 9. 日常运维

### 9.1 查看状态与日志

```bash
cd /srv/ok-ppt
docker compose -f deploy/docker-compose.yml ps
docker compose -f deploy/docker-compose.yml logs --tail=200 api
docker compose -f deploy/docker-compose.yml logs --tail=100 web
docker stats --no-stream okppt-api okppt-web
```

### 9.2 重启

```bash
docker compose -f deploy/docker-compose.yml restart api
docker compose -f deploy/docker-compose.yml restart web
```

### 9.3 备份

SQLite 使用 `.backup`，不要直接 `cp`。建议每天 03:00：

```bash
sudo apt install -y sqlite3
mkdir -p /srv/backup/okppt

sqlite3 /srv/ok-ppt/data/db/app.db \
  ".backup '/srv/backup/okppt/app-$(date +%F).db'"

tar czf /srv/backup/okppt/preview-$(date +%F).tar.gz \
  -C /srv/ok-ppt/data/materials preview
tar czf /srv/backup/okppt/uploads-$(date +%F).tar.gz \
  -C /srv/ok-ppt/data/materials uploads
```

原件 `data/materials/ppt` 约 17 GB 且基本不变，首次全量备份后做增量同步到另一块盘或对象存储即可。数据库、预览图、上传目录必须每天/每周备份。

恢复顺序：`stop` 容器 → 还原 `app.db` → 还原 `preview/`、`uploads/` → `up -d`。

### 9.4 升级

```bash
cd /srv/ok-ppt

# 1) 备份
sqlite3 data/db/app.db ".backup '/srv/backup/okppt/app-before-upgrade.db'"

# 2) 停服务，释放 SQLite 锁
docker compose -f deploy/docker-compose.yml stop

# 3) 拉代码、构建
git pull
docker compose -f deploy/docker-compose.yml build

# 4) 迁移
docker compose -f deploy/docker-compose.yml run --rm api npx prisma migrate deploy

# 5) 启动
docker compose -f deploy/docker-compose.yml up -d

# 6) 验证
curl -fsS http://127.0.0.1:8080/api/site | head -c 200
```

不要重复跑 `db seed`，除非明确要补种子数据。

### 9.5 回滚

代码回滚到上一个提交，重新构建；数据库用升级前的 `.backup` 还原。Prisma 迁移一般不做逆迁移，**数据库备份是唯一可靠回滚手段**。

```bash
git log --oneline -5
git checkout <上一个稳定提交>
docker compose -f deploy/docker-compose.yml build
docker compose -f deploy/docker-compose.yml up -d
```

---

## 10. 预览生成与新增资料

API 镜像已包含预览生成环境：LibreOffice Impress、PyMuPDF、Pillow、中文字体和 `/app/scripts/export-previews.py`。容器内 `PROJECT_ROOT=/app`、`PYTHON_BIN=/opt/venv/bin/python`，脚本写出的预览图和页数会直接落回 `data/` 挂载目录。

- 已有 `data/materials/preview/<code>/p*.jpg` 直接读取，不会重复生成；
- 没有预览的 PPT 点击“立即生成预览”，API 会在容器内启动脚本，通常 30–120 秒完成；生成期间前端显示进度；
- 一个任务会占用一部分 CPU 和内存，避免同时点几十份；服务器建议 2C4G 以上；
- Word 预览不在这里生成，仍由导入流水线处理；后台上传新 Word 后需要另跑导入脚本。

生成失败时先看这两层：

```bash
docker compose -f deploy/docker-compose.yml logs -f api
docker compose -f deploy/docker-compose.yml exec api \
  /opt/venv/bin/python -c "import pymupdf, PIL; print(pymupdf.__version__)"
```

`soffice` 是否可用：

```bash
docker compose -f deploy/docker-compose.yml exec api soffice --version
```

如果只是临时排障，也可以在**宿主机**补图；容器已内置环境时通常不需要。宿主机脚本需要自己安装工具，并暂时停 API：

```bash
sudo apt install -y python3 python3-pip libreoffice-impress \
  fonts-noto-cjk poppler-utils
python3 -m pip install --break-system-packages pymupdf pillow

cd /srv/ok-ppt
docker compose -f deploy/docker-compose.yml stop api

# 宿主机脚本读 apps/api/.env；如果该文件已存在，先备份成 apps/api/.env.host.bak
cat > apps/api/.env <<'EOF'
STORAGE_MODE=copy
MATERIALS_ROOT=/srv/ok-ppt/data/materials/ppt
UPLOAD_ROOT=/srv/ok-ppt/data/materials/uploads
PREVIEW_ROOT=/srv/ok-ppt/data/materials/preview
TMP_ROOT=/srv/ok-ppt/data/tmp
EOF

python3 scripts/export-previews.py --codes PPT00010
# 批量按分类/数量执行，参考脚本 --help

docker compose -f deploy/docker-compose.yml start api
```

---

## 11. 排障

| 现象 | 原因 / 处理 |
| --- | --- |
| `docker compose` 报找不到 `.env.production` | 必须先 `cp deploy/.env.production.example deploy/.env.production`，该文件相对 compose 目录解析 |
| `docker pull` 超时 | Docker Hub 网络问题；配置可信镜像加速或重试，不是应用配置错误 |
| 页面 502 | `api` 没起来：`docker compose logs api`；常见是数据库不存在或迁移没跑 |
| 登录成功后又变游客 | 用了 `http://服务器IP:8080`，Secure Cookie 被浏览器拒绝；改用 HTTPS 或 SSH 隧道到 localhost |
| 下载 404 / 空文件 | 检查 `data/materials/ppt` 是否保留 `file_key` 层级；`ACCEL_REDIRECT=true`；`web` 容器挂载了 `../data/materials:/data/materials:ro` |
| 上传 413 | 外层宿主机 Nginx 的 `client_max_body_size` 小于文件；后端上限 100 MB，建议 120m |
| SQLite `database is locked` | API 在跑时执行了迁移，或启动了多个 API 副本；先 `stop`，保持单副本 |
| 容器写出的文件属主是 root | 容器默认 root；需要宿主机编辑时 `sudo chown -R $USER:$USER data`，不要直接 `chmod 777` |
| 时间戳 401 | 宿主机/浏览器时间偏差超过 5 分钟；`timedatectl set-ntp true` |
| 立即生成预览失败 | 先看 `docker compose logs api`，再进容器验证 `soffice --version` 与 `pymupdf`；仍失败时按第 10 节在宿主机补图 |
| 中文文件名下载乱码 | 后端已用 RFC 5987；检查外层代理是否改写了 `Content-Disposition` |

常用检查：

```bash
docker compose -f deploy/docker-compose.yml exec web \
  sh -c 'ls -l /data/materials/ppt | head'
docker compose -f deploy/docker-compose.yml exec api \
  sh -c 'ls -l /app/data/db/app.db /app/data/materials/preview | head'
```

---

## 12. 上线检查表

- [ ] `JWT_SECRET`、`SETTINGS_SECRET` 已替换为随机值
- [ ] `deploy/.env.production` 权限 `600`，未被提交到 Git
- [ ] `ADMIN_PASSWORD` 已改，首次登录后立即修改管理员密码
- [ ] `data/db/app.db` 来自一致性备份，不是运行中直接复制
- [ ] `data/materials/ppt` 保留 `file_key` 目录层级，文件数与源站一致
- [ ] `data/materials/preview`、`uploads` 已同步
- [ ] `prisma migrate deploy` 已执行；空库才执行 `db seed`
- [ ] `http://127.0.0.1:8080/api/site` 返回 200
- [ ] HTTPS 域名可访问，`/protected/` 直连返回 404
- [ ] 游客 / 普通会员 / VIP / 超管四种状态各跑一遍列表、详情、预览、下载
- [ ] 后台设置、Logo 上传、资料上传、审计日志可用
- [ ] 选一份没有预览的 PPT 点“立即生成预览”，容器内产出 `p1.jpg` 并回填页数
- [ ] 数据库、预览图、上传目录已纳入备份
- [ ] 8080 未对公网开放

---

## 13. 附：最短命令序列（已有数据、全新服务器）

```bash
# 1. Docker 安装略（见第 3 节）
sudo mkdir -p /srv/ok-ppt && sudo chown "$USER":"$USER" /srv/ok-ppt
git clone https://github.com/luanmad/ok_ppt.git /srv/ok-ppt
cd /srv/ok-ppt
mkdir -p data/db data/materials/ppt data/materials/preview data/materials/uploads data/tmp

# 2. 同步 data（见第 5 节）
#    data/db/app.db、data/materials/ppt、preview、uploads

# 3. 环境变量
cp deploy/.env.production.example deploy/.env.production
chmod 600 deploy/.env.production
# 编辑 JWT_SECRET、SETTINGS_SECRET、APP_ORIGINS、ADMIN_PASSWORD、SMTP

# 4. 构建 + 迁移 + 启动
docker compose -f deploy/docker-compose.yml build
docker compose -f deploy/docker-compose.yml run --rm api npx prisma migrate deploy
docker compose -f deploy/docker-compose.yml up -d
curl -fsS http://127.0.0.1:8080/api/site | head -c 200

# 5. 配宿主机 Nginx + Certbot（见第 8 节）
```
