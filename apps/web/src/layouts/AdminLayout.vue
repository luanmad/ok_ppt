<template>
  <div class="admin">
    <aside class="side">
      <RouterLink to="/" class="brand" aria-label="OK PPT 管理后台">
        <img class="side-logo" :src="logoSrc" alt="OK PPT · OPEN YOUR MIND" />
        <small class="side-caption">ADMIN CONSOLE</small>
      </RouterLink>

      <nav class="menu">
        <RouterLink v-for="m in menus" :key="m.path" :to="m.path" class="menu-item" :class="{ on: route.path === m.path }">
          <span class="mi" v-html="m.icon"></span>
          <span>{{ m.label }}</span>
          <span v-if="m.badge && pendingFeedback > 0" class="menu-badge">{{ pendingFeedback }}</span>
        </RouterLink>
      </nav>

      <div class="side-foot">
        <RouterLink to="/" class="back-link">← 返回前台</RouterLink>
        <span class="env">一期 · 本地部署</span>
      </div>
    </aside>

    <div class="content">
      <header class="topbar">
        <div class="page-title">
          <h1>{{ currentTitle }}</h1>
          <span>{{ currentSub }}</span>
        </div>
        <div class="top-actions">
          <span class="admin-chip">
            <span class="dot"></span>
            {{ auth.nickname }}
            <em>超级管理员</em>
          </span>
          <button class="logout" @click="onLogout">退出</button>
        </div>
      </header>

      <main class="page">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useSiteStore } from '@/stores/site';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const site = useSiteStore();
const auth = useAuthStore();

const logoSrc = computed(() => site.settings?.logoDarkUrl || '/brand/logo-dark.png');

const menus = [
  {
    path: '/admin/overview',
    label: '运营概览',
    sub: '关键指标与近期动态',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="4" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="13" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    path: '/admin/users',
    label: '用户管理',
    sub: '账号状态与 VIP 发放',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="9.5" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 19c1.2-3 3.4-4.5 6-4.5s4.8 1.5 6 4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16 6.5a3 3 0 0 1 0 5.8M17.5 19c-.3-1.6-.9-2.9-1.8-3.9" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  },
  {
    path: '/admin/materials',
    label: '资料管理',
    sub: '上下架、分类与上传',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h3l2 2.5h6A2.5 2.5 0 0 1 20 10v6.5A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    path: '/admin/feedback',
    label: '反馈处理',
    sub: '用户反馈、投诉与回复',
    badge: true,
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M4.5 5.5h15v10.5H9.5L5 19.5V16H4.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 9.5h8M8 12.5h5.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  },
  {
    path: '/admin/notifications',
    label: '消息群发',
    sub: '站内信发送与记录',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M4 11.5 20 4l-4 16-5-6-7-2.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 14l3-3" stroke="currentColor" stroke-width="1.5"/></svg>',
  },
  {
    path: '/admin/settings',
    label: '站点设置',
    sub: '文案、开关与联系信息',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3.5v2.4M12 18.1v2.4M20.5 12h-2.4M5.9 12H3.5M18 6l-1.7 1.7M7.7 16.3L6 18M18 18l-1.7-1.7M7.7 7.7L6 6" stroke="currentColor" stroke-width="1.5"/></svg>',
  },
  {
    path: '/admin/audit',
    label: '审计日志',
    sub: '后台操作留痕',
    icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 4h9l4 4v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V5.5A1.5 1.5 0 0 1 6 4z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8.5 11h7M8.5 14.5h7M8.5 8h3" stroke="currentColor" stroke-width="1.3"/></svg>',
  },
];

const current = computed(() => menus.find((m) => m.path === route.path) || { label: '后台管理', sub: '' });
const currentTitle = computed(() => current.value.label);
const currentSub = computed(() => current.value.sub);

const pendingFeedback = ref(0);
let feedbackTimer: any = null;

async function refreshFeedbackBadge() {
  try {
    const s = await api.adminFeedbackSummary();
    pendingFeedback.value = s.pending || 0;
  } catch {
    /* 忽略轮询失败 */
  }
}

async function onLogout() {
  await auth.logout();
  router.push('/login');
}

onMounted(async () => {
  await site.fetch();
  if (!auth.loaded) await auth.fetchMe();
  await refreshFeedbackBadge();
  feedbackTimer = setInterval(refreshFeedbackBadge, 60000);
  window.addEventListener('admin:feedback:changed', refreshFeedbackBadge);
});

onUnmounted(() => {
  if (feedbackTimer) clearInterval(feedbackTimer);
  window.removeEventListener('admin:feedback:changed', refreshFeedbackBadge);
});
</script>

<style scoped>
.admin {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 246px minmax(0, 1fr);
  background: #f5f7fb;
}
.side {
  background: var(--side-grad);
  color: #fff;
  padding: 24px 18px 18px;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
}
.brand {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 4px 8px 22px;
}
.side-logo {
  height: 32px;
  width: auto;
  display: block;
}
.side-caption {
  font-size: 9px;
  letter-spacing: 0.24em;
  color: rgba(200, 224, 255, 0.62);
  padding-left: 2px;
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 11px;
  height: 44px;
  padding: 0 12px;
  border-radius: 11px;
  font-size: 13.5px;
  color: rgba(223, 237, 255, 0.78);
  transition: background 0.18s ease, color 0.18s ease;
}
.menu-item:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}
.menu-item.on {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
}
.mi {
  display: inline-flex;
  color: rgba(180, 214, 255, 0.85);
}
.menu-item.on .mi {
  color: #fff;
}
.menu-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: #e8453c;
  color: #fff;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}
.side-foot {
  margin-top: auto;
  padding: 14px 10px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.back-link {
  font-size: 12px;
  color: rgba(223, 237, 255, 0.7);
}
.back-link:hover {
  color: #fff;
}
.env {
  font-size: 10.5px;
  color: rgba(200, 224, 255, 0.45);
  letter-spacing: 0.05em;
}
.content {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.topbar {
  height: 76px;
  padding: 0 30px;
  background: #fff;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 20;
}
.page-title h1 {
  margin: 0;
  font-size: 18px;
  letter-spacing: -0.02em;
}
.page-title span {
  font-size: 12px;
  color: var(--ink-3);
}
.top-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}
.admin-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 13px;
  border-radius: 999px;
  background: var(--brand-softer);
  font-size: 12.5px;
  color: var(--ink);
}
.admin-chip .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #2f9e6b;
}
.admin-chip em {
  font-style: normal;
  font-size: 10.5px;
  color: var(--brand);
  background: #fff;
  border-radius: 5px;
  padding: 1px 6px;
}
.logout {
  height: 34px;
  padding: 0 15px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  font-size: 12.5px;
  color: var(--ink-2);
  cursor: pointer;
}
.logout:hover {
  border-color: #c9dcf7;
  color: var(--brand);
}
.page {
  padding: 24px 30px 40px;
}
@media (max-width: 960px) {
  .admin {
    grid-template-columns: 1fr;
  }
  .side {
    position: static;
    height: auto;
    flex-direction: row;
    align-items: center;
    padding: 12px 16px;
  }
  .brand {
    padding: 0;
  }
  .brand-text {
    display: none;
  }
  .menu {
    flex-direction: row;
    margin: 0 0 0 auto;
    gap: 2px;
    overflow-x: auto;
  }
  .menu-item {
    height: 38px;
    padding: 0 10px;
  }
  .menu-item span:last-child {
    display: none;
  }
  .side-foot {
    display: none;
  }
}
</style>
