<template>
  <div class="auth">
    <div class="auth-wrap">
      <aside class="brand-panel">
        <RouterLink to="/" class="brand" aria-label="OK PPT 职业规划资料站">
          <img class="brand-logo" :src="logoDark" alt="OK PPT · OPEN YOUR MIND" />
        </RouterLink>

        <div class="brand-copy">
          <span class="eyebrow">CAREER PLANNING LIBRARY</span>
          <h1>把每一份职业规划<br />都做成作品</h1>
          <p>2,000+ 份真实专业方向 PPT 范本，覆盖 390 余个专业；在线预览每一页，确认后再下载。</p>

          <ul class="features">
            <li>
              <span class="fic">
                <svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
              </span>
              <div><strong>逐页预览</strong><span>逻辑、配色、图表一次看全</span></div>
            </li>
            <li>
              <span class="fic">
                <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" /></svg>
              </span>
              <div><strong>精挑细选</strong><span>按专业与赛道分类，快速定位</span></div>
            </li>
            <li>
              <span class="fic">
                <svg viewBox="0 0 24 24" width="16" height="16"><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
              </span>
              <div><strong>安全下载</strong><span>一次性令牌，链接 5 分钟有效</span></div>
            </li>
          </ul>
        </div>

        <div class="brand-foot">
          <span>© {{ year }} {{ site.settings?.siteName || '职业规划资料站' }}</span>
          <span>{{ site.settings?.icp || '仅供学习交流' }}</span>
        </div>
        <div class="brand-glow"></div>
      </aside>

      <main class="form-side">
        <div class="form-card">
          <div v-if="auth.isLoggedIn" class="logged-box">
            <strong>你已登录</strong>
            <p>当前账号：{{ auth.nickname }}。邀请奖励只对未注册的新用户生效，已登录账号不能再次使用邀请码注册。</p>
            <div v-if="inviteEnabled" class="logged-invite">
              <span>{{ inviteTitle }}</span>
              <p>你的邀请码 <b class="num">{{ inviteCode || '生成中…' }}</b></p>
              <button type="button" class="pill ghost sm" @click="copyInvite">复制我的邀请链接</button>
            </div>
            <div class="logged-actions">
              <RouterLink :to="auth.isAdmin ? '/admin' : '/me'" class="pill primary">{{ auth.isAdmin ? '进入管理后台' : '进入个人中心' }}</RouterLink>
              <button type="button" class="pill ghost" @click="onLogout">退出登录</button>
            </div>
          </div>

          <template v-else>
          <div class="tabs">
            <button :class="{ on: tab === 'login' }" @click="switchTab('login')">登录</button>
            <button :class="{ on: tab === 'register' }" @click="switchTab('register')">注册</button>
            <button :class="{ on: tab === 'reset' }" @click="switchTab('reset')">找回密码</button>
          </div>

          <div class="form-head">
            <h2>{{ tabTitle }}</h2>
            <p>{{ tabDesc }}</p>
          </div>

          <!-- 登录 -->
          <form v-if="tab === 'login'" class="form" @submit.prevent="doLogin">
            <label class="field">
              <span class="label">邮箱或手机号</span>
              <input v-model.trim="loginForm.account" type="text" placeholder="请输入注册邮箱或手机号" autocomplete="username" />
            </label>
            <label class="field">
              <span class="label">密码</span>
              <input v-model="loginForm.password" type="password" placeholder="请输入密码" autocomplete="current-password" />
            </label>
            <div class="field">
              <span class="label">图形验证码</span>
              <div class="captcha-row">
                <input v-model.trim="loginForm.captchaCode" maxlength="4" placeholder="输入右侧 4 位字符" />
                <button type="button" class="captcha" :title="'点击刷新'" @click="refreshCaptcha">
                  <img v-if="captcha.svgDataUrl" :src="captcha.svgDataUrl" alt="图形验证码" />
                  <span v-else class="captcha-loading">{{ captcha.error ? '点击重试' : '加载中…' }}</span>
                </button>
              </div>
            </div>
            <p v-if="captcha.code" class="dev-tip">开发环境验证码：<b>{{ captcha.code }}</b>（上线后关闭）</p>

            <button class="pill primary submit" type="submit" :disabled="busy">
              {{ busy ? '登录中…' : '登录' }}
            </button>

            <div class="oauth">
              <span class="oauth-divider">第三方登录（二期开放）</span>
              <div class="oauth-btns">
                <button type="button" class="oauth-btn" disabled>
                  <svg viewBox="0 0 24 24" width="17" height="17"><path d="M9 4.5c-3.6 0-6.5 2.4-6.5 5.4 0 1.7 1 3.2 2.5 4.2l-.7 2.3 2.4-1.3c.7.2 1.5.3 2.3.3 3.6 0 6.5-2.4 6.5-5.4S12.6 4.5 9 4.5z" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
                  微信
                </button>
                <button type="button" class="oauth-btn" disabled>
                  <svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 4a7 7 0 0 1 2.4 13.6c.4.7.9 1.8.5 2.2-.3.3-1.5 0-2.1-.5A7 7 0 0 1 12 4z" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
                  QQ
                </button>
              </div>
            </div>
          </form>

          <!-- 注册 -->
          <form v-else-if="tab === 'register'" class="form" @submit.prevent="doRegister">
            <div v-if="!registerOpen" class="closed-box">
              <strong>当前暂未开放注册</strong>
              <p>站点正在调整或推广活动尚未开始，请留意顶部公告，稍后再来。</p>
              <button type="button" class="pill ghost" @click="switchTab('login')">返回登录</button>
            </div>
            <template v-else>
            <div v-if="inviteEnabled && regForm.inviteCode" class="invite-tip">
              <span class="invite-tag">好友邀请</span>
              <span>你正在通过邀请链接注册：成功后好友得 {{ inviterBonus }} 积分，你额外得 {{ inviteeBonus }} 积分。</span>
            </div>
            <label class="field">
              <span class="label">昵称</span>
              <input
                v-model.trim="regForm.nickname"
                type="text"
                maxlength="20"
                placeholder="2-20 位，中文 / 字母 / 数字 / 下划线"
                autocomplete="nickname"
              />
            </label>
            <label class="field">
              <span class="label">邮箱</span>
              <input v-model.trim="regForm.email" type="email" placeholder="用于接收验证码与登录" autocomplete="email" />
            </label>
            <label class="field">
              <span class="label">手机号</span>
              <input v-model.trim="regForm.phone" type="tel" maxlength="11" placeholder="11 位手机号，用于账号找回" />
            </label>
            <label v-if="inviteEnabled" class="field">
              <span class="label">邀请码（选填）</span>
              <input v-model.trim="regForm.inviteCode" type="text" maxlength="20" placeholder="填写好友邀请码，注册后双方都得积分" />
            </label>
            <div class="field">
              <span class="label">邮箱验证码</span>
              <div class="code-row">
                <input v-model.trim="regForm.code" maxlength="6" placeholder="6 位数字验证码" />
                <button type="button" class="code-btn" :disabled="countdown > 0 || sending" @click="sendCode('register')">
                  {{ countdown > 0 ? `${countdown}s 后重发` : sending ? '发送中…' : '获取验证码' }}
                </button>
              </div>
            </div>
            <div class="field">
              <span class="label">图形验证码</span>
              <div class="captcha-row">
                <input v-model.trim="regForm.captchaCode" maxlength="4" placeholder="发送验证码前需填写" />
                <button type="button" class="captcha" @click="refreshCaptcha">
                  <img v-if="captcha.svgDataUrl" :src="captcha.svgDataUrl" alt="图形验证码" />
                  <span v-else class="captcha-loading">{{ captcha.error ? '点击重试' : '加载中…' }}</span>
                </button>
              </div>
            </div>
            <label class="field">
              <span class="label">设置密码</span>
              <input v-model="regForm.password" type="password" placeholder="8-64 位，含大小写字母/数字/符号至少三类" />
            </label>
            <div class="strength">
              <span v-for="i in 4" :key="i" class="seg" :class="strength >= i ? 'on' : ''"></span>
              <em>{{ strengthText }}</em>
            </div>

            <label class="agree">
              <input v-model="agreed" type="checkbox" />
              <span>
                我已阅读并同意
                <a href="/terms" target="_blank" rel="noopener" class="agree-link" @click.stop>《资料使用说明》</a>
                ，仅用于个人学习，不对外分发
              </span>
            </label>

            <button class="pill primary submit" type="submit" :disabled="busy">
              {{ busy ? '注册中…' : '创建账号' }}
            </button>
            <p class="after-tip">
              注册后为普通会员，赠送 {{ site.settings?.points?.registerBonus ?? 30 }} 积分，可按积分下载原件；每日签到还可继续攒积分。
            </p>
            <div v-if="promoActive" class="promo-tip">
              <span class="promo-dot"></span>
              <span>{{ promo?.title || '新用户注册福利' }}：前 {{ promo?.limit }} 名注册额外送 {{ promo?.bonus }} 积分，当前剩余 {{ promo?.remaining }} 名。</span>
            </div>
            </template>
          </form>

          <!-- 找回密码 -->
          <form v-else class="form" @submit.prevent="doReset">
            <label class="field">
              <span class="label">注册邮箱</span>
              <input v-model.trim="resetForm.email" type="email" placeholder="请输入注册邮箱或备用邮箱" />
              <span class="field-hint">支持填登录邮箱或已绑定的备用邮箱，验证码会发到可收信的那个邮箱。</span>
            </label>
            <div class="field">
              <span class="label">图形验证码</span>
              <div class="captcha-row">
                <input v-model.trim="resetForm.captchaCode" maxlength="4" placeholder="填写后获取邮箱验证码" />
                <button type="button" class="captcha" @click="refreshCaptcha">
                  <img v-if="captcha.svgDataUrl" :src="captcha.svgDataUrl" alt="图形验证码" />
                  <span v-else class="captcha-loading">{{ captcha.error ? '点击重试' : '加载中…' }}</span>
                </button>
              </div>
            </div>
            <div class="field">
              <span class="label">邮箱验证码</span>
              <div class="code-row">
                <input v-model.trim="resetForm.code" maxlength="6" placeholder="6 位数字验证码" />
                <button type="button" class="code-btn" :disabled="countdown > 0 || sending" @click="sendResetCode">
                  {{ countdown > 0 ? `${countdown}s 后重发` : sending ? '发送中…' : '获取验证码' }}
                </button>
              </div>
              <span v-if="resetHint" class="field-hint hint-ok">{{ resetHint }}</span>
            </div>
            <label class="field">
              <span class="label">新密码</span>
              <input v-model="resetForm.password" type="password" placeholder="8-64 位，含至少三类字符" />
            </label>
            <button class="pill primary submit" type="submit" :disabled="busy">
              {{ busy ? '提交中…' : '重置密码' }}
            </button>
          </form>
          </template>

        </div>

        <p class="back">
          <RouterLink to="/">← 返回资源大厅</RouterLink>
        </p>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';
import { useSiteStore } from '@/stores/site';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const site = useSiteStore();
const year = new Date().getFullYear();
const logoDark = computed(() => site.settings?.logoDarkUrl || '/brand/logo-dark.png');

type Tab = 'login' | 'register' | 'reset';
const tab = ref<Tab>('login');
const busy = ref(false);
const sending = ref(false);
const countdown = ref(0);
const resetHint = ref('');
const agreed = ref(false);

const captcha = reactive<{ id: string; svgDataUrl: string; code?: string; error?: string }>({
  id: '',
  svgDataUrl: '',
  code: undefined,
  error: undefined,
});

const loginForm = reactive({ account: '', password: '', captchaCode: '' });
const regForm = reactive({ nickname: '', email: '', phone: '', password: '', code: '', captchaCode: '', inviteCode: '' });
const resetForm = reactive({ email: '', password: '', code: '', captchaCode: '' });

const registerOpen = computed(() => site.settings?.features?.register !== false);
const promo = computed(() => site.settings?.registerPromo);
const promoActive = computed(
  () => !!promo.value?.active && registerOpen.value && !auth.isLoggedIn,
);
const inviteEnabled = computed(() => site.settings?.points?.inviteEnabled !== false);
const inviterBonus = computed(() => site.settings?.points?.inviterBonus ?? 30);
const inviteeBonus = computed(() => site.settings?.points?.inviteeBonus ?? 15);
const inviteTitle = computed(() => site.settings?.points?.inviteTitle || '邀请好友，双方得积分');
const inviteCode = computed(() => auth.user?.referralCode || '');

const tabTitle = computed(() => ({ login: '欢迎回来', register: '创建你的账号', reset: '重置登录密码' }[tab.value]));
const previewScope = computed(() =>
  site.settings?.previewLimit ? `前 ${site.settings.previewLimit} 页` : '全部分页',
);
const tabDesc = computed(() =>
  ({
    login: '登录后即可查看每份资料的分页预览',
    register: `免费注册即送积分，可预览${previewScope.value}并按积分下载`,
    reset: '通过注册邮箱或已绑定的备用邮箱验证身份，重设新密码',
  }[tab.value]),
);

const strength = computed(() => {
  const p = regForm.password;
  if (!p) return 0;
  let n = 0;
  if (p.length >= 8) n += 1;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n += 1;
  if (/\d/.test(p)) n += 1;
  if (/[^A-Za-z0-9]/.test(p)) n += 1;
  return Math.min(4, n);
});
const strengthText = computed(() => ['', '偏弱', '一般', '较强', '很强'][strength.value] || '');

function switchTab(t: Tab) {
  tab.value = t;
  refreshCaptcha();
}

async function refreshCaptcha() {
  captcha.error = undefined;
  try {
    const c = await api.captcha();
    captcha.id = c.id;
    captcha.svgDataUrl = c.svgDataUrl;
    captcha.code = c.code;
  } catch (e: any) {
    captcha.id = '';
    captcha.svgDataUrl = '';
    captcha.error = errorMessage(e, '验证码加载失败，点击重试');
  }
}

function startCountdown() {
  countdown.value = 60;
  const timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) clearInterval(timer);
  }, 1000);
}

function requireCaptcha(code: string) {
  if (!captcha.id || !code) {
    ElMessage.warning('请先填写图形验证码');
    return false;
  }
  return true;
}

async function sendCode(scene: 'register' | 'reset') {
  if (scene === 'register' && !registerOpen.value) return ElMessage.warning('当前暂未开放注册');
  const email = scene === 'register' ? regForm.email : resetForm.email;
  const code = scene === 'register' ? regForm.captchaCode : resetForm.captchaCode;
  if (!email) return ElMessage.warning('请先填写邮箱');
  if (!requireCaptcha(code)) return;
  sending.value = true;
  try {
    const r = await api.sendCode({ email, scene, captchaCode: code, captchaId: captcha.id });
    if (scene === 'reset') resetHint.value = '';
    if (r.viaRecovery) {
      const hint = `验证码已发送至备用邮箱 ${r.sentTo}，请打开该邮箱查看（注意垃圾邮件）`;
      ElMessage.success(r.devCode ? `${hint}｜开发环境验证码：${r.devCode}` : hint);
      if (scene === 'reset') resetHint.value = hint;
    } else if (r.devCode) {
      ElMessage.success(`验证码已生成（开发环境）：${r.devCode}`);
    } else {
      ElMessage.success('验证码已发送，请查收邮箱');
      if (scene === 'reset') resetHint.value = '验证码已发送，请查收注册邮箱。';
    }
    startCountdown();
  } catch (e: any) {
    if (scene === 'reset') resetHint.value = '';
    ElMessage.error(errorMessage(e, '验证码发送失败'));
  } finally {
    sending.value = false;
    refreshCaptcha();
  }
}

function sendResetCode() {
  sendCode('reset');
}

async function doLogin() {
  if (!loginForm.account || !loginForm.password) return ElMessage.warning('请填写账号与密码');
  if (!requireCaptcha(loginForm.captchaCode)) return;
  busy.value = true;
  try {
    const r = await auth.login({
      account: loginForm.account,
      password: loginForm.password,
      captchaId: captcha.id,
      captchaCode: loginForm.captchaCode,
    });
    const redirect = route.query.redirect as string | undefined;
    if (r.user?.mustChangePassword) {
      ElMessage.warning('当前为初始/临时密码，请先修改密码');
      router.replace({ name: 'change-password', query: { forced: '1', redirect } });
      return;
    }
    ElMessage.success('登录成功');
    if (redirect) router.push(redirect);
    else router.push(auth.isAdmin ? '/admin' : '/');
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '登录失败'));
    loginForm.captchaCode = '';
    refreshCaptcha();
  } finally {
    busy.value = false;
  }
}

async function doRegister() {
  if (!registerOpen.value) return ElMessage.warning('当前暂未开放注册');
  if (!regForm.nickname) return ElMessage.warning('请填写昵称');
  if (!/^[\u4e00-\u9fa5A-Za-z0-9_-]{2,20}$/.test(regForm.nickname)) {
    return ElMessage.warning('昵称需为 2-20 位中文、字母、数字、下划线或短横线');
  }
  if (!regForm.email || !regForm.phone || !regForm.password || !regForm.code) return ElMessage.warning('请完整填写注册信息');
  if (!/^1[3-9]\d{9}$/.test(regForm.phone)) return ElMessage.warning('手机号格式不正确');
  if (!requireCaptcha(regForm.captchaCode)) return;
  if (!agreed.value) return ElMessage.warning('请先同意资料使用说明');
  busy.value = true;
  try {
    await auth.register({
      nickname: regForm.nickname,
      email: regForm.email,
      phone: regForm.phone,
      password: regForm.password,
      code: regForm.code,
      inviteCode: regForm.inviteCode || undefined,
      captchaId: captcha.id,
      captchaCode: regForm.captchaCode,
    });
    ElMessage.success('注册成功，已自动登录');
    const redirect = route.query.redirect as string | undefined;
    router.push(redirect || '/');
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '注册失败'));
    refreshCaptcha();
  } finally {
    busy.value = false;
  }
}

async function doReset() {
  if (!resetForm.email || !resetForm.code || !resetForm.password) return ElMessage.warning('请完整填写重置信息');
  busy.value = true;
  try {
    await api.resetPassword({ email: resetForm.email, code: resetForm.code, password: resetForm.password });
    ElMessage.success('密码已重置，请使用新密码登录');
    tab.value = 'login';
    loginForm.account = resetForm.email;
    refreshCaptcha();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '重置失败'));
  } finally {
    busy.value = false;
  }
}

async function copyInvite() {
  if (!inviteCode.value) return ElMessage.warning('邀请码生成中，请稍后再试');
  const link = `${window.location.origin}/login?invite=${encodeURIComponent(inviteCode.value)}`;
  try {
    await navigator.clipboard.writeText(link);
    ElMessage.success('邀请链接已复制');
  } catch {
    ElMessage.info(link);
  }
}

async function onLogout() {
  await auth.logout();
  ElMessage.success('已退出登录');
  switchTab('login');
  refreshCaptcha();
}

onMounted(async () => {
  if (route.query.tab === 'register') tab.value = 'register';
  const invite = route.query.invite;
  if (typeof invite === 'string' && invite.trim()) {
    regForm.inviteCode = invite.trim().toUpperCase();
    tab.value = 'register';
  }
  // 验证码不依赖站点配置，先加载；站点配置失败也不能把它卡在“加载中”
  refreshCaptcha();
  await site.fetch().catch(() => undefined);
  if (!inviteEnabled.value) regForm.inviteCode = '';
});
</script>

<style scoped>
.auth {
  min-height: 100vh;
  padding: 32px;
  background: radial-gradient(1200px 600px at 12% 10%, #eaf2fd, #f6f8fb 60%, #f8f9fb);
  display: flex;
  align-items: center;
  justify-content: center;
}
.auth-wrap {
  width: min(1180px, 100%);
  min-height: 700px;
  display: grid;
  grid-template-columns: 0.92fr 1.08fr;
  gap: 0;
  border-radius: 32px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 50px 100px -60px rgba(1, 22, 69, 0.55);
}
.brand-panel {
  position: relative;
  padding: 40px 44px 32px;
  color: #fff;
  background: var(--panel-grad);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.brand-panel::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px);
  background-size: 24px 24px;
  opacity: 0.7;
}
.brand-glow {
  position: absolute;
  width: 420px;
  height: 420px;
  right: -120px;
  bottom: -160px;
  background: radial-gradient(circle, rgba(130, 190, 255, 0.45), transparent 65%);
  pointer-events: none;
}
.brand {
  display: flex;
  align-items: center;
  position: relative;
  z-index: 2;
}
.brand-logo {
  height: 38px;
  width: auto;
  display: block;
}
.brand-copy {
  position: relative;
  z-index: 2;
  margin-top: auto;
  padding-top: 56px;
}
.eyebrow {
  font-size: 10px;
  letter-spacing: 0.22em;
  color: rgba(220, 236, 255, 0.6);
}
.brand-copy h1 {
  margin: 16px 0 0;
  font-size: clamp(28px, 2.6vw, 38px);
  line-height: 1.28;
  letter-spacing: -0.03em;
}
.brand-copy p {
  margin: 16px 0 0;
  font-size: 13.5px;
  line-height: 1.85;
  color: rgba(228, 240, 255, 0.76);
  max-width: 360px;
}
.features {
  list-style: none;
  margin: 34px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.features li {
  display: flex;
  align-items: center;
  gap: 12px;
}
.fic {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.18);
  display: grid;
  place-items: center;
  color: #a8d2ff;
  flex-shrink: 0;
}
.features li div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.features strong {
  font-size: 13.5px;
  font-weight: 600;
}
.features span {
  font-size: 11.5px;
  color: rgba(220, 236, 255, 0.62);
}
.brand-foot {
  position: relative;
  z-index: 2;
  margin-top: 44px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(220, 236, 255, 0.55);
}
.form-side {
  padding: 34px 46px 26px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: #fff;
}
.form-card {
  width: 100%;
  max-width: 400px;
  margin: 0 auto;
}
.tabs {
  display: flex;
  gap: 26px;
  border-bottom: 1px solid var(--line);
}
.tabs button {
  position: relative;
  border: 0;
  background: transparent;
  padding: 0 2px 13px;
  font-size: 14px;
  color: var(--ink-3);
  cursor: pointer;
}
.tabs button.on {
  color: var(--ink);
  font-weight: 600;
}
.tabs button.on::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--brand);
  border-radius: 2px;
}
.form-head {
  margin: 26px 0 22px;
}
.form-head h2 {
  margin: 0;
  font-size: 24px;
  letter-spacing: -0.03em;
}
.form-head p {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--ink-3);
}
.form {
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.label {
  font-size: 12px;
  color: var(--ink-2);
  font-weight: 500;
}
.field-hint {
  font-size: 11px;
  line-height: 1.6;
  color: var(--ink-3);
}
.field-hint.hint-ok {
  color: #1a7f45;
}
.field input {
  height: 48px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #fbfcfe;
  padding: 0 15px;
  font-size: 14px;
  color: var(--ink);
  outline: none;
  transition: border 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
}
.field input:focus {
  border-color: #9dc2f0;
  background: #fff;
  box-shadow: 0 0 0 3px rgba(1, 77, 178, 0.08);
}
.field input::placeholder {
  color: #a5b1c2;
  font-size: 13px;
}
.captcha-row,
.code-row {
  display: flex;
  gap: 10px;
}
.captcha-row input,
.code-row input {
  flex: 1;
  min-width: 0;
}
.captcha {
  width: 128px;
  height: 48px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #eef4fd;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  display: grid;
  place-items: center;
}
.captcha img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.captcha-loading {
  font-size: 11px;
  color: var(--ink-3);
}
.code-btn {
  height: 48px;
  padding: 0 16px;
  border-radius: 12px;
  border: 1px solid #c9dcf7;
  background: var(--brand-softer);
  color: var(--brand);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.code-btn:disabled {
  color: var(--ink-3);
  border-color: var(--line);
  background: #f5f7fa;
  cursor: not-allowed;
}
.dev-tip {
  margin: -4px 0 0;
  font-size: 11px;
  color: #997a10;
  background: #fdf9ea;
  border: 1px dashed #ecdcae;
  border-radius: 10px;
  padding: 8px 12px;
}
.submit {
  width: 100%;
  height: 52px;
  justify-content: center;
  margin-top: 4px;
  font-size: 15px;
}
.strength {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: -6px;
}
.seg {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: #e9edf4;
}
.seg.on {
  background: linear-gradient(90deg, var(--brand-mid), var(--brand));
}
.strength em {
  font-style: normal;
  font-size: 11px;
  color: var(--ink-3);
  min-width: 28px;
  text-align: right;
}
.agree {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-3);
  line-height: 1.6;
}
.agree input {
  margin-top: 2px;
  accent-color: var(--brand);
}
.agree-link {
  color: var(--brand);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.agree-link:hover {
  color: var(--brand-deep);
}
.after-tip {
  margin: 0;
  text-align: center;
  font-size: 11px;
  color: var(--ink-3);
}
.promo-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fff8e6;
  border: 1px solid #f3dfa8;
  color: #7a5a00;
  font-size: 11.5px;
  line-height: 1.6;
}
.promo-dot {
  width: 6px;
  height: 6px;
  margin-top: 6px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #d8a300;
}
.closed-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 22px 20px;
  border-radius: 14px;
  border: 1px dashed #c9dcf7;
  background: #f5f9ff;
}
.closed-box strong {
  font-size: 15px;
  color: var(--ink);
}
.closed-box p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--ink-3);
}
.logged-box {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 22px 20px;
  border-radius: 14px;
  background: #f5f9ff;
  border: 1px solid #deebfb;
}
.logged-box > strong {
  font-size: 16px;
  color: var(--ink);
}
.logged-box > p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--ink-3);
}
.logged-invite {
  padding: 12px 14px;
  border-radius: 10px;
  background: #fff8e6;
  border: 1px solid #f3dfa8;
}
.logged-invite > span {
  font-size: 12.5px;
  font-weight: 700;
  color: #7a5a00;
}
.logged-invite p {
  margin: 6px 0 10px;
  font-size: 12px;
  color: #7a5a00;
}
.logged-invite b {
  color: #9a6b00;
  letter-spacing: 0.06em;
}
.logged-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.invite-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #eef8f1;
  border: 1px solid #c6e6d0;
  color: #2c6b40;
  font-size: 11.5px;
  line-height: 1.7;
}
.invite-tag {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid #b9dcc5;
  font-size: 10.5px;
  font-weight: 700;
}
.oauth {
  margin-top: 10px;
}
.oauth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11px;
  color: var(--ink-3);
}
.oauth-divider::before,
.oauth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--line);
}
.oauth-btns {
  margin-top: 12px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.oauth-btn {
  height: 42px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-3);
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: not-allowed;
  opacity: 0.7;
}
.back {
  margin: 22px auto 0;
  text-align: center;
}
.back a {
  font-size: 12px;
  color: var(--ink-3);
}
.back a:hover {
  color: var(--brand);
}
@media (max-width: 900px) {
  .auth {
    padding: 16px;
  }
  .auth-wrap {
    grid-template-columns: 1fr;
    min-height: auto;
  }
  .brand-panel {
    display: none;
  }
  .form-side {
    padding: 30px 22px;
  }
}
</style>
