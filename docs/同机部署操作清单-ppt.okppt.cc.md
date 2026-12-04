# 同机部署操作清单：ppt.okppt.cc

> 目标：在同一台 Ubuntu 24.04 上新增「OK PPT 职业规划资料站」，目录 `/opt/app/okppt-ppt`，域名 `https://ppt.okppt.cc`。
> 边界：现有「教学课件资源平台」`kejian.okppt.cc` 继续运行，**不停、不删、不覆盖**。
> 方式：你把包传到服务器，按下面顺序执行；每一步都有验收点，失败就停在原地，不要继续往下做。

---

## 0. 先确认这 5 件事

```bash
# 1. 系统与时间
lsb_release -a
timedatectl | grep -E 'Time zone|System clock synchronized'

# 2. 现有站点与端口
sudo nginx -T > /var/backups/nginx-before-okppt-$(date +%F-%H%M).conf
sudo ss -lntp | grep -E ':(80|443|3000|3100)\b'
sudo systemctl list-unit-files | grep -Ei 'okppt|kejian|ppt'

# 3. 现有 server_name 是否带了 ppt.okppt.cc
sudo grep -RIn "server_name.*ppt\.okppt\.cc" \
  /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ 2>/dev/null

# 4. 磁盘和内存
df -h /opt
free -h

# 5. 当前域名回源
curl -sI https://ppt.okppt.cc/ | head -5
curl -s https://ppt.okppt.cc/api/site | head -c 120
```

判断：

- **上传前 `/opt` 至少留 60GB**：分卷约 28GB，解压后再占约 28GB，峰值接近 56GB；不够就先扩盘，或按“预览→上传→原件”一组一组传、校验、解压、删分卷。
- `3100` 必须是空闲的；如果已被占用，把后面所有 `3100` 换成 `3200`，并同步改 `.env` 与 Nginx。
- `okppt-ppt-api` 不应已存在；若存在，先确认是不是旧项目，不要覆盖。
- 第 3 步有输出，说明旧 vhost 也声明了 `ppt.okppt.cc`。只从旧 vhost 的 `server_name` 行删掉 `ppt.okppt.cc`，保留 `kejian.okppt.cc`；改完先 `nginx -t`。
- 第 3 步无输出，说明旧站靠默认 server 兜底，新增精确 `server_name` 即可，不用改旧配置。

---

## 1. 补依赖（只装缺的）

```bash
# Nginx 已在跑，不要重装/升级
command -v nginx >/dev/null || sudo apt install -y nginx

sudo apt install -y sqlite3 curl ca-certificates \
  python3 python3-venv python3-pip \
  libreoffice-impress libreoffice-core fonts-noto-cjk fonts-wqy-zenhei

fc-cache -f
```

Node 版本在第 4 节处理；低于 v20 时用独立 `/opt/node22`，不要覆盖系统 Node。

---

## 2. 上传文件

在服务器建临时目录：

```bash
sudo mkdir -p /opt/app/okppt-ppt-upload
sudo chown "$USER":"$USER" /opt/app/okppt-ppt-upload
```

用 WinSCP / SFTP 把本地 `D:\WorkBuddy\ok_ppt\release\prod-20261204\` 下这些文件传到 `/opt/app/okppt-ppt-upload/`：

```text
okppt-ppt-code.tar.gz
app.db
env.production
data-parts/preview.tar.part-*
data-parts/uploads.tar.part-*
data-parts/ppt.tar.part-*
data-parts/SHA256SUMS.txt
```

要求：

- `data-parts` 里所有分卷都要传，缺一个都会解压失败；
- 传完先跑校验，必须全部 `OK`：

```bash
cd /opt/app/okppt-ppt-upload
sha256sum -c SHA256SUMS.txt
```

---

## 3. 建运行用户和目录

```bash
sudo useradd --system --user-group --create-home --home-dir /home/okppt \
  --shell /usr/sbin/nologin okppt 2>/dev/null || true

sudo mkdir -p /opt/app/okppt-ppt
sudo mkdir -p /opt/app/okppt-ppt/data/{db,materials/{ppt,preview,uploads},tmp/home,logs}
sudo chown -R okppt:okppt /opt/app/okppt-ppt

# Nginx 以 www-data 读预览图，加入 okppt 组
sudo usermod -aG okppt www-data

sudo chmod 750 /opt/app/okppt-ppt /opt/app/okppt-ppt/data
sudo chmod 750 /opt/app/okppt-ppt/data/materials
```

---

## 4. 解压代码、装依赖、构建

```bash
sudo tar -xzf /opt/app/okppt-ppt-upload/okppt-ppt-code.tar.gz \
  -C /opt/app/okppt-ppt --strip-components=1
sudo chown -R okppt:okppt /opt/app/okppt-ppt

cd /opt/app/okppt-ppt
ls -la
```

先看 Node：

```bash
node -v 2>/dev/null || true
```

- 已是 `v20+`：下面命令直接用。
- 低于 v20 或没有：先装独立 Node 22，不覆盖系统 Node：

```bash
cd /tmp
curl -fsSLO https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-x64.tar.xz
sudo mkdir -p /opt/node22
sudo tar -xJf node-v22.14.0-linux-x64.tar.xz -C /opt/node22 --strip-components=1
/opt/node22/bin/node -v
```

装依赖：

```bash
cd /opt/app/okppt-ppt

# 系统 Node >= 20
sudo -u okppt npm ci

# 用了 /opt/node22 时改成：
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm ci
```

Python 依赖：

```bash
sudo -u okppt python3 -m venv .venv
sudo -u okppt .venv/bin/pip install -U pip
sudo -u okppt .venv/bin/pip install pymupdf pillow python-pptx
```

构建：

```bash
# 系统 Node >= 20
sudo -u okppt npm run build

# 用了 /opt/node22 时改成：
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm run build
```

验收：

```bash
test -f apps/api/dist/main.js && echo API_OK
test -f apps/web/dist/index.html && echo WEB_OK
```

---

## 5. 放数据库

```bash
sudo install -o okppt -g okppt -m 640 \
  /opt/app/okppt-ppt-upload/app.db \
  /opt/app/okppt-ppt/data/db/app.db

sudo -u okppt sqlite3 /opt/app/okppt-ppt/data/db/app.db \
  "PRAGMA integrity_check;
   select 'materials',count(*) from materials
   union all select 'pages',count(*) from material_pages
   union all select 'users',count(*) from users;"
```

基线：`integrity_check=ok`，资料 3822、预览页 70272、用户 6。数量对不上先别启动。

---

## 6. 解压三组文件

```bash
cd /opt/app/okppt-ppt-upload

cat preview.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials

cat uploads.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials

cat ppt.tar.part-* | sudo tar --no-same-owner -xf - \
  -C /opt/app/okppt-ppt/data/materials/ppt
```

核对顶层目录：

```bash
ls /opt/app/okppt-ppt/data/materials/preview | head
ls /opt/app/okppt-ppt/data/materials/uploads | head
ls /opt/app/okppt-ppt/data/materials/ppt | head
```

原件下必须直接看到：

```text
9000份专业职业生涯规划书【word➕ppt】成品
通用【PPT】模板(成长&就业赛道均可用)
```

不要再多套一层 `ppt/`，否则下载会 404。

权限：

```bash
sudo chown -R okppt:okppt /opt/app/okppt-ppt/data
sudo chmod -R g+rX /opt/app/okppt-ppt/data/materials
sudo chmod -R g+rX /opt/app/okppt-ppt/apps/web/dist
```

---

## 7. 配环境变量

```bash
sudo install -o okppt -g okppt -m 640 \
  /opt/app/okppt-ppt-upload/env.production \
  /opt/app/okppt-ppt/apps/api/.env

sudo -u okppt nano /opt/app/okppt-ppt/apps/api/.env
```

重点确认：

```text
NODE_ENV=production
PORT=3100
HOST=127.0.0.1
APP_ORIGINS=https://ppt.okppt.cc
DATABASE_URL=file:/opt/app/okppt-ppt/data/db/app.db
SETTINGS_SECRET=<沿用离线包原值，不要换>
MATERIALS_ROOT=/opt/app/okppt-ppt/data/materials/ppt
PREVIEW_ROOT=/opt/app/okppt-ppt/data/materials/preview
UPLOAD_ROOT=/opt/app/okppt-ppt/data/materials/uploads
TMP_ROOT=/opt/app/okppt-ppt/data/tmp
PYTHON_BIN=/opt/app/okppt-ppt/.venv/bin/python
ACCEL_REDIRECT=true
CAPTCHA_DEBUG=false
MAIL_DEV_FALLBACK=false
```

执行迁移（快照已包含迁移，这一步应为 no-op）：

```bash
cd /opt/app/okppt-ppt
sudo -u okppt npm run db:migrate

# 独立 Node 22 时改用：
# sudo -u okppt env PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin npm run db:migrate
```

---

## 8. 启 API

```bash
cd /opt/app/okppt-ppt
sudo cp deploy/production/okppt-ppt-api.service \
  /etc/systemd/system/okppt-ppt-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now okppt-ppt-api
sudo systemctl status okppt-ppt-api --no-pager
```

验收：

```bash
sudo ss -lntp | grep 3100
# 期望 127.0.0.1:3100

curl -s http://127.0.0.1:3100/api/site | head -c 300
# 期望 {"success":true,...}
```

失败看日志：

```bash
sudo journalctl -u okppt-ppt-api -n 100 --no-pager
```

---

## 9. 配 Nginx 和证书

### 9.1 放证书

Cloudflare Origin Certificate 保存到独立目录：

```bash
sudo mkdir -p /etc/ssl/okppt-ppt
sudo nano /etc/ssl/okppt-ppt/origin.crt
sudo nano /etc/ssl/okppt-ppt/origin.key
sudo chmod 600 /etc/ssl/okppt-ppt/origin.key
```

没有证书时可先自签；只有当前区域模式是 **Full** 时才适合这样救急（区域模式不要为了本站单独改）：

```bash
sudo openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
  -keyout /etc/ssl/okppt-ppt/origin.key \
  -out /etc/ssl/okppt-ppt/origin.crt \
  -subj "/CN=ppt.okppt.cc"
```

### 9.2 新增 vhost

如果第 0 步发现旧 vhost 的 `server_name` 里也写了 `ppt.okppt.cc`，先只删这一个别名，保留 `kejian.okppt.cc`，`nginx -t` 通过后再继续。

```bash
cd /opt/app/okppt-ppt
sudo cp deploy/production/nginx-ppt.okppt.cc.conf \
  /etc/nginx/sites-available/okppt-ppt
sudo ln -sf /etc/nginx/sites-available/okppt-ppt \
  /etc/nginx/sites-enabled/okppt-ppt

# 不要删 default
sudo nginx -t
sudo systemctl reload nginx
```

本地验收，不经过 Cloudflare：

```bash
curl -k -I --resolve ppt.okppt.cc:443:127.0.0.1 https://ppt.okppt.cc/
curl -k -s --resolve ppt.okppt.cc:443:127.0.0.1 https://ppt.okppt.cc/api/site | head -c 300
```

旧站回归：

```bash
curl -k -I --resolve kejian.okppt.cc:443:127.0.0.1 https://kejian.okppt.cc/
```

旧站必须还是原来的 200 与页面；异常就恢复第 0 步备份的 Nginx 配置，不要继续。

---

## 10. Cloudflare 切流

- `ppt.okppt.cc` 的 A 记录指向这台服务器公网 IP，代理状态橙色云；
- 如果 `ppt` 现在还指向另一台机器，只改 `ppt` 这一条 A 记录；**不要动 `kejian` 的记录**；
- **Cloudflare 的 SSL/TLS 模式是整个 `okppt.cc` 区域共用的，不是按域名分开的**。先记录当前模式：
  - 现在就是 `Full`：保持 `Full` 即可，Origin Certificate 也能用；
  - 现在是 `Full (strict)`：确认 kejian 源站证书也受 Cloudflare 信任，否则不要为了 ppt 切到 strict；
  - 现在是 `Flexible`：不要直接切，否则可能和源站 301 形成循环；先确认 kejian 的回源方式再动；
- 开启 Always Use HTTPS；
- `/api/*` 绕过缓存，HTML 不缓存，`/assets/*` 可缓存。

切流后验收：

```bash
curl -I https://ppt.okppt.cc/
curl -s https://ppt.okppt.cc/api/site | head -c 300
```

浏览器检查：

- [ ] 首页、列表、详情、搜索正常；
- [ ] 预览图能加载，未登录不能下载原件；
- [ ] 登录、注册验证码、积分下载正常；
- [ ] 超管后台可登录，用户/资料/反馈/消息/设置可用；
- [ ] 站内信铃铛、意见反馈可提交；
- [ ] `https://kejian.okppt.cc` 仍正常，页面未变成职业规划站。

管理员账号沿用数据库快照；忘记密码时：

```bash
cd /opt/app/okppt-ppt
sudo -u okppt npm run admin:reset-password -- --email admin@okppt.local
# 输出一次性临时密码，登录后强制改密
```

---

## 11. 回滚

只回滚新站，不动 kejian：

```bash
sudo systemctl stop okppt-ppt-api
sudo rm -f /etc/nginx/sites-enabled/okppt-ppt

# 如果第 0 步为了去掉 ppt 别名改过旧 vhost，先把它从备份恢复
# sudo cp /var/backups/okppt-ppt/sites-available-*/<旧vhost文件> /etc/nginx/sites-available/

sudo nginx -t
sudo systemctl reload nginx
```

数据库或文件损坏时：

```bash
# 停新站后，用升级前备份覆盖
sudo systemctl stop okppt-ppt-api
sudo install -o okppt -g okppt -m 640 \
  /var/backups/okppt-ppt/db/<备份文件>.db \
  /opt/app/okppt-ppt/data/db/app.db
sudo systemctl start okppt-ppt-api
```

Nginx 配置回滚：

```bash
sudo cp /var/backups/okppt-ppt/nginx-before-*.conf /etc/nginx/nginx.conf
# 更稳妥：只把旧 vhost 文件从备份目录复制回去，再 nginx -t && reload
```

---

## 附：最小机器配置

- 2 核 4G 起步；现有数据约 27GB，磁盘至少 80GB，留 30% 余量；
- 如果经常在服务器生成预览，建议 4 核 8G；
- 必须 `Asia/Shanghai` 时区，否则写接口时间戳校验会 401。
