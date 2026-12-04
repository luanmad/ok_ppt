# OK PPT 生产环境部署文档

> 站点：`https://ppt.okppt.cc`
> 主机：Ubuntu Server 24.04 LTS x86_64
> 部署目录：`/opt/app/okppt-ppt`
> 形态：Nginx + Node.js 20+（推荐 22，systemd）+ SQLite + 本地私有文件
> 前置：Cloudflare 已代理域名，源站只暴露给 Cloudflare 与运维 SSH
> 适用：在已有 `kejian.okppt.cc` 的 Ubuntu 24.04 上新增本站；也可作为独立机器首次部署参考

> **重要：同机共存，不要动 kejian**
> 这台 Ubuntu 24.04 上已经运行「教学课件资源平台」`kejian.okppt.cc`，它继续保留，不替换、不迁移、不覆盖。
> 本站「职业规划资料站」是**新增站点**，只使用 `ppt.okppt.cc` 与独立目录 `/opt/app/okppt-ppt`。
> 截至 2026-12-04，`https://ppt.okppt.cc` 目前仍返回教学平台的页面，说明旧 vhost 可能带了 `ppt.okppt.cc` 别名，
> 或者命中了默认 server。上线时只新增精确匹配 `ppt.okppt.cc` 的 vhost；
> 若旧 vhost 的 `server_name` 里也写了 `ppt.okppt.cc`，只从旧 vhost 中删掉这一个别名，`kejian.okppt.cc` 保持原样。
> 不要删除 `/etc/nginx/sites-enabled/default`，也不要覆盖 kejian 的站点目录、数据库、证书或 systemd 服务。

---

## 一、目标结构与约定

| 项 | 值 |
| --- | --- |
| 站点域名 | `ppt.okppt.cc` |
| 应用目录 | `/opt/app/okppt-ppt` |
| 运行用户 | `okppt`（systemd 服务账号） |
| API 监听 | `127.0.0.1:3100` |
| 数据库 | `/opt/app/okppt-ppt/data/db/app.db`（SQLite WAL） |
| 原件 | `/opt/app/okppt-ppt/data/materials/ppt` |
| 预览图 | `/opt/app/okppt-ppt/data/materials/preview` |
| 上传素材 | `/opt/app/okppt-ppt/data/materials/uploads` |
| 临时文件 | `/opt/app/okppt-ppt/data/tmp` |
| Python venv | `/opt/app/okppt-ppt/.venv` |
| systemd 服务 | `okppt-ppt-api` |
| Nginx 站点 | `/etc/nginx/sites-available/okppt-ppt` |
| 备份目录 | `/var/backups/okppt-ppt` |

机器建议：2C4G 起步，100 GB SSD 以上；现有数据约 **28 GB**（原件 16.7 GB、预览 9.9 GB、上传 1.1 GB、数据库约 10 MB），再留 30% 余量。若经常在服务器生成预览，建议 4C8G。

时区必须是 `Asia/Shanghai`，写接口防重放依赖时间戳，偏差超过 300 秒会 401。

---

## 二、上线前准备

### 2.0 需要的信息

- 服务器公网 IP、SSH 端口、可 sudo 的用户；
- Cloudflare 账号对该域名的 DNS 与 SSL 设置权限；
- 已生成的新库快照 `app.db`（本次发布包内）；
- 开发库对应 `apps/api/.env` 中的 `SETTINGS_SECRET`（发布包已带，必须沿用，否则后台保存的 SMTP 授权码无法解密）。

### 2.1 现有站点保护（只备份，不替换）

```bash
# 1. 备份当前完整 Nginx 配置（含 kejian 与所有 server/upstream）
sudo mkdir -p /var/backups/okppt-ppt
sudo nginx -T > /var/backups/okppt-ppt/nginx-before-$(date +%F-%H%M).conf

# 2. 备份 sites-available / sites-enabled 与证书目录清单
sudo cp -a /etc/nginx/sites-available /var/backups/okppt-ppt/sites-available-$(date +%F-%H%M)
sudo cp -a /etc/nginx/sites-enabled /var/backups/okppt-ppt/sites-enabled-$(date +%F-%H%M)

# 3. 记录 kejian 的 root、proxy_pass、证书路径，部署后逐项对照
sudo grep -RInE 'server_name|root |proxy_pass|ssl_certificate' \
  /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null \
  | tee /var/backups/okppt-ppt/nginx-before.txt
```

**不要**停 kejian、**不要**删它的 vhost、**不要**用本站配置覆盖同名文件。本站 Nginx 文件名固定为 `okppt-ppt`，systemd 服务名固定为 `okppt-ppt-api`，upstream 固定为 `okppt_ppt_api`，均与旧站隔离。

### 2.2 DNS 与 Cloudflare

1. Cloudflare DNS 添加 `A ppt.okppt.cc -> 源站公网 IP`，代理状态为 **Proxied（橙色云）**；
2. SSL/TLS 模式（**区域共用，先看 kejian 当前用什么**）：
   - 现在就是 `Full`：保持 `Full`，Origin Certificate 也可用；
   - 现在是 `Full (strict)`：确认 kejian 的源站证书也受 Cloudflare 信任，否则不要为了本站切 strict；
   - 现在是 `Flexible`：不要直接切，先确认 kejian 回源方式，避免 301 循环；
3. 开启 `Always Use HTTPS`；
4. 最低 TLS 版本设为 1.2；
5. 缓存规则：`/api/*` 绕过缓存，`/assets/*` 可缓存，HTML 不缓存；
6. 如开启 Bot Fight Mode / 托管挑战，先确认登录、验证码、下载接口不被误伤。

> 源站 IP 不要写进前端、文档公开页或 Git 仓库；Cloudflare 代理的作用是隐藏源站，不是替代源站防火墙。

---

## 三、系统初始化

这台机器已有 kejian 在跑，**只装缺的组件，不做全量升级、不改现有防火墙策略**。

```bash
# 只更新软件索引，不执行 apt upgrade，避免顺带升级 Nginx/Node 影响旧站
sudo apt update

# 时区与时间同步（写接口防重放依赖时间）
sudo timedatectl set-timezone Asia/Shanghai
sudo timedatectl set-ntp true

# 查看内存；如果小于 4G，再加 swap
free -h
sudo swapon --show
```

需要 2G swap 且当前没有时：

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

防火墙只检查，不重配：

```bash
sudo ufw status verbose
# 确认 80/443/SSH 已放行即可；已有站点在跑，不要执行 ufw --force enable 或重建规则
```

### 3.1 安装运行依赖

```bash
# Nginx 已在跑就不要重装/升级，只补缺少的依赖
command -v nginx >/dev/null || sudo apt install -y nginx
sudo apt install -y sqlite3 curl ca-certificates \
  python3 python3-venv python3-pip \
  libreoffice-impress libreoffice-core fonts-noto-cjk fonts-wqy-zenhei

node -v 2>/dev/null || true
npm -v 2>/dev/null || true
sqlite3 --version
soffice --version 2>/dev/null | head -1
fc-cache -f
```

**Node 版本处理（关键）**：

- 如果 `node -v` 已经是 `v20` 或更高：直接用系统 Node，不要安装/替换全局 Node。
- 如果低于 `v20` 或没有 Node：装一份**独立 Node 22 到 `/opt/node22`**，不要覆盖 `/usr/bin/node`，避免影响 kejian。

```bash
# 仅在系统 Node < 20 时执行
cd /tmp
curl -fsSLO https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-x64.tar.xz
sudo mkdir -p /opt/node22
sudo tar -xJf node-v22.14.0-linux-x64.tar.xz -C /opt/node22 --strip-components=1
/opt/node22/bin/node -v    # 期望 v22.14.0
```

systemd 模板已把 `PATH` 指向 `/opt/node22/bin`，有独立 Node 时会优先使用它；系统 Node 已达标时也能正常回退到 `/usr/local/bin` 或 `/usr/bin`。

---

## 四、创建用户与目录

```bash
sudo useradd --system --user-group --create-home --home-dir /home/okppt --shell /usr/sbin/nologin okppt || true
sudo mkdir -p /opt/app/okppt-ppt
sudo chown -R okppt:okppt /opt/app/okppt-ppt

# Nginx 需要读取预览图与上传素材
sudo usermod -aG okppt www-data

sudo -u okppt mkdir -p \
  /opt/app/okppt-ppt/data/db \
  /opt/app/okppt-ppt/data/materials/{ppt,preview,uploads} \
  /opt/app/okppt-ppt/data/tmp/home \
  /opt/app/okppt-ppt/data/logs

sudo chmod 750 /opt/app/okppt-ppt /opt/app/okppt-ppt/data /opt/app/okppt-ppt/data/materials
```

---

## 五、上传并解压代码

推荐用离线包，不要求服务器能访问 GitHub。

### 5.1 把包传到临时目录

本地已有：

```text
release\prod-20261204\okppt-ppt-code.tar.gz
release\prod-20261204\app.db
release\prod-20261204\env.production
release\prod-20261204\data-parts\*
```

用 WinSCP / SFTP 上传到服务器同一个临时目录：

```bash
sudo mkdir -p /opt/app/okppt-ppt-upload
sudo chown "$USER":"$USER" /opt/app/okppt-ppt-upload
# 之后把文件传到 /opt/app/okppt-ppt-upload/
```

### 5.2 解压代码

```bash
sudo mkdir -p /opt/app/okppt-ppt
sudo tar -xzf /opt/app/okppt-ppt-upload/okppt-ppt-code.tar.gz \
  -C /opt/app/okppt-ppt --strip-components=1
sudo chown -R okppt:okppt /opt/app/okppt-ppt

ls -la /opt/app/okppt-ppt
# 应看到 apps、deploy、docs、package.json 等
```

### 5.3 安装依赖与 Python venv

```bash
cd /opt/app/okppt-ppt

# 系统 Node >= 20 时
sudo -u okppt npm ci

# 独立 Node 22 时改用
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm ci

sudo -u okppt python3 -m venv .venv
sudo -u okppt .venv/bin/pip install -U pip
sudo -u okppt .venv/bin/pip install pymupdf pillow python-pptx
```

> `node_modules` 不要从 Windows 复制，Prisma 引擎与二进制依赖必须在服务器重装。

---

## 六、生产环境变量

离线包已带一份可直接用的 `env.production`（沿用旧库的 `JWT_SECRET`、`SETTINGS_SECRET` 与 SMTP 授权码，确保迁移后后台邮件配置仍能解密）。

```bash
sudo install -o okppt -g okppt -m 640 \
  /opt/app/okppt-ppt-upload/env.production \
  /opt/app/okppt-ppt/apps/api/.env

sudo -u okppt nano /opt/app/okppt-ppt/apps/api/.env
```

必须确认：

| 变量 | 生产值 |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `3100` |
| `HOST` | `127.0.0.1` |
| `APP_ORIGINS` | `https://ppt.okppt.cc` |
| `DATABASE_URL` | `file:/opt/app/okppt-ppt/data/db/app.db` |
| `JWT_SECRET` | 沿用离线包值；重新生成会让现有登录态失效 |
| `SETTINGS_SECRET` | **必须沿用旧库值**，否则后台保存的 SMTP 授权码无法解密 |
| `CAPTCHA_DEBUG` | `false` |
| `MAIL_DEV_FALLBACK` | `false` |
| `MATERIALS_ROOT` | `/opt/app/okppt-ppt/data/materials/ppt` |
| `PREVIEW_ROOT` | `/opt/app/okppt-ppt/data/materials/preview` |
| `UPLOAD_ROOT` | `/opt/app/okppt-ppt/data/materials/uploads` |
| `TMP_ROOT` | `/opt/app/okppt-ppt/data/tmp` |
| `PYTHON_BIN` | `/opt/app/okppt-ppt/.venv/bin/python` |
| `ACCEL_REDIRECT` | `true` |

> `HOST=127.0.0.1` 让 API 只监听回环地址，外网只能经 Nginx 访问 3100。
> 迁站不要重新 `seed`，否则会覆盖角色/权限或创建新管理员；数据库里已有账号继续使用。

---

## 七、导入数据库与文件

### 7.1 数据库快照（WAL 安全）

本次直接使用已生成好的 `release/prod-20261204/app.db`，不要复制正在运行库的 `app.db-wal`。

如果要从当前开发库重新生成快照，用 SQLite 在线备份：

```bash
sqlite3 /当前目录/data/db/app.db ".backup '/tmp/app.db'"
```

Windows 开发机可用仓库脚本：

```powershell
python scripts/backup-db-snapshot.py `
  D:\WorkBuddy\ok_ppt\data\db\app.db `
  D:\WorkBuddy\ok_ppt\release\prod-20261204\app.db
```

上传（用 WinSCP 放到 `/opt/app/okppt-ppt-upload/app.db`），然后在服务器执行：

```bash
sudo install -o okppt -g okppt -m 640 \
  /opt/app/okppt-ppt-upload/app.db \
  /opt/app/okppt-ppt/data/db/app.db
```

### 7.2 预览图、上传素材、原件（离线分卷）

三组 tar 已按 1900MB 分卷，必须**按顺序合并**再解压；不要单独解压某个分卷。

```bash
cd /opt/app/okppt-ppt-upload

# 先校验分卷完整性（缺包/传坏会在这里报 FAILED）
sha256sum -c SHA256SUMS.txt

# 预览图（约 9.2 GB）
cat preview.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials

# 上传素材（约 1.1 GB）
cat uploads.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials

# 原件（约 16.7 GB，解压后保留两个中文顶层目录）
cat ppt.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials/ppt
```

核对目录：

```bash
ls /opt/app/okppt-ppt/data/materials/preview | head
ls /opt/app/okppt-ppt/data/materials/uploads | head
ls /opt/app/okppt-ppt/data/materials/ppt | head
# 原件下应能看到：
# 9000份专业职业生涯规划书【word➕ppt】成品
# 通用【PPT】模板(成长&就业赛道均可用)
```

> 解压后顶层目录必须与数据库 `file_key` 一致；不要给原件再套一层 `ppt/`。

### 7.3 权限与迁移

```bash
sudo chown -R okppt:okppt /opt/app/okppt-ppt/data
sudo chmod -R g+rX /opt/app/okppt-ppt/data/materials

cd /opt/app/okppt-ppt
sudo -u okppt npm run db:migrate

# 独立 Node 22 时改用：
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm run db:migrate
```

核对应与开发库基线一致：

```bash
sqlite3 /opt/app/okppt-ppt/data/db/app.db \
"select 'materials',count(*) from materials
 union all select 'pages',count(*) from material_pages
 union all select 'users',count(*) from users
 union all select 'feedbacks',count(*) from feedbacks;"
```

当前基线：资料 3822 条、预览页 70272 张、用户 6 个。

---

## 八、构建

```bash
cd /opt/app/okppt-ppt

# 系统 Node >= 20
sudo -u okppt npm run build

# 独立 Node 22
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm run build
```

产物：

- 后端：`apps/api/dist/main.js`
- 前端：`apps/web/dist/`

> 内存小于 2 GB 时 `vue-tsc` 可能 OOM；可先加 2G swap，或在本地构建后只上传 `apps/web/dist`，服务器仍需执行 API 构建与 `prisma generate`。

---

## 九、systemd 服务

```bash
cd /opt/app/okppt-ppt
sudo cp deploy/production/okppt-ppt-api.service /etc/systemd/system/okppt-ppt-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now okppt-ppt-api
sudo systemctl status okppt-ppt-api --no-pager
curl -s http://127.0.0.1:3100/api/site | head -c 200
```

日志：

```bash
sudo journalctl -u okppt-ppt-api -f
```

---

## 十、Nginx 与 HTTPS

### 10.1 证书（独立目录，不覆盖 kejian）

优先使用 Cloudflare Origin Certificate：

1. Cloudflare 控制台 → SSL/TLS → Origin Server → Create Certificate；
2. 域名填 `ppt.okppt.cc`，有效期 15 年；
3. 保存到新站独立目录：

```bash
sudo mkdir -p /etc/ssl/okppt-ppt
sudo nano /etc/ssl/okppt-ppt/origin.crt
sudo nano /etc/ssl/okppt-ppt/origin.key
sudo chmod 600 /etc/ssl/okppt-ppt/origin.key
```

没有 Origin Certificate 时，可先生成自签证书救急；只有当前区域模式是 **Full** 时才适合这样用（不要为了本站单独改区域模式）：

```bash
sudo openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
  -keyout /etc/ssl/okppt-ppt/origin.key \
  -out /etc/ssl/okppt-ppt/origin.crt \
  -subj "/CN=ppt.okppt.cc"
```

> 不要写 `/etc/ssl/okppt/`，那是旧站可能正在用的目录；本站固定 `/etc/ssl/okppt-ppt/`。

### 10.2 新增站点配置（不删 default、不改 kejian）

先确认旧 vhost 是否也声明了 `ppt.okppt.cc`：

```bash
sudo grep -RIn "server_name.*ppt\.okppt\.cc" \
  /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null
```

- **没有输出**：直接新增即可，旧站可能靠默认 server 兜底，新站的精确 `server_name` 会优先命中。
- **有输出**：只编辑那个旧文件，把 `server_name` 行里的 `ppt.okppt.cc` 删掉，保留 `kejian.okppt.cc` 及其他域名。
  改完先 `sudo nginx -t`，不要动旧文件的 root、proxy_pass、证书和站点目录。

```bash
cd /opt/app/okppt-ppt
sudo cp deploy/production/nginx-ppt.okppt.cc.conf \
  /etc/nginx/sites-available/okppt-ppt
sudo ln -sf /etc/nginx/sites-available/okppt-ppt \
  /etc/nginx/sites-enabled/okppt-ppt

# 不要删除 default；只检查配置
sudo nginx -t
sudo systemctl reload nginx
```

配置中的关键路径：

- `root /opt/app/okppt-ppt/apps/web/dist;`
- `alias /opt/app/okppt-ppt/data/materials/;`
- `proxy_pass http://okppt_ppt_api;`（upstream 指向 `127.0.0.1:3100`）
- `ssl_certificate /etc/ssl/okppt-ppt/origin.crt;`

本地验证，不经过 Cloudflare：

```bash
curl -k -I --resolve ppt.okppt.cc:443:127.0.0.1 https://ppt.okppt.cc/
curl -k -s --resolve ppt.okppt.cc:443:127.0.0.1 https://ppt.okppt.cc/api/site | head -c 300
```

同时验证旧站没被影响：

```bash
curl -k -I --resolve kejian.okppt.cc:443:127.0.0.1 https://kejian.okppt.cc/
```

旧站应仍返回原来的 200 与标题；若异常，立即用第 2.1 步备份恢复 Nginx 配置。

### 10.3 权限

```bash
sudo chmod 750 /opt/app/okppt-ppt /opt/app/okppt-ppt/data /opt/app/okppt-ppt/data/materials
sudo chmod -R g+rX /opt/app/okppt-ppt/data/materials
sudo chmod -R g+rX /opt/app/okppt-ppt/apps/web/dist
```

---

## 十一、Cloudflare 与防火墙

### 11.1 Cloudflare

1. DNS 里 `ppt.okppt.cc` 的 A 记录指向这台服务器的公网 IP，代理状态 **Proxied（橙色云）**；
2. SSL/TLS 模式（**区域共用，先看 kejian 当前用什么**）：
   - 现在就是 `Full`：保持 `Full`，Origin Certificate 也可用；
   - 现在是 `Full (strict)`：确认 kejian 的源站证书也受 Cloudflare 信任，否则不要为了本站切 strict；
   - 现在是 `Flexible`：不要直接切，先确认 kejian 回源方式，避免 301 循环；
3. 开启 `Always Use HTTPS`；
4. 最低 TLS 版本 1.2；
5. 缓存规则：`/api/*` 绕过缓存，`/assets/*` 可缓存，HTML 不缓存。

> 这台机器上 kejian 也在用 Cloudflare，改 SSL 模式前先确认不会影响 kejian 的回源方式。

### 11.2 防火墙

已有站点在跑，**不要重建 UFW 规则**，只确认端口：

```bash
sudo ufw status verbose
sudo ss -lntp | grep -E ':(80|443|3100)\b'
```

`3100` 应只监听 `127.0.0.1`，外网不需要放行。若确实要限制源站只接受 Cloudflare，先在测试窗口确认 SSH 规则已生效，再逐条添加 Cloudflare 网段；不要直接删除现有 80/443 规则。

---

## 十二、上线验收

```bash
# 1. 本机 API
curl -s http://127.0.0.1:3100/api/site | head -c 300

# 2. 经 Cloudflare 的站点
curl -I https://ppt.okppt.cc/
curl -s https://ppt.okppt.cc/api/site | head -c 300

# 3. 私有文件不可直连
curl -o /dev/null -s -w '%{http_code}\n' \
  https://ppt.okppt.cc/protected/preview/PPT00002/p1.jpg   # 期望 404

# 4. 时间同步
timedatectl status | grep -E 'System clock|NTP'
```

人工核对：

- [ ] 游客首页、详情、搜索、说明页正常；
- [ ] 预览图能加载，未登录不能下载原件；
- [ ] 注册验证码能收到（SMTP 后台配置有效）；
- [ ] 普通用户积分下载、积分流水正常；
- [ ] VIP 免积分下载、批量入口正常；
- [ ] 超管后台登录，用户/资料/反馈/消息群发/设置/审计可用；
- [ ] 站内信铃铛未读数、意见反馈提交与回复正常；
- [ ] 下载票据二次使用 400，跨账号 403；
- [ ] 后台上传 Logo、VIP 二维码可保存并展示；
- [ ] Cloudflare 开启代理后，登录 Cookie 正常（Secure + SameSite=Strict）；
- [ ] 备份脚本可执行，数据库可恢复到临时目录并通过 `PRAGMA integrity_check`。

---

## 十三、首次发布与回滚

首次发布顺序：

1. 备份现有 Nginx 配置与 kejian 的 vhost（只备份，不改动）；
2. 传代码、装依赖；
3. 配 `.env`；
4. 放新库快照与文件；
5. 执行 `prisma migrate deploy`（快照已迁移时应为 no-op）；
6. 构建；
7. 启新 API（3100）；
8. 新增本站 Nginx/证书，不动 kejian；
9. Cloudflare 将 `ppt.okppt.cc` 指向本机；
10. 验收。

回滚：

```bash
cd /opt/app/okppt-ppt
sudo -u okppt git log --oneline -5
sudo -u okppt git checkout <上一个提交>
sudo -u okppt npm ci
sudo -u okppt npm run build
sudo systemctl restart okppt-ppt-api
```

若新版本执行了破坏性迁移，先用升级前数据库备份恢复，再切回旧代码。

---

## 十四、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 502 Bad Gateway | API 未启动或端口不对 | `systemctl status okppt-ppt-api`、`journalctl -u okppt-ppt-api -n 100` |
| Cloudflare 521/522 | 源站不可达 / 防火墙拦截 CF | 查 UFW、Nginx 是否监听 443、源站 IP 是否正确 |
| Cloudflare 525/526 | SSL 握手失败 / 证书不受信 | Full 模式配自签，Full strict 必须配 Origin Certificate |
| 重定向循环 | Cloudflare 设为 Flexible | 改为 Full 或 Full (strict) |
| 登录后立刻掉线 | Cookie Secure 但未走 HTTPS，或 `APP_ORIGINS` 不对 | 确认域名 HTTPS、`.env` 域名完全一致 |
| 写请求 401 时间戳 | 服务器时间漂移 | `timedatectl set-ntp true` |
| 下载 404 | `ACCEL_REDIRECT=true` 但 Nginx 缺 `/protected/` 或 alias 错 | 对照 Nginx 配置 |
| 上传 413 | Nginx `client_max_body_size` 太小 | 调整为 `120m` |
| 预览图中文方块 | 缺中文字体 | 安装 `fonts-noto-cjk` 后 `fc-cache -f`，重生成 |
| `database is locked` | 迁移/备份时 API 仍在写 | 停 `okppt-ppt-api` 再迁移；开 WAL 与 busy_timeout |

更完整的日常维护见《运维文档-生产环境-ppt.okppt.cc.md》。
