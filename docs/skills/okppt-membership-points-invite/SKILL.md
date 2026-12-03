---
name: okppt-membership-points-invite
description: OK PPT 职业规划资料站的会员层级、积分获取与消耗、邀请奖励、每日签到、下载配额和后台配置规则。Use when explaining, implementing, testing, or changing OK PPT membership/points/download/invite behavior, including WorkBuddy development, API or data-model design, download pricing, referral links, guest-vs-logged-in visibility, and admin switches.
---

# OK PPT 会员、积分与邀请规则

把本站已落地的业务口径整理成可移植的领域 Skill，供 WorkBuddy 或其他 AI 工具直接读取、解释、开发或验收。规则以 2026-12-03 的代码为准；代码与文档冲突时以代码为准，并在改代码后同步更新本 Skill。

## 使用流程

1. 先判定问题属于：会员权限、积分赚取/消耗、邀请、签到、下载配额、后台配置。
2. 本页的“硬口径”可直接作为回答和实现依据。
3. 需要字段、接口、默认值、错误码或源码位置时，读 `references/contracts.md`。
4. 需要完整权限矩阵、边界情况、测试清单时，读 `references/rules.md`。
5. 改代码前先核对 `references/contracts.md` 中的源码路径；不要把积分规则写死在前端。

## 会员层级

| 身份 | 预览 | 下载 | 积分 | 日/月配额 | 批量下载 |
| --- | --- | --- | --- | --- | --- |
| 游客（未登录） | 列表与详情可见第 1 页封面图，无逐页预览 | 不可下载 | 无 | 不适用 | 不可 |
| 普通会员（USER） | 可逐页预览，受全站 `previewLimit` 限制 | 按积分扣费 | 可赚取、可消耗 | 计数 | 不可 |
| VIP 会员 | 同普通会员 | 免积分 | 不扣积分 | **仍计数** | 可，最多 10 个 |
| 超级管理员 | 同会员 | 免积分 | 不扣积分 | **完全豁免** | 可 |

- 有效 VIP = 拥有 `VIP` 角色且 `vipExpireAt` 为空或未过期；过期后鉴权时直接丢弃 VIP 角色与权限，回落为普通会员。
- 后台发放 VIP 必须写 `vipExpireAt`；只勾选 VIP 角色但未填到期时间时，默认发 30 天。
- VIP 目前只有后台人工发放（`vip_grants.source=ADMIN`），没有支付购买链路；`PAYMENT` 仅为二期预留。
- 超级管理员在代码里同时被视为 VIP（`isVip=true`），但额外享有配额豁免和后台权限。
- 全站预览页数 `previewLimit=0` 表示所有登录角色看全部页；大于 0 时所有登录角色统一只看前 N 页，第 N+1 页接口返回 403。
- PPT 与 Word 采用同一套会员、积分、配额规则；当前 Word 不单独限制 VIP（`docVipOnly=false`）。
- **封面例外**：`GET /api/materials/:code/cover` 公开返回第 1 页，游客在列表卡片和详情页都能看到封面；`GET /api/materials/:code/pages/:pageNo` 仍要求登录 + `material:preview`，游客 401。封面不计预览次数，按 IP 限流（默认 900 次/分钟）。

## 积分口径

- 积分精度固定到 **0.1**，展示和记账都按 0.1 取整；下载费用向下取整到 0.1。
- 赚取来源：注册赠送、邀请奖励、每日签到、推广期注册奖励、后台手动调整。
- 消耗来源：普通会员下载原件。VIP / 超级管理员下载不扣积分。
- `points.enabled=false` 只关闭“下载扣积分”，不关闭注册、邀请、签到等赚取逻辑；此时下载费用为 0，但配额仍照常计算。
- 积分不足返回 403 `POINTS_INSUFFICIENT`，不扣配额、不消耗下载令牌。
- 所有积分变动都写 `point_transactions`，包含变动值、变动后余额、类型、备注、关联资料/用户；后台手动调整也走同一流水。

### 下载计费公式

```text
mb = fileSize / 1024 / 1024
raw = mb / mbPerPoint
charged = floor(raw * 10) / 10
cost = max(minCost, charged)
```

默认 `mbPerPoint=1`（1MB=1 积分）、`minCost=0.1`。例：35.64MB → 35.6 积分；517KB → 0.5 积分；254KB → 0.2 积分。计算结果再按 0.1 精度归一。

## 邀请规则

- 邀请码格式：`OK` + 8 位大写十六进制，例如 `OK5E2B1D03`；数据库唯一。
- 邀请链接：`<站点域名>/login?invite=<CODE>`，注册页会预填邀请码并提示双方奖励。
- 只有**新注册账号**能使用邀请码；已登录用户访问 `/login` 不显示注册表单，避免当前登录态重复注册。后端没有额外的“请求者已登录”校验，也没有防止同一人多账号互邀的专门规则；需要反作弊时必须另行设计。
- 注册时邀请码会 `trim().toUpperCase()` 后查找邀请人；邀请人必须存在且状态为 `active`，否则返回“邀请码无效或邀请人账号已停用”。
- 邀请关系写入被邀请人的 `invitedBy / invitedAt`，邀请人数按 `invitedBy` 统计。
- `inviteEnabled=true` 且对应奖励 > 0 时：邀请人得 `inviterBonus`，被邀请人额外得 `inviteeBonus`。
- **`inviteEnabled=false` 时仍接受邀请码并记录邀请关系，但双方都不发积分**；前台隐藏邀请码、邀请链接和复制入口，个人中心显示“暂未开放”。
- 邀请奖励与“推广期前 N 名注册奖励”是两套独立规则，可叠加，不要混为一谈。

### 登录态可见性

- **未登录游客**：`GET /api/site` 不返回任何邀请码；首页、登录页不展示邀请码或邀请链接。只有打开别人分享的 `?invite=CODE` 链接时，注册页才预填该链接里的邀请码。
- **已登录用户**：可在首页邀请卡、个人中心、`/login` 的已登录面板看到自己的邀请码、邀请人数和复制邀请链接。
- 已登录用户访问 `/login` 不再显示登录/注册表单，而是显示“你已登录”、自己的邀请码、复制链接、进入个人中心/后台、退出登录。
- 老用户 `referralCode` 为空时，访问 `/auth/me` 或 `/me/points` 会懒生成并落库，不需要单独迁移。

## 每日签到

- 按**北京时间自然日**计算，`00:00` 重置可签状态；不是自动签到，用户仍需点击“立即签到”。
- 每个用户每天只能签一次，数据库 `check_ins(user_id, day_key)` 唯一约束兜底并发；重复签到返回 400“今天已经签到过了”。
- 默认奖励 20 积分；`checkInEnabled=false` 时签到接口返回“每日签到暂未开放”。
- 没有“凌晨自动帮用户签到”的定时任务；如果产品需要自动签到，必须另行实现，不能声称已有。

## 下载配额

- 默认每日 30 套、每月 100 套；`0` 表示不限。
- 每成功下载一次计 1 套；同一资料重复下载也计数。
- 普通会员和 VIP 都计数；只有超级管理员豁免。
- 日额度用尽返回 429 `DOWNLOAD_DAILY_LIMIT`，月额度用尽返回 429 `DOWNLOAD_MONTHLY_LIMIT`。
- 配额、积分、下载令牌在同一事务内扣减；任一失败都不消耗令牌。
- 管理员可冻结某用户下载（`downloadDisabled`），不影响登录、预览、收藏；冻结后下载接口返回 403。
- 连续 N 个月（默认 4 个月）每月都满额会生成风险提醒，只提示、不自动封号。

## 后台配置

积分与邀请的唯一配置入口是后台“站点设置”的 `points` JSON 对象，通过 `PUT /api/admin/settings` 整体保存。不要把邀请奖励拆成新表或新的顶层配置。

| 字段 | 默认 | 作用 |
| --- | --- | --- |
| `enabled` | true | 普通会员下载是否扣积分 |
| `registerBonus` | 30 | 注册赠送积分 |
| `inviteEnabled` | true | 邀请奖励总开关；关闭只停发积分，保留邀请关系 |
| `inviterBonus` | 30 | 邀请人奖励 |
| `inviteeBonus` | 15 | 被邀请人额外奖励 |
| `inviteTitle` | 邀请好友，双方得积分 | 前台邀请卡标题，最长 40 字 |
| `inviteDesc` | 好友通过你的邀请链接注册成功后，双方都能获得积分奖励 | 前台邀请说明，最长 120 字 |
| `checkInEnabled` | true | 每日签到开关 |
| `checkInBonus` | 20 | 签到奖励 |
| `mbPerPoint` | 1 | 每多少 MB 消耗 1 积分 |
| `minCost` | 0.1 | 单次下载最低积分 |

相关但独立的配置：`downloadQuota`（日/月配额与风险月数）、`previewLimit`（全站预览页数）、`registerPromo`（推广期前 N 名额外奖励）、`features.register`（注册总开关）。

### 超管初始密码

- `.env` 只允许保留 `ADMIN_EMAIL` 与可选的 `ADMIN_INIT_PASSWORD`，且只供首次 `seed` 使用；密码 bcrypt 入库后立即从 `.env` 清空，不长期保存明文。
- 未配置初始密码时由 seed 随机生成一次性密码，只在控制台打印一次。
- 超管与后台重置过密码的账号 `mustChangePassword=true`；未改密前只能访问 `/auth/me`、`/auth/change-password`、`/auth/logout`、`/auth/refresh`、`/site` 和公开封面，其余接口 403。
- 找回密码：`npm run admin:reset-password -- --email <账号>`，生成一次性临时密码并再次强制改密。

## 最容易搞错的点

- 游客能看到封面图并可进入详情，但**不能看第 2 页及之后的分页预览**，也不能下载；不要把“封面公开”误写成“预览公开”。
- 推广奖励是“在注册赠送积分之外额外送 M”，不是“总共只有 M”；当前按 `registerBonus + promoBonus` 发放。
- 关闭邀请奖励不等于清除邀请关系；`invitedBy` 仍保留，邀请人数继续增加，只是不发积分。
- VIP 免积分但**不免配额**；超级管理员才免配额。
- 游客不能看到邀请码，但通过邀请链接进入注册页时能看到并预填该链接里的邀请码。
- 登录页对已登录用户不是“再登录一次”，而是展示其邀请码和退出入口。
- 积分与配额的周期都按北京时间自然日/自然月，不是服务器本地时区。

## 详细资料

- `references/rules.md`：完整权限矩阵、积分/邀请/签到/配额边界、验收清单。
- `references/contracts.md`：配置字段、数据库字段、接口、错误码、源码路径与实现不变量。
