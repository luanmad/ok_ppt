# OK PPT 生产环境运维文档

> 站点：`https://ppt.okppt.cc`
> 主机：Ubuntu 24.04 LTS
> 目录：`/opt/app/okppt-ppt`
> 服务：`okppt-ppt-api` + Nginx + SQLite + 本地文件
> 关联：[部署文档](部署文档-生产环境-ppt.okppt.cc.md) ｜ [技术架构](技术架构.md)

---

## 一、总览

### 1.1 服务与端口

| 组件 | 作用 | 监听 |
| --- | --- | --- |
| Nginx | 静态站点、API 反代、`/protected/` 内部转发 | 80 / 443 |
| okppt-ppt-api | NestJS API，systemd 常驻 | `127.0.0.1:3100` |
| SQLite | 单文件数据库，WAL 模式 | 无 |
| LibreOffice | 预览转码子进程，按需拉起 | 无 |
| Cloudflare | DNS、TLS 终止、WAF、缓存 | 外部 |

### 1.2 关键路径

| 路径 | 用途 |
| --- | --- |
| `/opt/app/okppt-ppt/apps/api/.env` | 生产配置（含密钥，640） |
| `/opt/app/okppt-ppt/apps/api/dist/main.js` | 后端产物 |
| `/opt/app/okppt-ppt/apps/web/dist` | 前端产物（Nginx root） |
| `/opt/app/okppt-ppt/data/db/app.db` | 数据库（含 `-wal`、`-shm`） |
| `/opt/app/okppt-ppt/data/materials/ppt` | 原件 |
| `/opt/app/okppt-ppt/data/materials/preview` | 预览图 |
| `/opt/app/okppt-ppt/data/materials/uploads` | Logo、二维码、反馈截图、配套文档 |
| `/opt/app/okppt-ppt/data/tmp` | 临时文件、转码 PDF |
| `/var/backups/okppt-ppt` | 备份 |
| `/etc/nginx/sites-available/okppt-ppt` | Nginx 站点 |
| `/etc/ssl/okppt-ppt/origin.crt` | Cloudflare 回源证书 |

### 1.3 常用命令

```bash
sudo systemctl status okppt-ppt-api --no-pager
sudo systemctl restart okppt-ppt-api
sudo systemctl reload nginx
sudo nginx -t
sudo journalctl -u okppt-ppt-api -n 200 --no-pager
sudo journalctl -u okppt-ppt-api -f
sudo tail -f /var/log/nginx/okppt-ppt.error.log
```

---

## 二、日常巡检

### 2.1 每日（5 分钟）

- [ ] `systemctl is-active okppt-ppt-api nginx` 均为 `active`；
- [ ] 首页、资料详情、预览图、一次下载完整走通；
- [ ] `df -h /opt/app/okppt-ppt` 使用率低于 80%；
- [ ] `free -h` 可用内存大于 500 MB，swap 未持续占用；
- [ ] `journalctl -u okppt-ppt-api --since "24 hours ago" -p err` 无持续报错；
- [ ] 后台总览：今日下载、新增用户、风险提醒是否异常；
- [ ] 后台「反馈处理」徽标尽量当日清零；
- [ ] Cloudflare 后台无 5xx 飙升、无 522/524 告警。

### 2.2 每周

- [ ] 最新数据库备份恢复到临时目录，`PRAGMA integrity_check` 通过；
- [ ] 预览图目录与数据库 `material_pages` 数量抽查；
- [ ] 登录失败 Top IP、审计日志异常操作；
- [ ] 磁盘增长趋势（当前数据约 27 GB）；
- [ ] Cloudflare 缓存命中率、WAF 拦截量；
- [ ] 检查 `data/tmp` 与 `soffice` 残留进程。

### 2.3 每月

- [ ] `apt update && apt upgrade`，评估是否需要重启；
- [ ] Node/Python 依赖安全更新评估，不盲目升级大版本；
- [ ] 数据库 `VACUUM`（停机窗口）；
- [ ] 备份留存与异地副本校验；
- [ ] Cloudflare IP 段更新，UFW 回源规则同步；
- [ ] 积分发放/消耗比复盘，必要时调整 `mbPerPoint`；
- [ ] 清理 7 天前临时文件。

---

## 三、日志与监控

### 3.1 日志位置

| 日志 | 查看方式 |
| --- | --- |
| API 运行日志 | `journalctl -u okppt-ppt-api` |
| Nginx 访问 | `/var/log/nginx/okppt-ppt.access.log` |
| Nginx 错误 | `/var/log/nginx/okppt-ppt.error.log` |
| 预览批量任务 | `data/logs/preview-batch-*.out.log` |
| 预览失败明细 | `data/preview-errors.json` |
| 系统认证/内核 | `journalctl`、`/var/log/auth.log` |

### 3.2 健康检查

安装 `deploy/production/healthcheck.sh`：

```bash
sudo install -o root -g root -m 755 deploy/production/healthcheck.sh /usr/local/bin/okppt-healthcheck.sh
/usr/local/bin/okppt-healthcheck.sh
```

脚本检查：`/api/site`、Nginx、`okppt-ppt-api`、磁盘 85%、可用内存 200 MB。

`crontab -e`：

```cron
*/5 * * * * /usr/local/bin/okppt-healthcheck.sh >> /var/log/okppt-health.log 2>&1
```

> 站点没有独立 `/health`，用 `GET /api/site` 同时验证 API 与数据库。

### 3.3 关注指标

- 磁盘使用率：85% 预警，90% 必须处理；
- API RSS：正常 100–200 MB，持续 > 800 MB 查转码或泄漏；
- `soffice` 残留进程：正常 0–2；
- SQLite `-wal` 长期 > 100 MB：检查长事务/检查点；
- Cloudflare 5xx、源站 502/504、登录失败次数；
- 下载失败率与风险提醒数量。

---

## 四、备份与恢复

### 4.1 备份策略

| 内容 | 频率 | 方式 | 保留 |
| --- | --- | --- | --- |
| `app.db` | 每日 03:00 | `sqlite3 .backup` | 14 天 |
| 预览图 + 上传素材 | 每周日 04:00 | tar.gz | 4 周 |
| 原件 | 变更后/每月 | rsync 快照 | 2 份 |
| `.env` 与 Nginx/证书 | 变更后 | 加密后异地保存 | 长期 |
| 代码 | 持续 | Git 远端 | — |

### 4.2 执行备份

```bash
sudo install -o root -g root -m 755 deploy/production/backup.sh /usr/local/bin/okppt-backup.sh
sudo /usr/local/bin/okppt-backup.sh db
sudo /usr/local/bin/okppt-backup.sh files
sudo /usr/local/bin/okppt-backup.sh env
```

crontab：

```cron
0 3 * * * /usr/local/bin/okppt-backup.sh db >> /var/log/okppt-backup.log 2>&1
0 4 * * 0 /usr/local/bin/okppt-backup.sh files >> /var/log/okppt-backup.log 2>&1
30 4 * * 0 /usr/local/bin/okppt-backup.sh env >> /var/log/okppt-backup.log 2>&1
```

> 备份目录不要只放在同一块盘；至少每周同步一份到另一台机器或对象存储。

### 4.3 数据库恢复

```bash
sudo systemctl stop okppt-ppt-api
sudo cp /opt/app/okppt-ppt/data/db/app.db \
  /opt/app/okppt-ppt/data/db/app.db.bak-$(date +%F-%H%M)
sudo cp /var/backups/okppt-ppt/db/app-20261204-030000.db \
  /opt/app/okppt-ppt/data/db/app.db
sudo rm -f /opt/app/okppt-ppt/data/db/app.db-wal \
  /opt/app/okppt-ppt/data/db/app.db-shm
sudo chown okppt:okppt /opt/app/okppt-ppt/data/db/app.db
sudo systemctl start okppt-ppt-api
sqlite3 /opt/app/okppt-ppt/data/db/app.db "PRAGMA integrity_check;"
```

### 4.4 文件恢复

```bash
sudo systemctl stop okppt-ppt-api
sudo tar xzf /var/backups/okppt-ppt/files/preview-20261206-040000.tar.gz \
  -C /opt/app/okppt-ppt/data
sudo chown -R okppt:okppt /opt/app/okppt-ppt/data/materials
sudo systemctl start okppt-ppt-api
```

---

## 五、发布与回滚

### 5.1 标准发布

```bash
cd /opt/app/okppt-ppt
sudo /usr/local/bin/okppt-backup.sh db

# 有数据库迁移时先停服务，避免 SQLite 锁
sudo systemctl stop okppt-ppt-api

sudo -u okppt git fetch origin
sudo -u okppt git checkout main
sudo -u okppt git pull --ff-only
sudo -u okppt npm ci
sudo -u okppt npm run db:migrate
sudo -u okppt npm run build

sudo systemctl start okppt-ppt-api
sudo systemctl status okppt-ppt-api --no-pager
```

无迁移的纯前端/后端小改动可不停服务，构建后直接重启。

### 5.2 回滚

```bash
cd /opt/app/okppt-ppt
sudo -u okppt git log --oneline -5
sudo -u okppt git checkout <上一个稳定提交>
sudo -u okppt npm ci
sudo -u okppt npm run build
sudo systemctl restart okppt-ppt-api
```

数据库已执行破坏性迁移时，先恢复升级前备份，再切旧代码。

### 5.3 发布后检查

- `curl -s https://ppt.okppt.cc/api/site` 正常；
- 首页、详情、预览、登录、后台各一次；
- `journalctl -u okppt-ppt-api --since "5 min ago" -p err` 无新错误；
- Cloudflare 5xx 无上升。

---

## 六、证书与 Cloudflare

### 6.1 证书

- 推荐 Cloudflare Origin Certificate，有效期 15 年，放在 `/etc/ssl/okppt-ppt/`；
- Cloudflare SSL 模式：
  - Origin Certificate：`Full (strict)`；
  - 自签证书：`Full`；
- 不要把模式改成 `Flexible`，会与源站 301 形成循环；
- 证书到期前 30 天更新，更新后 `sudo nginx -t && sudo systemctl reload nginx`。

### 6.2 缓存与防护

- `/api/*` 必须绕过缓存；
- `/assets/*` 可长缓存；
- HTML 不缓存，避免发布后看到旧页面；
- 修改前端后可在 Cloudflare 控制台 Purge Everything，或只清对应 URL；
- WAF 误伤登录/下载时，先看 Security Events，再放行对应路径；
- `Bot Fight Mode` 可能拦截正常接口调用，开启前先小流量验证。

### 6.3 源站隐藏

- 源站 80/443 仅允许 Cloudflare IP 段，SSH 仅允许运维 IP；
- 不要把源站 IP 写进公开文档、截图、前端代码；
- 更换服务器后先改 Cloudflare DNS，再关旧机，避免回源指向错误。

---

## 七、数据库维护

### 7.1 健康检查

```bash
sqlite3 /opt/app/okppt-ppt/data/db/app.db "PRAGMA integrity_check;"
sqlite3 /opt/app/okppt-ppt/data/db/app.db "PRAGMA journal_mode;"
sqlite3 /opt/app/okppt-ppt/data/db/app.db "PRAGMA wal_checkpoint(TRUNCATE);"
```

期望：`ok`、`wal`。

### 7.2 体积回收（停机窗口）

```bash
sudo systemctl stop okppt-ppt-api
sqlite3 /opt/app/okppt-ppt/data/db/app.db "VACUUM;"
sudo systemctl start okppt-ppt-api
```

### 7.3 `database is locked`

1. 查占用进程：`sudo lsof /opt/app/okppt-ppt/data/db/app.db`；
2. 迁移/备份前先停 `okppt-ppt-api`；
3. 确认 WAL 与 `busy_timeout` 生效；
4. 不要在多台机器同时挂同一数据库文件。

### 7.4 常用核对 SQL

```bash
sqlite3 /opt/app/okppt-ppt/data/db/app.db \
"select 'materials',count(*) from materials
 union all select 'pages',count(*) from material_pages
 union all select 'users',count(*) from users
 union all select 'feedbacks',count(*) from feedbacks
 union all select 'notifications',count(*) from notifications;"
```

---

## 八、存储与容量

### 8.1 当前基线

| 目录 | 约 |
| --- | --- |
| `data/materials/ppt` | 16.7 GB |
| `data/materials/preview` | 9.2 GB |
| `data/materials/uploads` | 1.1 GB |
| `data/db` | 10 MB |

合计约 27 GB；建议磁盘 80 GB 起。

### 8.2 清理项

```bash
# 7 天前临时文件
find /opt/app/okppt-ppt/data/tmp -type f -mtime +7 -delete

# 预览失败日志按需保留
ls -lh /opt/app/okppt-ppt/data/preview-errors.json
```

不要手工删除 `data/materials/ppt` 或 `preview` 下的文件，数据库仍有记录会导致下载/预览 404。

### 8.3 扩容

- 先扩云盘，再 `resize2fs`/`xfs_growfs`；
- 文件数超过 10 万时，备份与 `find` 会变慢，建议按年份拆分目录或迁移对象存储；
- 带宽按 10 Mbps ≈ 1.25 MB/s 估算，20 MB 原件约 16 秒。

---

## 九、内容运维

### 9.1 新增资料

1. 原件放入 `data/materials/ppt/<相对目录>/`；
2. 后台「资料管理」新增，或走导入脚本；
3. 生成预览；
4. 前台抽查详情、预览、下载。

### 9.2 重新生成预览

```bash
cd /opt/app/okppt-ppt

# 单份
sudo -u okppt .venv/bin/python scripts/export-previews.py --force --codes PPT00883

# 缺失补图（先试 5 份）
sudo -u okppt .venv/bin/python scripts/export-previews.py --missing --limit 5

# 全量缺失补图（2C4G 串行）
sudo -u okppt .venv/bin/python scripts/export-previews.py --missing
```

失败记录：`data/preview-errors.json`；中文方块先查 `fonts-noto-cjk`。

### 9.3 反馈与站内信

- 后台「反馈处理」：改状态、内部备注、回复用户；回复会发站内信；
- 状态：`pending` / `processing` / `done` / `rejected`；
- 后台「消息群发」：全体/按角色/指定用户；发送记录可查，发送后不可撤回；
- 反馈截图存 `data/materials/uploads/feedback/`，数据库只存相对键；删记录不会自动删图，按 `imageKey` 手工清理；
- 反馈限流：同一账号 10 分钟 3 条。

---

## 十、用户与积分运营

| 场景 | 路径 | 说明 |
| --- | --- | --- |
| 发/续 VIP | 后台 → 用户管理 → 编辑 | 写 `VipGrant`，并发站内信 |
| 调整积分 | 后台 → 用户管理 → 调积分 | 必须填备注，写流水与通知 |
| 禁用账号 | 后台 → 用户管理 → 状态 | 立即无法登录 |
| 重置密码 | 后台 → 用户管理 → 重置 | 生成一次性临时密码，强制改密 |
| 查看下载/积分 | 用户详情 | 下载记录、积分流水、风险标记 |
| 资料上下架 | 资料管理 | 支持筛选与批量 |
| 站点设置 | 设置 | 主题、公告、二维码、积分、配额、邮件 |

超管应急：

```bash
cd /opt/app/okppt-ppt
sudo -u okppt npm run admin:reset-password -- --email admin@okppt.local
sudo -u okppt npm run admin:set-recovery-email -- --email admin@okppt.local --recovery 你的邮箱@qq.com
```

积分参数在「站点设置 → 积分」：`mbPerPoint` 调大更便宜，`minCost` 是单次最低扣分。调整后观察一周下载量与积分消耗，避免积分通胀或过度限制。

---

## 十一、安全运维

- SSH：禁用密码登录，仅密钥；只允许运维 IP；`PermitRootLogin no`；
- 系统：`unattended-upgrades` 只开安全更新；定期重启内核；
- 权限：`.env` 640，`data` 750，证书私钥 600；
- 密钥轮换：`SETTINGS_SECRET` 不要随意更换，换了要重填 SMTP 授权码；`JWT_SECRET` 更换会让所有用户重新登录；
- 审计：每周看后台审计日志的异常操作；
- 备份：至少一份异地，备份文件加密；
- Cloudflare：源站只接受 CF 回源，关闭不需要的端口。

---

## 十二、故障速查

| 现象 | 优先排查 | 处理 |
| --- | --- | --- |
| 502 Bad Gateway | `systemctl status okppt-ppt-api` | 启动/重启 API，查 journal |
| 521 Web Server Is Down | 源站不可达、UFW 拦截 CF | 查 Nginx 监听、UFW、源站 IP |
| 522 Connection Timed Out | 源站超时/网络不通 | 查安全组、路由、Nginx |
| 523 Origin Unreachable | DNS 回源地址错 | 核对 Cloudflare DNS 与源站 IP |
| 524 Timeout | 长请求超过 100 秒 | 查 API 日志、数据库锁、转码 |
| 525 SSL Handshake Failed | 源站证书/协议不匹配 | Full 配自签，Full strict 配 Origin 证书 |
| 重定向循环 | Cloudflare Flexible | 改 Full / Full strict |
| 登录后掉线 | Cookie/HTTPS/域名不一致 | 确认 `APP_ORIGINS`、HTTPS、SameSite |
| 写请求 401 时间戳 | 服务器时间漂移 | `timedatectl set-ntp true` |
| 写请求 409 | nonce 复用 | 前端每次请求重新生成 |
| 下载 404 | `/protected/` 或 alias 错 | 对照 Nginx 配置，确认文件存在 |
| 下载 403 | 票据跨账号/过期 | 重新发起下载，票据 5 分钟有效 |
| 预览 404 | 预览未生成/路径不对 | 后台重生成，查 `preview-errors.json` |
| 上传 413 | Nginx body 限制 | `client_max_body_size 120m` |
| 中文方块 | 缺中文字体 | 安装 `fonts-noto-cjk` 后重生成 |
| `database is locked` | 迁移/备份与写入并发 | 停 API 再迁移，查长事务 |

---

## 十三、应急预案

### 13.1 磁盘写满

1. `df -h` 确认分区；
2. 清 `data/tmp`、旧日志、旧备份；
3. 暂停预览批量任务；
4. 仍不足则扩盘或迁移预览图到对象存储，先保证 API 与数据库可写。

### 13.2 数据库损坏

1. 停 `okppt-ppt-api`；
2. 保留现场 `app.db*`；
3. 用最近备份恢复，`PRAGMA integrity_check`；
4. 核对资料数、用户数、积分流水；
5. 再启动服务。

### 13.3 被刷 / 异常流量

1. Cloudflare 开 WAF 规则或限速；
2. 查 Nginx 访问日志 Top IP/UA/路径；
3. 下载接口限流与票据校验保持开启；
4. 必要时临时关闭下载开关（后台站点设置）；
5. 保留日志，评估是否封 IP。

### 13.4 服务被误停 / 机器重启

```bash
sudo systemctl enable okppt-ppt-api nginx
sudo systemctl start okppt-ppt-api nginx
sudo systemctl status okppt-ppt-api nginx --no-pager
```

---

## 十四、定时任务清单

```cron
# 每日 03:00 数据库备份
0 3 * * * /usr/local/bin/okppt-backup.sh db >> /var/log/okppt-backup.log 2>&1

# 每周日 04:00 预览图与上传素材备份
0 4 * * 0 /usr/local/bin/okppt-backup.sh files >> /var/log/okppt-backup.log 2>&1

# 每周日 04:30 配置备份
30 4 * * 0 /usr/local/bin/okppt-backup.sh env >> /var/log/okppt-backup.log 2>&1

# 每 5 分钟健康检查
*/5 * * * * /usr/local/bin/okppt-healthcheck.sh >> /var/log/okppt-health.log 2>&1

# 每日 05:00 清理 7 天前临时文件
0 5 * * * find /opt/app/okppt-ppt/data/tmp -type f -mtime +7 -delete
```

---

## 十五、变更记录模板

| 日期 | 变更 | 操作人 | 备份 | 验证 | 回滚点 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-04 | 首次上线 |  |  |  |  |
