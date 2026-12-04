import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import SiteLayout from '@/layouts/SiteLayout.vue';
import AdminLayout from '@/layouts/AdminLayout.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: SiteLayout,
      children: [
        { path: '', name: 'home', component: () => import('@/views/HomeView.vue') },
        { path: 'material/:code', name: 'material', component: () => import('@/views/MaterialDetailView.vue') },
        { path: 'terms', name: 'terms', component: () => import('@/views/TermsView.vue') },
        { path: 'me', name: 'me', component: () => import('@/views/UserCenterView.vue'), meta: { requiresAuth: true } },
        { path: 'messages', name: 'messages', component: () => import('@/views/MessagesView.vue'), meta: { requiresAuth: true } },
        { path: 'feedback', name: 'feedback', component: () => import('@/views/FeedbackView.vue'), meta: { requiresAuth: true } },
        {
          path: 'change-password',
          name: 'change-password',
          component: () => import('@/views/ChangePasswordView.vue'),
          meta: { requiresAuth: true },
        },
      ],
    },
    { path: '/login', name: 'login', component: () => import('@/views/AuthView.vue') },
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAdmin: true },
      children: [
        { path: '', redirect: '/admin/overview' },
        { path: 'overview', name: 'admin-overview', component: () => import('@/views/admin/AdminOverviewView.vue') },
        { path: 'users', name: 'admin-users', component: () => import('@/views/admin/AdminUsersView.vue') },
        { path: 'materials', name: 'admin-materials', component: () => import('@/views/admin/AdminMaterialsView.vue') },
        { path: 'feedback', name: 'admin-feedback', component: () => import('@/views/admin/AdminFeedbackView.vue') },
        { path: 'notifications', name: 'admin-notifications', component: () => import('@/views/admin/AdminNotificationsView.vue') },
        { path: 'settings', name: 'admin-settings', component: () => import('@/views/admin/AdminSettingsView.vue') },
        { path: 'audit', name: 'admin-audit', component: () => import('@/views/admin/AdminAuditView.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to, _from, savedPosition) {
    if (to.hash) return { el: to.hash, top: 96, behavior: 'smooth' };
    if (savedPosition) return savedPosition;
    return { top: 0 };
  },
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.loaded) await auth.fetchMe();
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  // 初始密码 / 后台重置的临时密码：未改密前只能停留在改密页
  if (auth.isLoggedIn && auth.user?.mustChangePassword && to.name !== 'change-password') {
    return { name: 'change-password', query: { forced: '1', redirect: to.fullPath } };
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return auth.isLoggedIn ? { name: 'home' } : { name: 'login', query: { redirect: to.fullPath } };
  }
  return true;
});

export default router;
