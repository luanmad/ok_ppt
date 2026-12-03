# OK PPT 会员、积分、邀请与配额细则

## 目录

1. 身份与权限矩阵
2. 积分获取
3. 积分消耗与下载
4. 邀请
5. 签到
6. 下载配额
7. 推广期注册奖励
8. 边界与并发
9. 验收清单

## 1. 身份与权限矩阵

### 游客（未登录）

- 可访问资料列表与详情元信息。
- 列表与详情都能看到第 1 页封面图（公开接口 `GET /api/materials/:code/cover`），但 `canPreview=false`、详情 `pages=[]`、`locked=true`，`pages/:pageNo` 返回 401。
- 封面不计预览次数、不算会员预览额度；抓取受 IP 限流约束。
- 不可下载，不可收藏，不可查看下载记录。
- `/api/site` 不返回任何人的 `referralCode`。

### 普通会员（USER）

- 权限码包含 `material:list`、`material:detail`、`material:preview`、`material:download`、`favorite:manage`、`download:history`。
- 可逐页预览；若全站 `previewLimit>0`，只能看前 N 页，超出页接口返回 403。
- 可下载 PPT/Word，按积分计费。
- 可签到、使用邀请码、查看自己的邀请码与邀请人数。
- 不具备 `material:download:bulk`，不能批量下载。

### VIP 会员

- 拥有 `VIP` 角色且 `vipExpireAt` 为空或未过期才生效；过期后 `buildUserContext` 会移除 VIP 角色及其权限。
- 权限包含普通会员能力，外加 `material:download:bulk`。
- 下载免积分（`downloadMode='vip'`、`pointCost=0`）。
- **仍占用日/月下载配额**。
- 批量下载最多 10 个资料。

### 超级管理员

- 拥有 `SUPER_ADMIN` 角色；后台 seed 同时给管理员 `USER + SUPER_ADMIN`。
- `isVip=true`，下载免积分。
- `isSuperAdmin=true`，日/月配额和连续满额风险检测全部豁免。
- 拥有全部后台权限：用户查看/修改、资料查看/修改、站点设置、审计日志。

### 预览规则

- 预览页数来自 `SiteSettings.previewLimit`：`0` = 全部，正整数 = 所有登录角色统一只看前 N 页。
- 游客无 `material:preview` 权限，不能预览。
- PPT 与 Word 都适用，不区分 VIP。
- 详情返回 `previewLimit`（0 转为 null）、`previewTotal`、`lockedPreviewPages`，前端据此显示锁定页。

### 下载模式

- `downloadMode='locked'`：游客或无下载权限。
- `downloadMode='points'`：普通会员按积分。
- `downloadMode='vip'`：VIP / 超管免积分。
- 详情 `downloadCost`：VIP/游客为 0；普通会员按文件大小实时计算。
- 当前 Word 不设置 VIP 专属限制，`docVipOnly` 固定为 false。

## 2. 积分获取

| 来源 | 流水类型 | 默认值 | 规则 |
| --- | --- | --- | --- |
| 注册赠送 | `REGISTER_BONUS` | 30 | 每次成功注册发一次；`registerBonus=0` 不写流水 |
| 邀请人奖励 | `INVITE_INVITER` | 30 | 被邀请人注册成功后发给邀请人 |
| 被邀请人奖励 | `INVITE_INVITEE` | 15 | 在注册赠送之外额外发 |
| 每日签到 | `DAILY_CHECKIN` | 20 | 北京时间每天一次 |
| 推广期注册奖励 | `PROMO_BONUS` | 50 | 前 N 名额外发，叠加在注册赠送之上 |
| 后台调整 | `ADMIN_ADJUST` | — | 可正可负；扣减后不得为负 |

- 所有奖励 `<=0` 时不写积分流水。
- 积分统一 0.1 精度；`addPoints` 会先 `roundPoints`，再更新余额并写 `balanceAfter`。
- 后台手动调整范围 -1,000,000 到 1,000,000，0 被拒绝。
- 注册关闭时 `POST /api/auth/email-code`（`scene=register`）和 `POST /api/auth/register` 都返回 403“当前暂未开放注册，请关注站点公告”。

## 3. 积分消耗与下载

### 计费

```text
mb = fileSize / 1048576
raw = mb / mbPerPoint
charged = floor(raw * 10 + 1e-9) / 10
cost = roundPoints(max(minCost, charged))
```

- `points.enabled=false`：`costForSize` 直接返回 0，`chargeInTx` 不扣积分。
- `cost<=0`：不写 `DOWNLOAD` 流水。
- 普通会员余额不足：403 `POINTS_INSUFFICIENT`，提示需多少、当前多少。
- 扣费在兑换下载令牌的事务内执行：`updateMany where points >= cost` 原子扣减，并发下不会扣成负数。
- 事务顺序：配额预检/准备 → 核销令牌 → 扣配额 → 扣积分 → 写下载日志 → 资料下载数 +1。
- 任一环节失败，事务回滚，令牌不消耗、配额和积分不扣。
- 下载令牌 5 分钟有效、一次性、绑定用户与资料。

## 4. 邀请

### 邀请码

- 生成：`OK` + `randomBytes(4).toString('hex').toUpperCase()`，即 `OK` + 8 位十六进制。
- 唯一：`users.referral_code` 唯一索引；生成时最多重试 12 次。
- 懒生成：老用户 `referralCode` 为空时，`/auth/me` 或 `/me/points` 调用 `ensureReferralCode` 生成并落库。

### 注册使用

- 注册 DTO `inviteCode` 可选；服务端 `trim().toUpperCase()`。
- 邀请人查询条件：`referralCode` 匹配且 `status='active'`。
- 无效/停用：400“邀请码无效或邀请人账号已停用”。
- 成功后事务内写被邀请人 `invitedBy`、`invitedAt`。
- 邀请人数：`count(users where invitedBy = 邀请人 id)`。

### 奖励开关

- `inviteEnabled=false`：
  - 仍写 `invitedBy / invitedAt`，邀请人数仍增加。
  - 不写 `INVITE_INVITER` / `INVITE_INVITEE`。
  - 前台隐藏邀请码、复制入口；个人中心显示“暂未开放”。
- `inviteEnabled=true`：
  - `inviterBonus>0` 才发邀请人奖励。
  - `inviteeBonus>0` 才发被邀请人奖励。
  - 两者都为 0 时不发积分，但关系仍保留。
- 注册页邀请码字段仅在 `inviteEnabled=true` 时显示；邀请链接进入时预填。
- 已登录用户访问 `/login` 显示已登录面板，不显示注册表单。
- **反作弊缺口**：后端注册接口不校验请求者是否已登录，也没有防止同一人多账号互邀的专门规则；当前只能靠前端隐藏注册表单，不能对外宣称“绝对禁止自邀”。
- 首页邀请卡条件：已登录 + `inviteEnabled !== false` + 至少一方奖励 > 0。

### 可见性

- 自己的邀请码只在登录态接口返回：`/auth/me`、`/me/points`。
- `/api/site` 公开接口只返回 `points.inviteEnabled / inviteTitle / inviteDesc / inviterBonus / inviteeBonus`，不返回 `referralCode`。
- 游客通过 `?invite=CODE` 进入注册页时，页面预填链接中的邀请码；这是游客唯一能看到邀请码的场景。
- 邀请链接由前端用 `window.location.origin + '/login?invite=' + encodeURIComponent(code)` 生成。

## 5. 签到

- 周期：北京时间 `dayKey=YYYY-MM-DD`，由 `beijingParts()` 生成。
- 唯一约束：`check_ins(user_id, day_key)`。
- 流程：检查 `checkInEnabled` → 插入 `check_ins` → 加积分 → 返回账户概览。
- 重复：Prisma `P2002` 转为 400“今天已经签到过了，明天再来”。
- 关闭：400“每日签到暂未开放”。
- 无自动签到任务；00:00 只是允许下一次手动签到。

## 6. 下载配额

- 配置 `downloadQuota`：`enabled`、`dailyLimit`、`monthlyLimit`、`riskMonths`、`riskEnabled`。
- 默认：开启，30/天，100/月，连续 4 个月满额提醒。
- `limit=0` 表示该项不限。
- 计数对象：普通会员、VIP；超级管理员豁免。
- 同一资料重复下载也 +1。
- 周期键：日 `YYYY-MM-DD`，月 `YYYY-MM`，均按北京时间。
- 日/月计数行 `download_usages` 唯一键 `(user_id, period_type, period_key)`。
- 满额：429，code 分别为 `DOWNLOAD_DAILY_LIMIT`、`DOWNLOAD_MONTHLY_LIMIT`。
- 风险提醒：连续 N 个自然月每月 `count >= limitSnapshot`，生成 `risk_alerts`，只提示不封号。
- 管理员冻结：`downloadDisabled=true`，下载预检直接 403；不影响登录/预览/收藏。

## 7. 推广期注册奖励

- 配置 `registerPromo`：
  - `enabled`：默认 false
  - `limit`：默认 100
  - `bonus`：默认 50
  - `title` / `desc`：前台文案
  - `startedAt`：活动开始时间；关闭再开启会重新计时
- 生效条件：`enabled=true`、`bonus>0`、`limit>0`、`startedAt` 合法。
- 排名：在注册事务内统计 `createdAt >= startedAt` 且 `id <= 当前新用户 id` 的用户数，得到含本次的名次。
- 名次 `<= limit` 才发 `PROMO_BONUS`；名额满后公开接口 `active=false`，前台隐藏提示。
- 奖励是**额外**发放：注册用户实际到账 `registerBonus + promoBonus`，不是总共只有 promoBonus。
- 推广奖励与邀请奖励可叠加。

## 8. 边界与并发

- 注册：昵称必填 2–20 位、唯一；邮箱/手机号唯一；验证码消费与用户创建在同一流程。
- 邀请码无效时整个注册失败，不会创建账号。
- 邀请奖励、注册奖励、推广奖励都在注册事务内发放，避免部分成功。
- 积分余额与流水同事务；`normalizeBalance` 修正 SQLite REAL 浮点尾差。
- 下载配额使用 `updateMany where count < limit` 原子占用，防并发超卖。
- 积分扣减使用 `updateMany where points >= cost`，防并发扣成负数。
- VIP 过期在每次请求解析 JWT 时判断，无需定时任务降级。
- 被禁用账号在鉴权时直接视为未登录/401；公开接口携带无效令牌按游客处理。

## 9. 验收清单

1. 游客访问首页：无邀请卡、无邀请码；`GET /api/site` 无 `referralCode`。
2. 游客打开 `/login`：显示登录/注册表单。
3. 登录用户打开 `/login`：显示“你已登录”、自己的邀请码、复制链接、退出按钮，不显示注册表单。
4. 登录用户首页：显示邀请卡；关闭邀请奖励后消失。
5. 开启邀请，`inviterBonus=20`、`inviteeBonus=5`：邀请人注册 30 分；被邀请人注册 35 分；邀请人变 50 分、邀请人数 1。
6. 关闭邀请，再用同一邀请码注册：被邀请人 30 分；邀请人仍 50 分；邀请人数变 2（关系保留、积分不发）。
7. 签到第一次成功；同一天第二次 400；次日 00:00 后可再签。
8. 35.64MB 文件、1MB=1 分：普通会员扣 35.6 分；VIP/超管扣 0；日/月配额普通会员和 VIP 都 +1，超管不计。
9. 积分不足：403 `POINTS_INSUFFICIENT`，配额不变、令牌仍可用或未签发。
10. 日配额用尽：429 `DOWNLOAD_DAILY_LIMIT`；月配额用尽：429 `DOWNLOAD_MONTHLY_LIMIT`。
11. 推广活动前 N 名：到账 `registerBonus + promoBonus`；第 N+1 名只到账 `registerBonus`。
12. 全站 `previewLimit=10`：登录用户详情只返回前 10 页；第 11 页 403；游客仍无预览。
13. 游客首页卡片有真实封面，`GET /api/materials/:code/cover` 200；同一资料 `GET /api/materials/:code/pages/1` 401。
14. 超管首次 seed 后 `.env` 中无明文密码；用初始密码登录被跳到 `/change-password`，访问 `/admin/settings` 被重定向回改密页。
15. 完成改密后可正常进入后台；`/auth/me` 的 `mustChangePassword` 变为 false，旧临时密码不能再登录。
16. 后台给某用户重置密码后，该用户下次登录同样进入强制改密页。
