# 职业规划资料下载站（一期）

面向高校学生的职业生涯规划 PPT / Word 资料站：游客可浏览目录与信息，登录会员可逐页在线预览；普通会员按积分下载 PPT / Word 原件，VIP 与超管免积分下载；
所有原件存放在 Web 根之外的私有目录，通过 5 分钟有效的一次性令牌 + Nginx 内部转发交付，越过应用层鉴权拿不到文件。

技术栈：Vue 3 + Vite 6 + TypeScript + Pinia + Element Plus ｜ NestJS 10 + Prisma 5 + SQLite ｜ Nginx（生产）

---

## 能力一览

- **资料库**：3,821 条在架资料（2,091 份专业职业规划 PPT + 103 套通用模板 + 1,627 份与 PPT 配套的 Word 文档），368 个分类（6 个根分类 + 362 个专业子类）
- **三级角色**：游客 / 普通会员 / VIP / 超级管理员，13 条权限码按角色授予，VIP 到期自动失效
- **预览**：每份资料按页预览（图床为本地私有目录，前端加用户水印）；列表与详情对游客展示第 1 页封面图，逐页预览仍需登录；全站预览页数由超管配置，`0` 展示全部、填 10 则所有角色统一只看前 10 页
- **下载**：VIP / 超管免积分；普通会员按文件大小扣积分（默认 1MB=1 积分、最低 0.1 积分，费用向下取整到 0.1），点击后签发一次性 ticket（5 分钟、32 字节随机、只存 sha256、原子核销）；PPT 与 Word 均适用
- **积分体系**：注册送 30；邀请奖励可开关，开启后邀请人得 30、被邀请人得 15；每日签到 +20；积分、开关、邀请文案均由超管后台配置，积分流水可追溯
- **账号安全**：邮箱验证码（6 位、5 分钟、错 5 次作废）+ 图形验证码 + 登录失败锁定（5 次锁 15 分钟 / 10 次锁 24 小时）+ IP 频率限制 + 写请求防重放（时间戳 + 随机数）；密码统一 bcrypt，不存明文。超管初始密码只在首次 seed 时读取 `.env`，入库后立即从 `.env` 清除并强制改密；后台重置密码同样强制下次登录改密
- **注册昵称**：注册时必填昵称（2–20 位，中文/字母/数字/下划线/短横线），用户名不可重复，数据库唯一索引兜底并发
- **运营位**：全站顶部公告支持文字 + 站内/外链跳转；超管可开关“推广期前 N 名注册额外送 M 积分”，首页与注册页展示剩余名额并跳转注册；VIP 联系方式支持上传二维码；首页广告栏可开关，支持角标、标题、说明、图片、跳转和按钮文案
- **邀请积分**：后台可开关邀请奖励并配置双方积分、标题和说明。邀请码只对登录用户展示：首页/个人中心/登录页显示自己的邀请码与复制链接，游客看不到任何邀请码；游客通过邀请链接进入注册页时预填邀请码。关闭奖励后仍记录邀请关系但不发积分
- **后台**：用户管理（改角色 / 发 VIP / 禁用 / 调整积分 / 重置密码）、资料管理（筛选 / 上下架 / 编辑 / 上传 / 新建分类）、站点设置（主题/Logo/公告/推广活动/VIP 二维码/首页广告/配额/积分规则/邮件发件配置/上架时间是否展示）、审计日志
- **公众端**：首页关键词搜索会自动清除当前分类/专业筛选，从全站检索；搜索词写入 `search_logs`，热门搜索按真实搜索次数降序展示 Top10（不足 10 个用固定词补齐）；当前关键词右侧有 X 可一键清空；详情页翻页预览、登录注册找回密码、个人中心（收藏 / 下载记录）

---

## 目录结构

```
ok_ppt/
├── apps/
│   ├── api/                 # NestJS 后端
│   │   ├── prisma/          # schema、migrations、seed.ts
│   │   └── src/
│   │       ├── common/      # 守卫、拦截器、权限码、工具
│   │       ├── config/      # 环境变量读取
│   │       └── modules/     # auth / materials / site / admin / security / storage / settings
│   └── web/                 # Vue3 前端
│       └── src/             # api / stores / router / layouts / components / views
├── data/                    # 运行期数据（不入库、不对外）
│   ├── db/app.db            # SQLite（WAL）
│   ├── materials/           # ppt（原件）/ uploads/docs（配套 Word 脱敏副本）/ preview（预览图）
│   └── tmp/                 # 上传临时目录
├── scripts/                 # 导入、预览图流水线、修标题、冒烟测试、dev.ps1
├── deploy/                  # nginx.conf / Dockerfile / compose / 生产环境样例
└── docs/                    # 部署手册、接口说明
```

---

## 快速开始（Windows 本地）

前置：Node.js ≥ 20、npm ≥ 10；PPT 预览图生成需本机安装 Microsoft PowerPoint（或服务器上的 LibreOffice）；配套 Word 导入需安装 WPS Office（走 `KWPS.Application`，本机 Word 未激活时也可用）或已激活的 Microsoft Word。

```powershell
cd D:\WorkBuddy\ok_ppt
npm install

# 环境变量：首次从样例复制，按需修改 MATERIALS_ROOT / SMTP_* / SETTINGS_SECRET
copy apps\api\.env.example apps\api\.env

npm run db:migrate      # 建表
npm run db:seed         # 三角色 + 13 权限 + 管理员
npm run import:catalog  # 导入资料目录（reference 模式指向原始资料目录）

npm run dev             # 同时起 API:3000 与 Web:5173
```

打开 http://localhost:5173 。超管账号为 `ADMIN_EMAIL`；`ADMIN_INIT_PASSWORD` 只在首次 seed 时生效，入库后自动从 `.env` 清空并强制首次登录改密。若初始密码留空，seed 会随机生成一次性密码并打印在控制台。

> 忘记超管密码时执行 `npm run admin:reset-password -- --email admin@okppt.local`，会生成一次性临时密码（只打印一次）并强制下次登录修改。

> 超管登录邮箱若是 `admin@okppt.local` 这类占位地址，可绑定真实备用邮箱用于找回密码：`npm run admin:set-recovery-email -- --email admin@okppt.local --recovery 277093375@qq.com`（解绑加 `--clear`）。绑定后找回密码的验证码发到备用邮箱，页面会提示打开该邮箱查看；登录邮箱不变。

> 邮件默认使用 163 SMTP 真实发送，发件邮箱与授权码可在超管后台修改；授权码 AES-256-GCM 加密落库。`MAIL_DEV_FALLBACK=true` 且未配置授权码时，验证码才会回退打印到 API 控制台。

---

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 一键起前后端（`scripts/dev.ps1`，两个终端窗口） |
| `npm run dev:api` / `dev:web` | 单独启动后端 / 前端 |
| `npm run build` | 后端 `tsc` + 前端 `vue-tsc && vite build` |
| `npm run db:migrate` | `prisma migrate deploy` |
| `npm run db:seed` / `db:reset` | 种子数据 / 重建库（首次 seed 后清空 `.env` 初始密码） |
| `npm run admin:reset-password -- --email <账号>` | 生成超管一次性临时密码，强制下次登录改密 |
| `npm run admin:set-recovery-email -- --email <账号> --recovery <邮箱>` | 绑定/解绑（`--clear`）找回密码备用邮箱 |
| `npm run import:catalog` | 导入资料目录（可重复执行，按 code 幂等） |
| `npm run preview:ppt -- --limit 200 --pages 5` | 旧版：每本只导出前几页（已不再用于正式预览） |
| `python scripts/sync-slide-counts.py` | 回填真实页数；`--ext .ppt` 只处理老格式，`--codes` 指定资料 |
| `python scripts/export-previews.py --codes PPT00010` | 整本导出 PDF 再逐页转 JPG，同时写入 `material_pages` 与真实页数 |
| `python scripts/import-word-docs.py --shard-count 6 --shard-index 0` | 导入与 PPT 配套的 Word 文档，脱敏并生成整本预览；`--dry-run` 只打印配对结果 |
| `python scripts/export-previews.py --covered` | 重建“已有预览图”的存量资料（按已存在页数判断，约 227 本） |
| `python scripts/export-previews.py --category 389 --limit 50` | 按分类分批补图 |
| `node scripts/apply-previews.mjs` | 把旧版预览图清单回写数据库 |
| `node scripts/fix-titles.mjs --apply` | 清洗标题噪音（后缀、扩展名、页码前缀） |
| `npm run preview:cover` | 挂载 103 套模板自带的 JPG 封面 |
| `npm run smoke` | 30 项接口冒烟（自动建测试账号、带签名头） |

---

## 权限矩阵（一期）

| 动作 | 游客 | 普通会员 | VIP | 超管 |
| --- | --- | --- | --- | --- |
| 浏览列表 / 搜索 / 分类 | ✅ | ✅ | ✅ | ✅ |
| 详情信息（标题、真实页数、大小、下载量） | ✅ | ✅ | ✅ | ✅ |
| 封面图 | ❌（`coverUrl=null`） | ✅ | ✅ | ✅ |
| 逐页预览原图 | ❌ 401 | ✅ 按全站预览页数（默认全部） | ✅ 按全站预览页数（默认全部） | ✅ 按全站预览页数（默认全部） |
| Word 文档预览 / 下载 | ❌ | ✅ 按全站预览页数 / 按积分下载 | ✅ 按全站预览页数 / 免积分下载 | ✅ 按全站预览页数 / 免积分下载 |
| 下载原件 | ❌ | ✅ 按积分（默认 1MB=1 积分，0.1 积分起） | ✅ 免积分 | ✅ 免积分、免配额 |
| 收藏 / 下载记录 | ❌ | ✅ | ✅ | ✅ |
| 每日签到 / 邀请好友 | ❌ | ✅ | ✅ | ✅ |
| 后台全部功能 | ❌ | ❌ | ❌ | ✅ |

VIP 由管理员在后台按天授予（`vipExpireAt`），过期后下次请求即回落为普通会员。全站预览页数在「后台 → 站点设置 → 全站预览页数」配置：`0` 表示所有角色都看全部页面，填 `10` 表示所有角色都只看前 10 页，第 11 页起接口统一 403。详情页会返回 `isVip / downloadMode / downloadCost / pointsBalance / previewLimit / previewTotal / lockedPreviewPages / docVipOnly`，前端据此显示积分价格或被锁页。

**Word 文档**：仅收录与目录内 PPT 同目录、文件名归一化可匹配的 `doc/docx`，当前 1,627 份（1,607 份已关联 PPT，20 份独立展示）。导入时生成脱敏副本：正文、页眉页脚、封面文本框的姓名栏统一改为「张三」，删除「小轩素材」「xx素材」，文件名与数据库标题同步清洗。PPT 与 Word 均对普通会员开放预览，下载按积分计费。

**配额**：默认每日 30 套、每月 100 套，连续 4 个月满额生成风险提醒；仅超级管理员豁免，VIP 与普通会员都计数。
**积分**：注册 30、邀请人 30、被邀请人 15、签到 20；邀请奖励可在后台独立开关并调整双方积分，关闭时只保留邀请关系不发积分。积分不足返回 403 `POINTS_INSUFFICIENT`，不扣配额、不消耗令牌。

---

## 关键约定

- **接口响应**：成功 `{ success: true, data }`，失败 `{ success: false, message, code }`
- **写请求防重放**：所有 `POST/PUT/PATCH/DELETE` 必须带 `X-Timestamp`（毫秒）与 `X-Nonce`（一次性随机串），时间窗 ±300s，`used_nonces` 唯一约束
- **登录态**：`okppt_at`（HttpOnly，path `/`）+ `okppt_rt`（HttpOnly，path `/api/auth`），SameSite=Strict；前端 401 自动刷新并重试一次
- **文件交付**：数据库只存相对键（`file_key` / `image_key`）；下载先核销令牌，再 `fs.createReadStream`（本地）或 `X-Accel-Redirect`（生产）
- **存储模式**：`reference` 直接引用原始资料目录（本地开发/演示）；`copy` 复制到 `data/materials/ppt`（生产，需另行同步文件）

---

## 品牌资源

Logo 与图标放在 `apps/web/public/brand/`：

| 文件 | 用途 |
| --- | --- |
| `logo-light.png` | 深色字标版，用于白底（顶部导航、页脚） |
| `logo-dark.png` | 白色字标版，用于深色底（后台侧栏、登录页品牌面板） |
| `icon-192.png` / `icon-512.png` | App 图标 / 社交头像 / 高清图标 |
| `icon-64.png` / `icon-32.png` | favicon |

字标为 `OK PPT`，副标 `OPEN YOUR MIND`。改色或改字后可运行 `python scripts/build-logo.py` 重新生成双色版本（源图放在 `brand/logo-source-white.png`）。

后台「站点设置 → 站点 Logo」支持分别上传浅底 / 深底字标（PNG/JPG/WebP/SVG，≤5MB），上传时自动把当前版本压入 `logoHistory`，可一键「恢复上一版本」；前台顶栏、页脚、后台侧栏与登录页会立即读取新地址。文件保存在 `data/materials/uploads/brand/`，通过 `GET /api/site/brand/:name` 公开读取，内置图片仍作为兜底。

### 站点主题

内置 6 套配色：`navy` 深海蓝（默认）、`apple` 苹果绿、`red` 中国红、`ink` 藏青蓝、`gold` 墨黑鎏金、`teal` 青碧玉。后台可设全站默认；访客可在顶栏调色盘按钮即时切换，选择写入 `localStorage` 的 `okppt-theme`，点「跟随站点默认」即清除本地覆盖。主题变量集中在 `apps/web/src/styles/global.css` 的 `[data-theme=...]` 块，首屏渐变、按钮、侧栏、详情锁屏底色都从中取值。

## 资料存储位置

当前 `apps/api/.env` 使用 `STORAGE_MODE=reference`，数据库只记录相对路径，原件仍留在原资料盘：

| 内容 | 位置 |
| --- | --- |
| 原始 PPT | `MATERIALS_ROOT`，本项目为 `D:\BaiduNetdiskDownload\music\高清\2025职业生涯规划书\2025职业生涯规划书 - 副本`（实际文件在其子目录 `9000份专业职业生涯规划书【word➕ppt】成品\`） |
| 预览图 | `data/materials/preview/<资料编号>/p<页码>.jpg` |
| 后台上传 | `data/materials/uploads/`（Logo 在 `uploads/brand/`） |
| 数据库 | `data/db/app.db`（SQLite + WAL） |

迁移或换机时，必须先复制原件目录再改 `MATERIALS_ROOT`；只拷数据库会出现「有记录、无文件」。若切到 `STORAGE_MODE=copy`，导入/上传会把原件复制进 `data/materials/ppt`，此时备份 `data/` 即可自带原件。

## 部署

生产用 Nginx + Node 常驻进程，关键点是 `/protected/` 只允许内部转发：

```nginx
location /protected/ { internal; alias /srv/ok-ppt/data/materials/; }
```

完整步骤（系统依赖、环境变量、数据库初始化、资料同步、预览图生成、systemd、备份、排障）见 [docs/部署手册.md](docs/部署手册.md)，接口清单见 [docs/接口说明.md](docs/接口说明.md)。

生产同机部署（`ppt.okppt.cc` 与 `kejian.okppt.cc` 共存，不动旧站）直接看：

- [docs/同机部署操作清单-ppt.okppt.cc.md](docs/同机部署操作清单-ppt.okppt.cc.md)（按顺序照做）
- [docs/部署文档-生产环境-ppt.okppt.cc.md](docs/部署文档-生产环境-ppt.okppt.cc.md)（完整说明与排障）

给其他 AI 工具（WorkBuddy 等）使用的领域 Skill：[docs/skills/okppt-membership-points-invite/SKILL.md](docs/skills/okppt-membership-points-invite/SKILL.md)，覆盖会员层级、积分计费、邀请奖励、签到与下载配额。

Docker 部署：

- Ubuntu 24.04 + Docker Compose（正式生产）：[docs/部署-Ubuntu24.04-Docker.md](docs/部署-Ubuntu24.04-Docker.md)
- macOS + Docker Desktop（本机验收/演示）：[docs/部署-macOS-Docker-Desktop.md](docs/部署-macOS-Docker-Desktop.md)

两套容器方案共用 `deploy/Dockerfile.api`、`deploy/Dockerfile.web`、`deploy/docker-compose.yml`、`deploy/nginx.docker.conf`；`8080` 仅绑定 `127.0.0.1`，正式环境需在前置 Nginx/Caddy 上终止 HTTPS。API 镜像已内置 LibreOffice/PyMuPDF/中文字体与预览脚本，详情页“立即生成预览”可在容器内使用；Word 预览仍由导入流水线生成。

---

## 已知限制（一期）

1. **预览覆盖率**：228 / 2,195 份 PPT 已按整本生成全页预览（227 本存量 + 1 本按需验证，共 5,338 张，每本上限 200 页，覆盖最长 120 页的模板）；1,627 份配套 Word 已全部生成整本预览。其余 PPT 详情页有「立即生成预览」按钮，点击后约 30–120 秒完成，后台上传资料也会自动排队；Word 预览由导入流水线生成。若要做全量离线补图，按 `export-previews.py --category` / `--limit` 分批跑，预估 10 秒/本、数百 MB 至 GB 磁盘。
2. **邮件**：`SMTP_AUTH_CODE` 未配置时仅回退到控制台输出，生产必须填 163 邮箱授权码。
3. **个别坏文件**：`PPT01537` 被 Office 判定文件损坏，页数与预览都无法读取，页数显示「待确认」，需替换原件后重跑。
4. **微信 / QQ 登录**：按钮已置灰，接口返回 501，留待二期。
5. **批量下载**：接口与权限位（`download:bulk`）已就绪并授予 VIP，前端暂未放入口。
