import { defineStore } from 'pinia';
import { api } from '@/api';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as any,
    loaded: false,
    loading: false,
  }),
  getters: {
    isLoggedIn: (s) => !!s.user,
    isAdmin: (s) => !!s.user?.roles?.includes('SUPER_ADMIN'),
    isVip: (s) => !!s.user?.isVip,
    permissions: (s) => (s.user?.permissions || []) as string[],
    nickname: (s) => s.user?.nickname || s.user?.email?.split('@')[0] || '会员',
  },
  actions: {
    async fetchMe() {
      this.loading = true;
      try {
        this.user = await api.me();
      } catch {
        this.user = null;
      } finally {
        this.loaded = true;
        this.loading = false;
      }
      return this.user;
    },
    async login(payload: any) {
      const r = await api.login(payload);
      this.user = r.user;
      this.loaded = true;
      return r;
    },
    async register(payload: any) {
      const r = await api.register(payload);
      this.user = r.user;
      this.loaded = true;
      return r;
    },
    async logout() {
      try {
        await api.logout();
      } finally {
        this.user = null;
      }
    },
    has(permission: string) {
      return this.permissions.includes(permission);
    },
  },
});
