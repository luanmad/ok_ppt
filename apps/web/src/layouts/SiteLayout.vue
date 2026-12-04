<template>
  <div class="site">
    <a
      v-if="site.settings?.notice"
      class="announce"
      :class="{ linkable: !!noticeHref }"
      :href="noticeHref"
      :target="noticeTarget"
      :rel="noticeTarget ? 'noopener noreferrer' : undefined"
    >
      <span class="announce-tag">公告</span>
      <span class="announce-text">{{ site.settings.notice }}</span>
      <span v-if="noticeHref" class="announce-arrow">查看详情 →</span>
    </a>

    <header class="hd">
      <div class="container hd-inner">
        <RouterLink to="/" class="brand" aria-label="OK PPT 职业规划资料站">
          <img class="brand-logo" :src="logoSrc" alt="OK PPT · OPEN YOUR MIND" />
        </RouterLink>

        <nav class="nav">
          <RouterLink
            to="/"
            class="nav-link"
            :class="{ on: route.path === '/' && !route.query.cat && !route.query.major }"
          >资源大厅</RouterLink>
          <RouterLink
            v-for="c in navCats"
            :key="c.id"
            :to="{ path: '/', query: { cat: c.id } }"
            class="nav-link"
            :class="{ on: String(route.query.cat) === String(c.id) }"
          >
            {{ c.name }}
          </RouterLink>
        </nav>

        <div class="actions">
          <RouterLink v-if="auth.isLoggedIn" to="/messages" class="icon-btn msg-btn" aria-label="站内消息" title="站内消息">
            <svg viewBox="0 0 24 24" width="19" height="19">
              <path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.4 5.6 2 6.2H4c.6-.6 2-2.2 2-6.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
              <path d="M9.6 18.4a2.6 2.6 0 0 0 4.8 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
            <span v-if="unreadCount > 0" class="msg-badge">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
          </RouterLink>

          <RouterLink v-if="auth.isLoggedIn" to="/me" class="me-link">
            <span class="avatar">{{ auth.nickname.slice(0, 1).toUpperCase() }}</span>
            <span class="me-name">{{ auth.nickname }}</span>
          </RouterLink>

          <el-dropdown v-if="auth.isLoggedIn" trigger="click" popper-class="hd-drop">
            <button class="icon-btn" aria-label="更多">
              <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="router.push('/me')">我的资料</el-dropdown-item>
                <el-dropdown-item @click="router.push('/messages')">消息中心</el-dropdown-item>
                <el-dropdown-item @click="router.push('/feedback')">意见反馈</el-dropdown-item>
                <el-dropdown-item @click="router.push('/change-password')">修改密码</el-dropdown-item>
                <el-dropdown-item v-if="auth.isAdmin" @click="router.push('/admin')">后台管理</el-dropdown-item>
                <el-dropdown-item divided @click="onLogout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-dropdown trigger="click" popper-class="theme-drop" @command="pickTheme">
            <button class="icon-btn theme-btn" aria-label="切换站点风格" title="切换站点风格">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6" />
                <circle cx="12" cy="7.6" r="1.4" fill="currentColor" />
                <circle cx="16.2" cy="11" r="1.4" fill="currentColor" />
                <circle cx="14.2" cy="15.8" r="1.4" fill="currentColor" />
                <circle cx="8.4" cy="14.6" r="1.4" fill="currentColor" />
              </svg>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="t in THEME_OPTIONS" :key="t.key" :command="t.key">
                  <span class="theme-swatch" :style="{ background: `linear-gradient(135deg, ${t.colors[0]}, ${t.colors[1]})` }"></span>
                  <span class="theme-name">{{ t.name }}</span>
                  <span v-if="currentTheme === t.key" class="theme-on">✓</span>
                </el-dropdown-item>
                <el-dropdown-item command="reset" divided>跟随站点默认</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <span v-if="auth.isVip" class="vip-chip">VIP</span>
          <RouterLink v-if="!auth.isLoggedIn" to="/login" class="pill soft login-btn">登录 / 注册</RouterLink>
        </div>
      </div>
    </header>

    <main class="main">
      <RouterView />
    </main>

    <footer class="ft">
      <div class="container ft-inner">
        <div class="ft-brand">
          <div class="ft-logo">
            <img class="ft-logo-img" :src="logoSrc" alt="OK PPT · OPEN YOUR MIND" />
          </div>
          <p class="ft-desc">
            {{ site.settings?.heroDesc || '收录 2,000+ 份专业职业生涯规划 PPT 范本，支持在线预览、按需下载，帮助学生与职场新人快速产出高质量方案。' }}
          </p>
        </div>
        <div class="ft-col">
          <h4>资源</h4>
          <RouterLink to="/" class="ft-link">全部资料</RouterLink>
          <RouterLink :to="{ path: '/', query: { cat: featuredCatId } }" class="ft-link">精选模板</RouterLink>
          <RouterLink to="/me" class="ft-link">我的收藏</RouterLink>
        </div>
        <div class="ft-col">
          <h4>说明</h4>
          <RouterLink to="/terms" class="ft-link">资料使用说明</RouterLink>
          <RouterLink to="/feedback" class="ft-link">意见反馈 / 版权投诉</RouterLink>
          <span class="ft-link">资料仅供学习参考</span>
          <span class="ft-link">禁止倒卖与二次分发</span>
          <span class="ft-link">VIP 权限由管理员发放</span>
        </div>
        <div class="ft-col">
          <h4>联系我们</h4>
          <span class="ft-link">{{ site.settings?.vipContact || '有问题请联系站点管理员' }}</span>
          <a
            v-if="site.settings?.vipQrUrl"
            class="ft-qr"
            :href="site.settings.vipQrUrl"
            target="_blank"
            rel="noopener"
          >
            <img :src="site.settings.vipQrUrl" alt="扫码联系管理员开通 VIP" loading="lazy" />
            <span>扫码联系管理员</span>
          </a>
        </div>
      </div>
      <div class="container ft-bottom">
        <span>© {{ year }} {{ site.settings?.siteName || '职业规划资料站' }}</span>
        <span>{{ site.settings?.icp || '本站仅用于学习交流' }}</span>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useSiteStore } from '@/stores/site';
import { useAuthStore } from '@/stores/auth';
import { THEME_OPTIONS, currentTheme, chooseTheme } from '@/theme';

const route = useRoute();
const router = useRouter();
const site = useSiteStore();
const auth = useAuthStore();
const year = new Date().getFullYear();

const navCats = computed(() => site.rootCategories.slice(0, 3));
const logoSrc = computed(() => site.settings?.logoLightUrl || '/brand/logo-light.png');
const noticeHref = computed<string | undefined>(() => site.settings?.noticeLink || undefined);
const noticeTarget = computed(() => (noticeHref.value && !noticeHref.value.startsWith('/') ? '_blank' : undefined));
const unreadCount = ref(0);
let pollTimer: any = null;

async function refreshUnread() {
  if (!auth.isLoggedIn) {
    unreadCount.value = 0;
    return;
  }
  try {
    unreadCount.value = (await api.notificationUnread()).count || 0;
  } catch {
    /* 未登录或网络异常时静默 */
  }
}

const featuredCatId = computed(() => {
  const hit = site.rootCategories.find((c) => c.name.includes('精选'));
  return hit ? hit.id : undefined;
});

function pickTheme(command: string) {
  chooseTheme(command === 'reset' ? null : (command as any), site.settings?.theme);
}

onMounted(async () => {
  await site.fetch();
  if (!auth.loaded) await auth.fetchMe();
  await refreshUnread();
  pollTimer = setInterval(refreshUnread, 60000);
  window.addEventListener('notifications:changed', refreshUnread);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
  window.removeEventListener('notifications:changed', refreshUnread);
});

watch(
  () => route.fullPath,
  () => refreshUnread(),
);

watch(
  () => auth.isLoggedIn,
  () => refreshUnread(),
);

async function onLogout() {
  await auth.logout();
  router.push('/');
}
</script>

<style scoped>
.site {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}
.announce {
  min-height: 38px;
  padding: 7px clamp(16px, 4vw, 40px);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: linear-gradient(90deg, #eaf3ff, #f5f9ff 45%, #eaf3ff);
  border-bottom: 1px solid #dbe8fb;
  color: var(--ink-2);
  text-decoration: none;
}
.announce.linkable:hover {
  color: var(--brand);
}
.announce-tag {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--brand);
  border: 1px solid #bcd6f7;
  background: #fff;
  border-radius: 999px;
  padding: 2px 8px;
}
.announce-text {
  font-size: 13px;
  line-height: 1.5;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.announce-arrow {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
}
.hd {
  position: sticky;
  top: 0;
  z-index: 40;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: saturate(180%) blur(14px);
  border-bottom: 1px solid rgba(230, 235, 242, 0.9);
}
.hd-inner {
  height: 74px;
  display: flex;
  align-items: center;
  gap: 34px;
}
.brand {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.brand-logo {
  height: 46px;
  width: auto;
  display: block;
}
.nav {
  display: flex;
  align-items: center;
  gap: 26px;
}
.nav-link {
  font-size: 14px;
  color: var(--ink-2);
  padding: 6px 0;
  position: relative;
  white-space: nowrap;
}
.nav-link:hover {
  color: var(--brand);
}
.nav-link.on {
  color: var(--brand);
  font-weight: 600;
}
.nav-link.on::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -6px;
  width: 20px;
  height: 2px;
  border-radius: 2px;
  transform: translateX(-50%);
  background: var(--brand);
}
.actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}
.me-link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px 5px 5px;
  border-radius: 999px;
  transition: background 0.18s ease;
}
.me-link:hover {
  background: var(--brand-softer);
}
.avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: linear-gradient(140deg, #dbe9fd, #b9d3f7);
  color: var(--brand-deep);
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
}
.me-name {
  font-size: 14px;
  color: var(--ink);
  max-width: 92px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-2);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.icon-btn:hover {
  border-color: #cddff8;
  color: var(--brand);
}
.msg-btn {
  position: relative;
  flex-shrink: 0;
}
.msg-badge {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #e8453c;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  box-shadow: 0 0 0 2px #fff;
}
.vip-chip {
  height: 24px;
  padding: 0 9px;
  border-radius: 7px;
  background: linear-gradient(135deg, #f7e6a9, #e2c069);
  color: #6b4f00;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
}
.login-btn {
  height: 42px;
  padding: 0 20px;
  font-size: 14px;
}
.main {
  flex: 1;
}
.ft {
  margin-top: 70px;
  background: #fff;
  border-top: 1px solid var(--line);
  padding-top: 48px;
}
.ft-inner {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr 1.2fr;
  gap: 40px;
  padding-bottom: 40px;
}
.ft-logo {
  display: flex;
  align-items: center;
}
.ft-logo-img {
  height: 38px;
  width: auto;
  display: block;
}
.ft-desc {
  margin: 14px 0 0;
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-3);
  max-width: 340px;
}
.ft-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ft-col h4 {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}
.ft-link {
  font-size: 13px;
  color: var(--ink-3);
  cursor: pointer;
}
.ft-link:hover {
  color: var(--brand);
}
.ft-qr {
  display: inline-flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
  margin-top: 4px;
}
.ft-qr img {
  width: 92px;
  height: 92px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #fff;
  object-fit: contain;
}
.ft-qr span {
  font-size: 11.5px;
  color: var(--ink-3);
}
.ft-bottom {
  border-top: 1px solid var(--line);
  padding: 18px 0 26px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-3);
}
.theme-btn {
  margin-right: 2px;
}
:global(.theme-drop .theme-swatch) {
  display: inline-block;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  margin-right: 8px;
  vertical-align: middle;
}
:global(.theme-drop .theme-name) {
  font-size: 13px;
}
:global(.theme-drop .theme-on) {
  margin-left: 14px;
  color: var(--brand);
  font-weight: 700;
}
@media (max-width: 900px) {
  .nav {
    display: none;
  }
  .brand-logo {
    height: 38px;
  }
  .me-name {
    display: none;
  }
  .ft-inner {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
