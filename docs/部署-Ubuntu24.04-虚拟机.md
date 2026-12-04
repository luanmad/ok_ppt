# 部署到 Ubuntu 24.04 虚拟机（裸机 · Nginx + Node + SQLite）

> 适用：全新 Ubuntu Server 24.04 LTS 虚拟机，不使用 Docker。
> 目标：一台机器跑完前端静态站点、NestJS API、SQLite、预览图生成。
> 相关：[技术架构](技术架构.md) ｜ [运维手册](运维手册.md) ｜ Docker 方案见 [部署-Ubuntu24.04-Docker](部署-Ubuntu24.04-Docker.md)

---

## 一、机器规格与前置条件

| 项 | 最低 | 建议 |
| --- | --- | --- |
| CPU / 内存 | 1C2G | 2C4G（预览转码建议 4C8G） |
| 磁盘 | 40 GB | 80 GB SSD 起（现有资料约 5 GB 原件 + 9 GB 预览，留备份空间） |
| 系统 | Ubuntu Server 24.04 LTS x86_64 | 同左 |
| 网络 | 公网 IP、80/443 放行 | 域名已解析到该 IP |
| 其他 | 可 sudo 的账号 | 域名已完成 ICP 备案（中国大陆服务器） |

约定：

- 代码与数据目录：`/srv/ok-ppt`
- 运行用户：`okppt`（systemd 服务账号）
- 站点域名：`ppt.example.com`（下文统一替换）
- 时区：`Asia/Shanghai`（写接口防重放依赖时间戳，偏差 > 300 秒会 401）

---

## 二、系统初始化

```bash
sudo apt update && sudo apt upgrade -y
sudo timedatectl set-timezone Asia/Shanghai
sudo timedatectl set-ntp true

# 2C4G 建议加 2G swap，避免 LibreOffice 峰值把内存打满
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 防火墙
sudo apt install -y ufw
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

---

## 三、安装依赖

### 3.1 Node.js 22 与基础工具

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt install -y nodejs nginx sqlite3 git rsync curl

node -v    # 期望 v22.x
npm -v
```

### 3.2 预览图依赖（LibreOffice + 中文字体）

```bash
sudo apt install -y libreoffice-impress libreoffice-core fonts-noto-cjk fonts-wqy-zenhei
fc-cache -f
soffice --version
```

> 不装 `libreoffice-impress` 时，预览脚本会尝试 PowerPoint COM，Linux 上没有，等于无法出图。
> 中文字体缺失会导致预览图中文变方块，务必装 `fonts-noto-cjk`。

### 3.3 Python 虚拟环境（PyMuPDF / Pillow / python-pptx）

Ubuntu 24.04 的 Python 3.12 是「外部管理」环境，不能直接 `pip install`，必须用 venv：

```bash
sudo apt install -y python3 python3-venv python3-pip
```

venv 在拉完代码后创建（见第五节），路径统一为 `/srv/ok-ppt/.venv`。

---

## 四、创建运行用户与目录

```bash
sudo useradd --system --create-home --home-dir /home/okppt --shell /usr/sbin/nologin okppt
sudo mkdir -p /srv/ok-ppt
sudo chown -R okppt:okppt /srv/ok-ppt

# Nginx（www-data）需要读取私有文件，加入 okppt 组
sudo usermod -aG okppt www-data
```

目录规划：

| 路径 | 用途 |
| --- | --- |
| `/srv/ok-ppt/apps/api` | 后端代码与 `.env` |
| `/srv/ok-ppt/apps/web/dist` | 前端构建产物（Nginx root） |
| `/srv/ok-ppt/data/db/app.db` | SQLite |
| `/srv/ok-ppt/data/materials/ppt` | 原件（copy 模式） |
| `/srv/ok-ppt/data/materials/preview` | 预览图 |
| `/srv/ok-ppt/data/materials/uploads` | 后台上传 |
| `/srv/ok-ppt/data/tmp` | 临时文件、转码 PDF |

---

## 五、拉代码、装依赖、建 venv

```bash
sudo -u okppt git clone <你的仓库地址> /srv/ok-ppt
cd /srv/ok-ppt

# Node 依赖（含 Prisma Client 生成）
sudo -u okppt npm ci

# Python 依赖
sudo -u okppt python3 -m venv /srv/ok-ppt/.venv
sudo -u okppt /srv/ok-ppt/.venv/bin/pip install -U pip
sudo -u okppt /srv/ok-ppt/.venv/bin/pip install pymupdf pillow python-pptx
```

> 如果仓库已存在于别的目录，先 `rsync` 过来再执行本节；`node_modules` 不要跨平台复制，必须在目标机重装。

---

## 六、配置 `apps/api/.env`

```bash
sudo -u okppt cp deploy/.env.production.example apps/api/.env
sudo -u okppt nano apps/api/.env
```

生产必须逐项确认：

| 变量 | 生产值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `production` | 关闭调试行为 |
| `PORT` | `3000` | 仅监听本机，由 Nginx 反代 |
| `APP_ORIGINS` | `https://ppt.example.com` | 多个用逗号分隔，必须与访问域名一致 |
| `DATABASE_URL` | `file:/srv/ok-ppt/data/db/app.db` | 绝对路径，避免相对路径歧义 |
| `JWT_SECRET` | `openssl rand -hex 32` 生成 | 不要沿用示例值 |
| `SETTINGS_SECRET` | `openssl rand -hex 32` 生成 | 邮件授权码加密密钥；更换后需重配授权码 |
| `CAPTCHA_ENABLED` | `true` | 保留图形验证码 |
| `CAPTCHA_DEBUG` | `false` | 生产必须关闭，否则验证码明文返回 |
| `MAIL_DEV_FALLBACK` | `false` | 未配 SMTP 时直接报错，而不是把验证码打日志 |
| `SMTP_HOST/PORT/USER` | 163 邮箱配置 | 授权码可留空，登录后台再配置 |
| `SMTP_AUTH_CODE` | 163 客户端授权码 | 不是登录密码；也可后台配置（加密落库） |
| `STORAGE_MODE` | `copy` | 生产必须复制进私有目录 |
| `MATERIALS_ROOT` | `/srv/ok-ppt/data/materials/ppt` | 原件根 |
| `UPLOAD_ROOT` | `/srv/ok-ppt/data/materials/uploads` | 上传根 |
| `PREVIEW_ROOT` | `/srv/ok-ppt/data/materials/preview` | 预览根 |
| `TMP_ROOT` | `/srv/ok-ppt/data/tmp` | 临时根 |
| `PYTHON_BIN` | `/srv/ok-ppt/.venv/bin/python` | **关键**：后端按需转码调用它 |
| `ACCEL_REDIRECT` | `true` | 交给 Nginx 内部转发 |
| `ADMIN_EMAIL` | `admin@你的域名` 或保留默认 | 超管登录邮箱 |
| `ADMIN_INIT_PASSWORD` | 留空或设一次性密码 | 仅首次 seed 使用；留空会随机生成并打印一次 |

```bash
# 目录与权限
sudo -u okppt mkdir -p data/db data/materials/{ppt,preview,uploads} data/tmp
sudo chown -R okppt:okppt data
sudo chmod 750 /srv/ok-ppt /srv/ok-ppt/data /srv/ok-ppt/data/materials
sudo chmod 640 apps/api/.env
```

> `.env` 里是生产密钥，不要提交仓库、不要放在 Web 根、不要给其他用户读权限。

---

## 七、初始化数据库

### 场景 A：全新站点

```bash
cd /srv/ok-ppt
sudo -u okppt npm run db:migrate    # prisma migrate deploy
sudo -u okppt npm run db:seed       # 三角色 + 13 权限 + 超管
```

- 若 `ADMIN_INIT_PASSWORD` 留空，seed 会生成一次性随机密码并打印在控制台，**只显示一次**，首次登录强制改密；
- seed 后会自动把 `.env` 里的 `ADMIN_INIT_PASSWORD` 清空。

### 场景 B：从旧机器迁站

1. 旧机器上停服务，备份数据库（不要直接拷 WAL 状态的文件）：

```bash
sqlite3 /srv/ok-ppt/data/db/app.db ".backup '/tmp/app.db'"
```

2. 打包并传输（原件大，建议 rsync 断点续传）：

```bash
# 旧机 → 新机
rsync -avP /tmp/app.db deploy@新机:/srv/ok-ppt/data/db/app.db
rsync -avP /srv/ok-ppt/data/materials/preview/ deploy@新机:/srv/ok-ppt/data/materials/preview/
# 若旧站是 copy 模式，原件也一起搬
rsync -avP /srv/ok-ppt/data/materials/ppt/ deploy@新机:/srv/ok-ppt/data/materials/ppt/
```

3. 新机修正属主，执行迁移（不 seed，避免覆盖账号）：

```bash
sudo chown -R okppt:okppt /srv/ok-ppt/data
sudo -u okppt npm run db:migrate
```

4. 迁移后核对：资料数、预览图张数、用户数、积分流水条数与旧站一致。

---

## 八、构建前端与后端

```bash
cd /srv/ok-ppt
sudo -u okppt npm run build
```

产物：

- 后端：`apps/api/dist/main.js`
- 前端：`apps/web/dist/`（Nginx root）

> `npm run build` 会跑 `vue-tsc` 类型检查，服务器内存不足 1G 时可能 OOM，建议在 2G 以上或本地构建后只传 `dist`。

---

## 九、导入资料与生成预览

### 9.1 导入目录（只写数据库，不复制）

把原始资料放到服务器任意只读目录，例如 `/data/source-ppt`，然后：

```bash
cd /srv/ok-ppt
sudo -u okppt env STORAGE_MODE=copy MATERIALS_ROOT=/data/source-ppt \
  node scripts/import-catalog.mjs --mode copy
```

`--mode copy` 会把文件复制到 `data/materials/ppt/` 并按编号命名（`PPT00001.pptx`），原始目录保持不变。

### 9.2 生成预览图

```bash
cd /srv/ok-ppt
sudo -u okppt .venv/bin/python scripts/export-previews.py --missing --limit 5   # 先试 5 份
sudo -u okppt .venv/bin/python scripts/export-previews.py --missing            # 全量
```

- 2C4G 机器**不要并行多分片**，LibreOffice 单实例峰值 400–800 MB；
- 4C8G 可以开 2 片：`--shard 0/2`、`--shard 1/2`；
- 支持中断续跑，已生成的会自动跳过；
- 单份失败会记到 `data/preview-errors.json`，修复原件后加 `--force --codes <编号>` 重跑；
- 脚本内置兜底：LibreOffice 打不开的 `.pptx` 会先用 python-pptx 重存副本再转。

> 首次全量转码 2000+ 份，2C4G 约 10–15 小时，建议放在业务低峰或先跑一部分。

---

## 十、systemd 常驻服务

新建 `/etc/systemd/system/okppt-api.service`：

```ini
[Unit]
Description=OK PPT API
After=network.target

[Service]
Type=simple
User=okppt
Group=okppt
WorkingDirectory=/srv/ok-ppt/apps/api
EnvironmentFile=/srv/ok-ppt/apps/api/.env
Environment=NODE_ENV=production
Environment=HOME=/srv/ok-ppt/data/tmp/home
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=5
LimitNOFILE=65535
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/srv/ok-ppt/data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo -u okppt mkdir -p /srv/ok-ppt/data/tmp/home
sudo systemctl enable --now okppt-api
sudo systemctl status okppt-api --no-pager
curl -s http://127.0.0.1:3000/api/site | head -c 200
```

日志：`sudo journalctl -u okppt-api -f`

---

## 十一、Nginx 配置

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/okppt
sudo ln -sf /etc/nginx/sites-available/okppt /etc/nginx/sites-enabled/okppt
sudo rm -f /etc/nginx/sites-enabled/default
sudo nano /etc/nginx/sites-available/okppt
```

必须改三处：

1. `server_name ppt.example.com;`
2. `root /srv/ok-ppt/apps/web/dist;`
3. `/protected/` 的 `alias /srv/ok-ppt/data/materials/;`（与 `data/materials` 实际路径一致）

关键语义：

```nginx
location /api/ { proxy_pass http://okppt_api; proxy_buffering off; }
location /protected/ { internal; alias /srv/ok-ppt/data/materials/; }
location / { try_files $uri $uri/ /index.html; }
```

```bash
sudo nginx -t
sudo systemctl reload nginx
```

权限校验（重要）：

```bash
# www-data 必须能穿过目录并读文件
sudo chmod 750 /srv/ok-ppt /srv/ok-ppt/data /srv/ok-ppt/data/materials
sudo chmod -R g+rX /srv/ok-ppt/data/materials
sudo chmod -R g+rX /srv/ok-ppt/apps/web/dist

# 外部直连必须 404
curl -I https://ppt.example.com/protected/ppt/PPT00001.pptx   # 期望 404
```

---

## 十二、HTTPS

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ppt.example.com
sudo certbot renew --dry-run
```

证书自动续期由 `certbot.timer` 负责，确认：

```bash
systemctl list-timers | grep certbot
```

---

## 十三、上线验证清单

```bash
# 1. 接口存活
curl -s https://ppt.example.com/api/site | head -c 300

# 2. 私有文件不可直连
curl -o /dev/null -s -w '%{http_code}\n' https://ppt.example.com/protected/preview/PPT00001/p1.jpg   # 404

# 3. 前端首页
curl -o /dev/null -s -w '%{http_code}\n' https://ppt.example.com/    # 200

# 4. 时间同步（写接口 401 常见原因）
timedatectl status | grep -E 'System clock|NTP'
```

人工验证：

- [ ] 游客：首页列表、详情封面、搜索、说明页；
- [ ] 注册：图形验证码 + 邮箱验证码可收到；
- [ ] 普通会员：逐页预览、积分下载、积分流水；
- [ ] VIP：免积分下载、批量下载入口；
- [ ] 超管：后台总览、用户、资料、设置、审计；
- [ ] 下载链接二次使用返回 400，跨账号使用返回 403；
- [ ] 后台上传 Logo / VIP 二维码可保存并前台展示；
- [ ] 备份脚本跑通，能从备份恢复一份到测试目录。

---

## 十四、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 502 Bad Gateway | API 未启动或端口不对 | `systemctl status okppt-api`、`journalctl -u okppt-api -n 100` |
| 预览 401 | Cookie 未带或 SameSite 限制 | 确认同域访问、HTTPS、`APP_ORIGINS` 正确 |
| 写请求 401「时间戳超出窗口」 | 服务器时间漂移 | `timedatectl set-ntp true`，检查时区 |
| 写请求 409 | nonce 复用 | 前端每次请求重新生成 |
| 下载 404 | `ACCEL_REDIRECT=true` 但 Nginx 缺 `/protected/` 或 alias 错 | 对照第十一节 |
| 预览图中文方块 | 缺中文字体 | 安装 `fonts-noto-cjk` 后 `fc-cache -f`，重生成 |
| 预览生成失败 `No module named pymupdf` | `PYTHON_BIN` 指向系统 python | 改为 `/srv/ok-ppt/.venv/bin/python` |
| SQLite `database is locked` | 并发写或长事务 | 开 WAL、busy_timeout；降低并发；避免迁移时跑服务 |
| 上传 413 | Nginx body 限制 | 调整 `client_max_body_size` |
| 磁盘满 | 预览图/临时文件增长 | 清理 `data/tmp`，扩容或迁移对象存储 |

---

## 十五、升级与回滚（简版）

升级：

```bash
cd /srv/ok-ppt
sudo -u okppt git pull
sudo -u okppt npm ci
sudo -u okppt npm run build
sudo systemctl restart okppt-api     # 迁移前先停服务释放 SQLite 锁
sudo -u okppt npm run db:migrate
sudo systemctl restart okppt-api
```

回滚：

```bash
git log --oneline -5                 # 找到上一个版本
sudo -u okppt git checkout <commit>
sudo -u okppt npm ci && sudo -u okppt npm run build
sudo systemctl restart okppt-api
# 若新版本已执行破坏性迁移，用升级前的数据库备份恢复
```

> 数据库迁移不可逆时，务必先 `sqlite3 .backup`，详见[运维手册](运维手册.md)的备份章节。
