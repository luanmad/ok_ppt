#!/usr/bin/env node
/**
 * 一期全链路冒烟脚本（无第三方依赖，Node 18+ fetch）
 * 覆盖：站点 → 列表/详情 → 注册 → 预览 → 权限拦截 → 后台发 VIP → 一次性下载 → 后台设置/审计
 *
 * 用法：node scripts/smoke-test.mjs [baseUrl]
 * 默认 http://localhost:3000/api，可用 SMOKE_BASE 环境变量覆盖。
 */
const BASE = (process.env.SMOKE_BASE || process.argv[2] || 'http://localhost:3000/api').replace(/\/$/, '');
const RUN_ID = String(Date.now()).slice(-6);
const SMOKE_EMAIL = `smoke${RUN_ID}@okppt.local`;
const SMOKE_PHONE = `139${RUN_ID}${String(Math.floor(Math.random() * 100)).padStart(2, '0')}`;
const SMOKE_PASSWORD = 'Smoke@123456';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@okppt.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@123456';

let passed = 0;
let failed = 0;
const failures = [];

function ok(name, extra = '') {
  passed += 1;
  console.log(`  ✓ ${name}${extra ? ` — ${extra}` : ''}`);
}
function bad(name, detail) {
  failed += 1;
  failures.push(`${name}: ${detail}`);
  console.log(`  ✗ ${name} — ${detail}`);
}
function section(title) {
  console.log(`\n${title}`);
}

class Client {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  saveCookies(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const line of list) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) this.cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
    }
  }
  async req(method, path, body, opts = {}) {
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') {
      headers['X-Timestamp'] = String(Date.now());
      headers['X-Nonce'] = `${Date.now()}${Math.random().toString(16).slice(2)}`;
    }
    const cookie = this.cookieHeader();
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    this.saveCookies(res);
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json().catch(() => null) : await res.arrayBuffer();
    return { status: res.status, data, headers: res.headers };
  }
  get(path, opts) {
    return this.req('GET', path, undefined, opts);
  }
  post(path, body) {
    return this.req('POST', path, body === undefined ? {} : body);
  }
  patch(path, body) {
    return this.req('PATCH', path, body);
  }
  put(path, body) {
    return this.req('PUT', path, body);
  }
  async captcha() {
    const r = await this.get('/auth/captcha');
    return r.data?.data || {};
  }
}

function pickCookie(client, name) {
  return client.cookies.get(name);
}

async function main() {
  console.log(`\n职业规划资料站 · 全链路冒烟测试\nBASE = ${BASE}\n`);
  const guest = new Client('guest');

  section('1. 站点与公开列表');
  {
    const r = await guest.get('/site');
    if (r.status === 200 && r.data?.data?.settings?.siteName) {
      ok('GET /site', `${r.data.data.stats.materialCount} 份资料 / ${r.data.data.categories.length} 个分类`);
    } else bad('GET /site', `status=${r.status}`);
  }
  let firstCode = '';
  {
    const r = await guest.get('/materials?page=1&pageSize=4');
    const d = r.data?.data;
    if (r.status === 200 && d?.items?.length) {
      firstCode = d.items[0].code;
      ok('GET /materials', `total=${d.total}，首页 ${d.items.length} 条`);
      if (d.items[0].canPreview === false) ok('游客列表不含预览图（coverUrl=null）');
    } else bad('GET /materials', `status=${r.status}`);
  }
  {
    const r = await guest.get(`/materials/${firstCode}`);
    if (r.status === 200 && r.data?.data?.locked === true) ok('游客详情返回 locked=true', firstCode);
    else bad('游客详情', `status=${r.status} locked=${r.data?.data?.locked}`);
  }
  {
    const r = await guest.get(`/materials/${firstCode}/pages/1`);
    if ([401, 403].includes(r.status)) ok(`游客访问预览图被拦截 ${r.status}`);
    else bad('游客预览拦截', `status=${r.status}`);
  }

  section('2. 注册（图形验证码 + 邮箱验证码）');
  const user = new Client('member');
  let registered = false;
  {
    const cap = await user.captcha();
    if (!cap.id || !cap.svgDataUrl) bad('获取图形验证码', JSON.stringify(cap).slice(0, 120));
    else {
      ok('获取图形验证码', `id=${cap.id.slice(0, 8)}…${cap.code ? ` code=${cap.code}` : ''}`);
      const mail = await user.post('/auth/email-code', { email: SMOKE_EMAIL, scene: 'register', captchaId: cap.id, captchaCode: cap.code });
      if (mail.status === 200 || mail.status === 409) {
        ok('发送邮箱验证码', `status=${mail.status}`);
        const devCode = mail.data?.data?.devCode;
        const cap2 = await user.captcha();
        const reg = await user.post('/auth/register', {
          email: SMOKE_EMAIL,
          phone: SMOKE_PHONE,
          password: SMOKE_PASSWORD,
          code: devCode || '000000',
          captchaId: cap2.id,
          captchaCode: cap2.code,
        });
        if (reg.status === 200) {
          registered = true;
          ok('注册成功并下发会话', `nickname=${reg.data?.data?.user?.nickname}`);
        } else if (reg.status === 409) {
          ok('账号已存在，改用登录（脚本可重复运行）');
        } else {
          bad('注册', `status=${reg.status} ${JSON.stringify(reg.data).slice(0, 160)}`);
        }
      } else bad('发送邮箱验证码', `status=${mail.status} ${JSON.stringify(mail.data).slice(0, 160)}`);
    }
  }

  section('3. 会员登录与会话');
  {
    const cap = await user.captcha();
    const r = await user.post('/auth/login', { account: SMOKE_EMAIL, password: SMOKE_PASSWORD, captchaId: cap.id, captchaCode: cap.code });
    if (r.status === 200) {
      ok('会员登录', `isVip=${r.data?.data?.user?.isVip}`);
      if (pickCookie(user, 'okppt_at')) ok('Access Token Cookie（okppt_at）已下发');
      if (pickCookie(user, 'okppt_rt')) ok('Refresh Token Cookie（okppt_rt）已下发');
    } else bad('会员登录', `status=${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
  }
  {
    const me = await user.get('/auth/me');
    if (me.status === 200 && me.data?.data?.email === SMOKE_EMAIL) ok('GET /auth/me', `roles=${me.data.data.roles.join(',')}`);
    else bad('GET /auth/me', `status=${me.status}`);
  }
  {
    const d = await user.get(`/materials/${firstCode}`);
    const detail = d.data?.data;
    if (d.status === 200 && detail?.canPreview && detail.pages.length) ok('会员可见分页列表', `pages=${detail.pages.length}`);
    else bad('会员分页列表', `status=${d.status} pages=${detail?.pages?.length}`);
  }
  if (firstCode) {
    const r = await user.get(`/materials/${firstCode}/pages/1`);
    if (r.status === 200 && (r.headers.get('content-type') || '').includes('image')) ok('会员拉取预览图', `${(r.headers.get('content-type') || '').split(';')[0]}`);
    else bad('会员预览图', `status=${r.status}`);
  }

  section('4. 权限矩阵：普通会员按积分下载');
  {
    const d = await user.get(`/materials/${firstCode}`);
    const detail = d.data?.data;
    if (d.status === 200 && detail?.canDownload && detail?.downloadMode === 'points') {
      ok('普通会员具备积分下载权限', `cost=${detail.downloadCost} balance=${detail.pointsBalance}`);
    } else bad('普通会员下载权限', `status=${d.status} mode=${detail?.downloadMode}`);
  }
  {
    const r = await user.post(`/materials/${firstCode}/download`, {});
    if (r.status === 200 && typeof r.data?.data?.pointCost === 'number') {
      ok('普通会员创建下载票据', `cost=${r.data.data.pointCost}`);
    } else if (r.status === 403 && r.data?.code === 'POINTS_INSUFFICIENT') {
      ok('积分不足时拒绝下载', JSON.stringify(r.data?.message || '').slice(0, 60));
    } else bad('普通会员下载链路', `status=${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
  {
    const f1 = await user.post(`/materials/${firstCode}/favorite`, {});
    const f2 = await user.post(`/materials/${firstCode}/favorite`, {});
    if (f1.status === 200 && f2.status === 200 && f1.data?.data?.favorited !== f2.data?.data?.favorited) ok('收藏切换', `${f1.data.data.favorited} → ${f2.data.data.favorited}`);
    else bad('收藏切换', `status=${f1.status}/${f2.status}`);
  }

  section('5. 后台登录与 VIP 发放');
  const admin = new Client('admin');
  let adminUser = null;
  {
    const cap = await admin.captcha();
    const r = await admin.post('/auth/login', { account: ADMIN_EMAIL, password: ADMIN_PASSWORD, captchaId: cap.id, captchaCode: cap.code });
    if (r.status === 200 && r.data?.data?.user?.roles?.includes('SUPER_ADMIN')) {
      adminUser = r.data.data.user;
      ok('管理员登录', `roles=${adminUser.roles.join(',')}`);
    } else bad('管理员登录', `status=${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
  }
  {
    const r = await admin.get('/admin/overview');
    if (r.status === 200) ok('GET /admin/overview', `users=${r.data.data.users} materials=${r.data.data.materials}`);
    else bad('后台概览', `status=${r.status}`);
  }
  let memberId = 0;
  {
    const r = await admin.get(`/admin/users?keyword=${SMOKE_EMAIL}`);
    memberId = r.data?.data?.items?.[0]?.id || 0;
    if (r.status === 200 && memberId) ok('后台检索用户', `id=${memberId}`);
    else bad('后台检索用户', `status=${r.status}`);
  }
  if (memberId) {
    const expire = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
    const r = await admin.patch(`/admin/users/${memberId}`, {
      roles: ['USER', 'VIP'],
      vipExpireAt: expire,
      note: 'smoke-test 自动发放 30 天',
    });
    if (r.status === 200 && r.data?.data?.vipExpireAt) ok('后台发放 VIP（30 天）', `expire=${r.data.data.vipExpireAt}`);
    else bad('发放 VIP', `status=${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
  }
  {
    const me = await user.get('/auth/me');
    if (me.status === 200 && me.data?.data?.isVip === true) ok('会员侧 VIP 状态生效', `剩余 ${me.data.data.vipDaysLeft} 天`);
    else bad('VIP 状态同步', `status=${me.status} isVip=${me.data?.data?.isVip}`);
  }

  section('6. 一次性下载令牌');
  {
    const t = await user.post(`/materials/${firstCode}/download`, {});
    const tokenUrl = t.data?.data?.url;
    if (t.status === 200 && tokenUrl) ok('签发一次性下载令牌', tokenUrl.slice(0, 34) + '…');
    else bad('签发下载令牌', `status=${t.status} ${JSON.stringify(t.data).slice(0, 160)}`);
    if (tokenUrl) {
      const path = tokenUrl.startsWith('http') ? tokenUrl.replace(/^http:\/\/[^/]+/, '') : tokenUrl;
      const d = await user.get(path.replace(/^\/api/, ''));
      const ct = d.headers.get('content-type') || '';
      if (d.status === 200 && d.data.byteLength > 1000) ok('令牌下载成功', `${(d.data.byteLength / 1024).toFixed(0)} KB ${ct.split(';')[0]}`);
      else bad('令牌下载', `status=${d.status} bytes=${d.data.byteLength}`);
      const again = await user.get(path.replace(/^\/api/, ''));
      if ([400, 403, 404, 410].includes(again.status)) ok('令牌二次使用被拒', `status=${again.status}`);
      else bad('令牌一次性校验', `status=${again.status}`);
    }
  }

  section('7. 后台资料 / 设置 / 审计');
  {
    const r = await admin.get('/admin/materials?pageSize=5');
    if (r.status === 200) ok('GET /admin/materials', `total=${r.data.data.total}`);
    else bad('后台资料列表', `status=${r.status}`);
  }
  {
    const r = await admin.get('/admin/categories');
    if (r.status === 200) ok('GET /admin/categories', `${r.data.data.length} 个分类`);
    else bad('后台分类', `status=${r.status}`);
  }
  {
    const cur = await admin.get('/admin/settings');
    const nextNotice = cur.data?.data?.notice || '';
    const r = await admin.put('/admin/settings', { notice: nextNotice });
    if (r.status === 200) ok('PUT /admin/settings（回写原值）');
    else bad('更新站点设置', `status=${r.status}`);
  }
  {
    const r = await admin.get('/admin/audit-logs?pageSize=5');
    if (r.status === 200 && r.data?.data?.items?.length) ok('GET /admin/audit-logs', `total=${r.data.data.total}`);
    else bad('审计日志', `status=${r.status}`);
  }

  section('8. 刷新与登出');
  {
    const r = await user.post('/auth/refresh', {});
    if (r.status === 200) ok('POST /auth/refresh');
    else bad('刷新令牌', `status=${r.status}`);
  }
  {
    const r = await user.post('/auth/logout', {});
    if (r.status === 200) ok('POST /auth/logout');
    else bad('登出', `status=${r.status}`);
  }

  console.log(`\n结果：${passed} 项通过，${failed} 项失败`);
  if (failures.length) {
    console.log('\n失败明细：');
    for (const f of failures) console.log(`  - ${f}`);
    process.exitCode = 1;
  }
  console.log(registered ? '\n（本次新建了 smoke@okppt.local 测试账号）' : '');
}

main().catch((e) => {
  console.error('冒烟脚本异常：', e);
  process.exitCode = 1;
});
