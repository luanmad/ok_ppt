# OK PPT 配置、数据模型、接口与源码

## 目录

1. 配置契约
2. 数据库字段
3. 接口契约
4. 错误码
5. 实现不变量
6. 源码索引
7. 兼容 WorkBuddy 的建议

## 1. 配置契约

所有站点配置存在 `site_settings` 的 key/value JSON 字符串中，通过 `SettingsService` 合并默认值、清洗和保存；没有为积分或邀请单独建表。

### `points`

```json
{
  "enabled": true,
  "registerBonus": 30,
  "inviteEnabled": true,
  "inviterBonus": 30,
  "inviteeBonus": 15,
  "inviteTitle": "邀请好友，双方得积分",
  "inviteDesc": "好友通过你的邀请链接注册成功后，双方都能获得积分奖励",
  "checkInEnabled": true,
  "checkInBonus": 20,
  "mbPerPoint": 1,
  "minCost": 0.1
}
```

清洗约束：

- `registerBonus / inviterBonus / inviteeBonus / checkInBonus`：整数，0–100000。
- `inviteTitle` 最长 40 字，空值回落默认。
- `inviteDesc` 最长 120 字，空值回落默认。
- `mbPerPoint`：0.1–1000，1 位小数。
- `minCost`：0.1–10000，1 位小数。
- `enabled / inviteEnabled / checkInEnabled`：只有显式 `false` 才关闭。

### `downloadQuota`

```json
{ "enabled": true, "dailyLimit": 30, "monthlyLimit": 100, "riskMonths": 4, "riskEnabled": true }
```

### `previewLimit`

- 默认 `0`，范围 0–500。
- `0` = 全部页；正整数 = 所有登录角色只看前 N 页。

### `registerPromo`

```json
{
  "enabled": false,
  "limit": 100,
  "bonus": 50,
  "title": "新用户注册福利",
  "desc": "推广期间，前 100 名注册的普通会员额外赠送 50 积分",
  "startedAt": ""
}
```

- `limit` 1–100000；`bonus` 0–100000。
- 开启时写 `startedAt`；关闭后再次开启会重置计时。
- 公开接口额外计算 `active / claimed / remaining`。

### `features`

```json
{ "register": true, "preview": true, "download": true, "bulkDownload": false, "wechatLogin": false, "qqLogin": false }
```

## 2. 数据库字段

### `users`

- `points Float @default(0)`：积分余额，0.1 精度。
- `referralCode String? @unique`：自己的邀请码，懒生成。
- `invitedBy Int?`：邀请人用户 id；关闭邀请奖励后仍保留。
- `invitedAt DateTime?`：绑定邀请关系时间。
- `vipExpireAt DateTime?`：VIP 到期时间。
- `downloadDisabled Boolean`：是否冻结下载。
- `downloadDisabledReason / downloadDisabledAt`：冻结原因与时间。
- `status`：`active | disabled`。
- `mustChangePassword Boolean @default(false)`：初始密码或后台重置后的临时密码标记；为 true 时只放行改密相关接口。
- `passwordHash`：bcrypt 哈希，永不存明文。

### `point_transactions`

- `type`：`REGISTER_BONUS | INVITE_INVITER | INVITE_INVITEE | DAILY_CHECKIN | DOWNLOAD | PROMO_BONUS | ADMIN_ADJUST`
- `amount`：正数获得、负数消耗。
- `balanceAfter`：变动后余额。
- `refType / refId`：关联资料或用户。
- `operatorId`：后台调整操作人。

### `check_ins`

- `userId + dayKey` 唯一。
- `dayKey` 为北京时间 `YYYY-MM-DD`。
- `points` 记录当次签到奖励。

### `download_usages`

- `userId + periodType + periodKey` 唯一。
- `periodType`：`day | month`。
- `periodKey`：`YYYY-MM-DD | YYYY-MM`，北京时间。
- `count`：已下载套数；同一资料重复下载也 +1。
- `limitSnapshot`：当周期生效上限，供风险检测使用。

### `vip_grants`

- `userId / grantedBy / grantedAt / expireAt / note / source`。
- 一期 `source=ADMIN`；支付未上线。

## 3. 接口契约

### 公开/会员

| 方法 | 路径 | 关键返回/入参 |
| --- | --- | --- |
| GET | `/api/site` | `settings.points` 含 `inviteEnabled / inviteTitle / inviteDesc / inviterBonus / inviteeBonus`，不含 `referralCode`；`registerPromo` 含 `active/claimed/remaining` |
| GET | `/api/materials` | 所有角色均返回 `coverUrl`（指向公开封面）；游客 `canPreview=false` |
| GET | `/api/materials/:code` | `coverUrl / downloadMode / downloadCost / pointsBalance / previewLimit / previewTotal / lockedPreviewPages / locked` |
| GET | `/api/materials/:code/cover` | 公开，返回第 1 页 image/jpeg；缓存 1 天，按 IP 限流，不计预览次数 |
| GET | `/api/materials/:code/pages/:pageNo` | 需登录 + `material:preview`；游客 401 |
| POST | `/api/auth/register` | `nickname` 必填唯一，`inviteCode?`，`code`，`captchaId`，`captchaCode` |
| POST | `/api/auth/change-password` | `currentPassword / password`；清除 `mustChangePassword` |
| GET | `/api/auth/me` | 登录态返回 `points / referralCode / inviteCount / checkIn / vipDaysLeft / mustChangePassword` |
| GET | `/api/me/points` | 余额、邀请码、邀请人数、签到状态、`config`、最近 20 条流水 |
| POST | `/api/me/check-in` | 当天签到；重复 400 |
| POST | `/api/materials/:code/download` | 返回 `url / expiresAt / expiresIn / pointCost / pointsBalance / downloadMode` |
| POST | `/api/materials/bulk-download` | 仅 `material:download:bulk`（VIP/超管），`codes` 最多 10 个 |

### 后台

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/PUT | `/api/admin/settings` | `points` 对象是积分与邀请的唯一入口；`PUT` 可整体保存 `form + features + downloadQuota + points + registerPromo + ...` |
| POST | `/api/admin/users/:id/points` | `amount` 正加负减，`note?`；扣减后不得为负 |
| PATCH | `/api/admin/users/:id` | `vipExpireAt` 发放/取消 VIP；`roles` 改角色；`downloadDisabled` 冻结下载 |
| GET | `/api/admin/users` | 返回 `points / inviteCount / vipExpireAt / downloadDisabled` |

## 4. 错误码

| 场景 | HTTP | code / message |
| --- | --- | --- |
| 游客访问需登录接口 | 401 | `请先登录` |
| 注册关闭 | 403 | `当前暂未开放注册，请关注站点公告` |
| 邀请码无效/邀请人停用 | 400 | `邀请码无效或邀请人账号已停用` |
| 昵称重复 | 409 | `该昵称已被使用，请更换` |
| 积分不足 | 403 | code `POINTS_INSUFFICIENT`，message 含所需/当前积分 |
| 今日配额用尽 | 429 | code `DOWNLOAD_DAILY_LIMIT` |
| 本月配额用尽 | 429 | code `DOWNLOAD_MONTHLY_LIMIT` |
| 重复签到 | 400 | `今天已经签到过了，明天再来` |
| 签到关闭 | 400 | `每日签到暂未开放` |
| 下载被冻结 | 403 | `下载功能已被管理员冻结，请联系客服` |
| 批量下载无权限 | 403 | `当前账号不支持批量下载` |
| 初始密码未修改 | 403 | `初始密码仅用于首次登录，请先修改密码` |

## 5. 实现不变量

1. `SettingsService.getAll()` 末尾必须执行 `sanitizePoints(all.points)`；否则公开接口可能返回未清洗字段。
2. `getPublic()` 只暴露邀请配置，不暴露任何用户的 `referralCode`。
3. `grantReferral()` 先写 `invitedBy / invitedAt`，再判断 `inviteEnabled`；关闭时直接返回，不能提前跳过关系写入。
4. 注册奖励、邀请奖励、推广奖励必须在注册事务内完成；邀请码无效时不能先创建用户。
5. `chargeInTx()` 必须使用 `points >= cost` 条件更新，不能先读余额再无条件扣减。
6. 下载配额与积分扣减必须在同一个令牌兑换事务内，任一失败都回滚。
7. `check_ins` 依赖唯一索引兜底，不能只靠“先查再插”。
8. `buildUserContext()` 每次请求都按 `vipExpireAt` 过滤 VIP 角色与权限；不要缓存过期 VIP 权限。
9. `DownloadUsage` 的日/月计数必须用 `updateMany where count < limit` 原子占用。
10. 后台 `AdminSettingsView.save()` 会整体 PUT `points`；新增字段必须同步初始化到前端响应式对象，否则会被默认值覆盖。
11. 封面必须走独立的公开接口（只第 1 页）；不要为了“游客看封面”把 `pages/:pageNo` 的 `@RequirePermissions(P.MATERIAL_PREVIEW)` 去掉。
12. `mustChangePassword=true` 时，鉴权守卫必须放行 `/auth/me`、`/auth/change-password`、`/auth/logout`、`/auth/refresh`、`/site` 和 `/materials/:code/cover`，其余接口 403。
13. `.env` 的 `ADMIN_INIT_PASSWORD` 只能用于首次 seed，seed 成功后必须清空；不能把明文密码当作长期配置。

## 6. 源码索引

| 领域 | 文件 |
| --- | --- |
| 配置默认值、清洗、公开接口 | `apps/api/src/modules/settings/settings.service.ts` |
| 积分、邀请、签到、扣费 | `apps/api/src/modules/points/points.service.ts` |
| 注册、邀请码校验、邀请奖励事务 | `apps/api/src/modules/auth/auth.service.ts` |
| VIP/角色生效判定 | `apps/api/src/common/jwt-auth.guard.ts` |
| 角色权限码 | `apps/api/src/common/permissions.ts` |
| 下载配额 | `apps/api/src/modules/materials/download-quota.service.ts` |
| 预览/下载模式/详情字段、公开封面 | `apps/api/src/modules/materials/materials.service.ts`、`materials.controller.ts` |
| 改密、密码强度、初始密码强制改密 | `apps/api/src/modules/auth/auth.service.ts`、`common/jwt-auth.guard.ts`、`prisma/seed.ts` |
| 后台 VIP 发放与积分调整 | `apps/api/src/modules/admin/admin-users.service.ts` |
| 数据表 | `apps/api/prisma/schema.prisma` |
| 前台登录/邀请展示 | `apps/web/src/views/AuthView.vue`、`HomeView.vue`、`UserCenterView.vue` |
| 后台积分/邀请配置 | `apps/web/src/views/admin/AdminSettingsView.vue` |
| 接口说明 | `docs/接口说明.md` |

## 7. 兼容 WorkBuddy 的建议

- 把本 Skill 目录整体复制到 WorkBuddy 的 Skill 根目录；保持 `SKILL.md` 与 `references/` 的相对结构。
- WorkBuddy 执行代码任务时，先读 `SKILL.md`，只有需要字段/接口时才读 `references/contracts.md`，避免把全部规则一次性塞进上下文。
- 如果 WorkBuddy 只能加载单个 Markdown，可把 `SKILL.md` 作为入口，并在任务提示中附上仓库路径 `D:\WorkBuddy\ok_ppt`。
- 任何规则变更后，至少同步更新：`SKILL.md` 的硬口径表、`references/rules.md` 的验收清单、`references/contracts.md` 的配置/接口字段。
