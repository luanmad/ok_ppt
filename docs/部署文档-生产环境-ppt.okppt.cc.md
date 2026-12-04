# OK PPT 生产环境部署文档

> 站点：`https://ppt.okppt.cc`
> 主机：Ubuntu Server 24.04 LTS x86_64
> 部署目录：`/opt/app/okppt-ppt`
> 形态：Nginx + Node.js 22（systemd）+ SQLite + 本地私有文件
> 前置：Cloudflare 已代理域名，源站只暴露给 Cloudflare 与运维 SSH
> 适用：全新机器首次部署；也适用于从当前开发机整体迁站

> **重要：域名现状**
> 截至 2026-12-04，`https://ppt.okppt.cc` 已经在 Cloudflare 后运行另一个站点
> （标题为「OK PPT · 教学课件资源平台」，`/api/site` 返回 `{"code":1,...}`，
> 与本项目响应格式不同）。本方案会接管该域名的 443 入口。
> 上线前必须确认该旧站可以替换，并先备份旧站 Nginx 配置、站点目录、数据库和上传目录；
> 不要直接覆盖来源不明的目录。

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
| systemd 服务 | `okppt-api` |
| Nginx 站点 | `/etc/nginx/sites-available/okppt-ppt` |
| 备份目录 | `/var/backups/okppt-ppt` |

机器建议：2C4G 起步，80 GB SSD 以上；现有数据约 **27 GB**（原件 16.7 GB、预览 9.2 GB、上传 1.1 GB、数据库约 10 MB），再留 30% 余量。若经常在服务器生成预览，建议 4C8G。

时区必须是 `Asia/Shanghai`，写接口防重放依赖时间戳，偏差超过 300 秒会 401。

---

## 二、上线前准备

### 2.1 需要的信息

- 服务器公网 IP、SSH 端口、可 sudo 的用户；
- Cloudflare 账号对该域名的 DNS 与 SSL 设置权限；
- 旧站数据库快照（迁站场景）；
- 旧站 `apps/api/.env` 中的 `SETTINGS_SECRET`（迁站必须沿用，否则后台保存的 SMTP 授权码无法解密）。

### 2.1 现有站点保护（本域名已有站点，必做）

```bash
# 1. 记录当前 Nginx 站点
sudo nginx -T > /var/backups/nginx-before-okppt-$(date +%F).conf

# 2. 备份现有站点目录（把 /现有目录 换成 nginx root）
sudo tar czf /var/backups/existing-site-$(date +%F).tar.gz -C / 现有目录

# 3. 如果旧站也有数据库，单独做一致性备份
# sqlite3 /旧库路径 ".backup '/var/backups/existing-db-$(date +%F).db'"

# 4. 备份现有证书与 vhost
sudo cp -a /etc/nginx/sites-available /var/backups/nginx-sites-$(date +%F)
```

确认旧站可下线、备份可恢复后，再启用本方案。

### 2.2 DNS 与 Cloudflare

1. Cloudflare DNS 添加 `A ppt.okppt.cc -> 源站公网 IP`，代理状态为 **Proxied（橙色云）**；
2. SSL/TLS 模式：
   - 使用 Cloudflare Origin Certificate：**Full (strict)**；
   - 使用自签证书：**Full**（不要用 Flexible，否则会重定向循环）；
3. 开启 `Always Use HTTPS`；
4. 最低 TLS 版本设为 1.2；
5. 缓存规则：`/api/*` 绕过缓存，`/assets/*` 可缓存，HTML 不缓存；
6. 如开启 Bot Fight Mode / 托管挑战，先确认登录、验证码、下载接口不被误伤。

> 源站 IP 不要写进前端、文档公开页或 Git 仓库；Cloudflare 代理的作用是隐藏源站，不是替代源站防火墙。

---

## 三、系统初始化

```bash
sudo apt update && sudo apt upgrade -y
sudo timedatectl set-timezone Asia/Shanghai
sudo timedatectl set-ntp true

# 2C4G 建议 2G swap，避免预览转码峰值打满内存
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

sudo apt install -y ufw
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

### 3.1 安装运行依赖

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt install -y nodejs nginx sqlite3 rsync curl git \
  python3 python3-venv python3-pip \
  libreoffice-impress libreoffice-core fonts-noto-cjk fonts-wqy-zenhei

node -v     # v22.x
npm -v
sqlite3 --version
soffice --version
fc-cache -f
```

> 不在服务器生成预览时，`libreoffice` 与中文字体可以先不装；但后台「按需转码」会用到，建议装齐。

---

## 四、创建用户与目录

```bash
sudo useradd --system --create-home --home-dir /home/okppt --shell /usr/sbin/nologin okppt || true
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

## 五、上传代码

### 5.1 方式 A：Git 拉取（推荐）

```bash
sudo -u okppt git clone https://github.com/luanmad/ok_ppt.git /opt/app/okppt-ppt
cd /opt/app/okppt-ppt
sudo -u okppt git checkout fdc351b
```

> 后续发版直接 `git pull`，但生产机不要保留本地改动。

### 5.2 方式 B：离线包

本地打包（排除依赖、数据、构建产物）：

```bash
tar czf okppt-ppt-code.tar.gz \
  --exclude=node_modules --exclude=.git --exclude=data \
  --exclude=release --exclude='build-*.log' \
  -C /path/to/ok_ppt .
```

上传并解压：

```bash
scp okppt-ppt-code.tar.gz deploy@服务器IP:/tmp/
sudo tar xzf /tmp/okppt-ppt-code.tar.gz -C /opt/app/okppt-ppt
sudo chown -R okppt:okppt /opt/app/okppt-ppt
```

### 5.3 安装依赖与 Python venv

```bash
cd /opt/app/okppt-ppt
sudo -u okppt npm ci
sudo -u okppt python3 -m venv .venv
sudo -u okppt .venv/bin/pip install -U pip
sudo -u okppt .venv/bin/pip install pymupdf pillow python-pptx
```

> `node_modules` 不要从 Windows 复制，Prisma 引擎与二进制依赖必须在本机重装。

---

## 六、生产环境变量

```bash
sudo -u okppt cp deploy/production/env.production.template apps/api/.env
sudo -u okppt nano apps/api/.env
sudo chmod 640 apps/api/.env
sudo chown okppt:okppt apps/api/.env
```

必须确认：

| 变量 | 生产值 |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_ORIGINS` | `https://ppt.okppt.cc` |
| `DATABASE_URL` | `file:/opt/app/okppt-ppt/data/db/app.db` |
| `JWT_SECRET` | `openssl rand -hex 32` 生成 |
| `SETTINGS_SECRET` | 迁站时沿用旧站；全新站可新生成 |
| `CAPTCHA_DEBUG` | `false` |
| `MAIL_DEV_FALLBACK` | `false` |
| `MATERIALS_ROOT` | `/opt/app/okppt-ppt/data/materials/ppt` |
| `PREVIEW_ROOT` | `/opt/app/okppt-ppt/data/materials/preview` |
| `UPLOAD_ROOT` | `/opt/app/okppt-ppt/data/materials/uploads` |
| `TMP_ROOT` | `/opt/app/okppt-ppt/data/tmp` |
| `PYTHON_BIN` | `/opt/app/okppt-ppt/.venv/bin/python` |
| `ACCEL_REDIRECT` | `true` |

> 迁站不要重新 `seed`，否则会覆盖角色/权限或创建新管理员；数据库里已有账号继续使用。

---

## 七、迁移数据库与文件

### 7.1 旧库快照（WAL 安全）

在旧站执行在线备份，不要直接复制 `app.db`：

```bash
sqlite3 /旧目录/data/db/app.db ".backup '/tmp/app.db'"
```

Windows 开发机可用仓库脚本：

```powershell
python scripts/backup-db-snapshot.py `
  D:\WorkBuddy\ok_ppt\data\db\app.db `
  D:\WorkBuddy\ok_ppt\release\app.db
```

上传：

```bash
scp /tmp/app.db deploy@服务器IP:/tmp/app.db
sudo install -o okppt -g okppt -m 640 /tmp/app.db /opt/app/okppt-ppt/data/db/app.db
```

### 7.2 预览图、上传素材、原件

目录必须保持原有相对结构，数据库里的 `file_key` 是相对路径。

```bash
# 预览图（约 9.2 GB）
sudo rsync -avP /旧目录/data/materials/preview/ \
  /opt/app/okppt-ppt/data/materials/preview/

# 上传素材（约 1.1 GB）
sudo rsync -avP /旧目录/data/materials/uploads/ \
  /opt/app/okppt-ppt/data/materials/uploads/

# 原件（约 16.7 GB，保留顶层“9000份...”目录）
sudo rsync -avP /旧目录/data/materials/ppt/ \
  /opt/app/okppt-ppt/data/materials/ppt/
```

从 Windows 没有 rsync 时，可用 Git Bash 的 `tar | ssh` 流式传输：

```bash
export PATH="/d/App/dev/Git/usr/bin:$PATH"
tar -cf - -C /d/WorkBuddy/ok_ppt/data/materials preview \
  | ssh deploy@服务器IP "sudo tar -xf - -C /opt/app/okppt-ppt/data/materials"
```

> 大目录建议分目录传输，失败只重传该目录；不要用 `--delete` 首次迁移。

### 7.3 权限与迁移

```bash
sudo chown -R okppt:okppt /opt/app/okppt-ppt/data
sudo chmod -R g+rX /opt/app/okppt-ppt/data/materials

cd /opt/app/okppt-ppt
sudo -u okppt npm run db:migrate
```

核对应与旧站一致：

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
sudo -u okppt npm run build
```

产物：

- 后端：`apps/api/dist/main.js`
- 前端：`apps/web/dist/`

> 内存小于 2 GB 时 `vue-tsc` 可能 OOM；可在本地构建后只上传 `apps/web/dist`，服务器仍需执行 API 构建与 `prisma generate`。

---

## 九、systemd 服务

```bash
sudo cp deploy/production/okppt-api.service /etc/systemd/system/okppt-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now okppt-api
sudo systemctl status okppt-api --no-pager
curl -s http://127.0.0.1:3100/api/site | head -c 200
```

日志：

```bash
sudo journalctl -u okppt-api -f
```

---

## 十、Nginx 与 HTTPS

### 10.1 证书

优先使用 Cloudflare Origin Certificate：

1. Cloudflare 控制台 → SSL/TLS → Origin Server → Create Certificate；
2. 域名填 `ppt.okppt.cc`，有效期 15 年；
3. 将证书与私钥保存到源站：

```bash
sudo mkdir -p /etc/ssl/okppt
sudo nano /etc/ssl/okppt/origin.crt
sudo nano /etc/ssl/okppt/origin.key
sudo chmod 600 /etc/ssl/okppt/origin.key
```

没有 Origin Certificate 时，可先生成自签证书救急（Cloudflare SSL 模式设为 **Full**，不是 Full strict）：

```bash
sudo openssl req -x509 -nodes -newkey rsa:2048 -days 3650 \
  -keyout /etc/ssl/okppt/origin.key \
  -out /etc/ssl/okppt/origin.crt \
  -subj "/CN=ppt.okppt.cc"
```

### 10.2 站点配置

```bash
sudo cp deploy/production/nginx-ppt.okppt.cc.conf /etc/nginx/sites-available/okppt-ppt
sudo ln -sf /etc/nginx/sites-available/okppt-ppt /etc/nginx/sites-enabled/okppt-ppt
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

配置中的三个关键路径必须与实际一致：

- `root /opt/app/okppt-ppt/apps/web/dist;`
- `alias /opt/app/okppt-ppt/data/materials/;`
- `proxy_pass http://okppt_api;`

### 10.3 权限

```bash
sudo chmod 750 /opt/app/okppt-ppt /opt/app/okppt-ppt/data /opt/app/okppt-ppt/data/materials
sudo chmod -R g+rX /opt/app/okppt-ppt/data/materials
sudo chmod -R g+rX /opt/app/okppt-ppt/apps/web/dist
```

---

## 十一、Cloudflare 回源加固

源站 80/443 只允许 Cloudflare 网段访问，SSH 只允许运维 IP。Cloudflare 网段会变，建议每月更新：

```bash
sudo ufw allow from 你的运维IP to any port 22 proto tcp
sudo ufw delete allow 80/tcp || true
sudo ufw delete allow 443/tcp || true

for ip in $(curl -fsS https://www.cloudflare.com/ips-v4); do
  sudo ufw allow from "$ip" to any port 80 proto tcp
  sudo ufw allow from "$ip" to any port 443 proto tcp
done
sudo ufw reload
```

> 启用前先确认 SSH 规则已生效，避免把自己锁在门外；Cloudflare IPv6 网段按需追加。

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

1. 备份旧库；
2. 传代码、装依赖；
3. 配 `.env`；
4. 迁库与文件；
5. 执行 `prisma migrate deploy`；
6. 构建；
7. 启 API；
8. 配 Nginx/证书；
9. Cloudflare 切流量；
10. 验收。

回滚：

```bash
cd /opt/app/okppt-ppt
sudo -u okppt git log --oneline -5
sudo -u okppt git checkout <上一个提交>
sudo -u okppt npm ci
sudo -u okppt npm run build
sudo systemctl restart okppt-api
```

若新版本执行了破坏性迁移，先用升级前数据库备份恢复，再切回旧代码。

---

## 十四、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 502 Bad Gateway | API 未启动或端口不对 | `systemctl status okppt-api`、`journalctl -u okppt-api -n 100` |
| Cloudflare 521/522 | 源站不可达 / 防火墙拦截 CF | 查 UFW、Nginx 是否监听 443、源站 IP 是否正确 |
| Cloudflare 525/526 | SSL 握手失败 / 证书不受信 | Full 模式配自签，Full strict 必须配 Origin Certificate |
| 重定向循环 | Cloudflare 设为 Flexible | 改为 Full 或 Full (strict) |
| 登录后立刻掉线 | Cookie Secure 但未走 HTTPS，或 `APP_ORIGINS` 不对 | 确认域名 HTTPS、`.env` 域名完全一致 |
| 写请求 401 时间戳 | 服务器时间漂移 | `timedatectl set-ntp true` |
| 下载 404 | `ACCEL_REDIRECT=true` 但 Nginx 缺 `/protected/` 或 alias 错 | 对照 Nginx 配置 |
| 上传 413 | Nginx `client_max_body_size` 太小 | 调整为 `120m` |
| 预览图中文方块 | 缺中文字体 | 安装 `fonts-noto-cjk` 后 `fc-cache -f`，重生成 |
| `database is locked` | 迁移/备份时 API 仍在写 | 停 `okppt-api` 再迁移；开 WAL 与 busy_timeout |

更完整的日常维护见《运维文档-生产环境-ppt.okppt.cc.md》。
