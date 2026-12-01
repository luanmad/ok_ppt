import { defineStore } from 'pinia';
import { api, type SiteInfo } from '@/api';
import { applyTheme } from '@/theme';

export const useSiteStore = defineStore('site', {
  state: () => ({
    info: null as SiteInfo | null,
    loading: false,
    error: '',
  }),
  getters: {
    settings: (s) => s.info?.settings,
    categories: (s) => s.info?.categories || [],
    rootCategories: (s) => (s.info?.categories || []).filter((c) => c.parentId === null),
    stats: (s) => s.info?.stats || { materialCount: 0, categoryCount: 0, downloadCount: 0 },
  },
  actions: {
    async fetch(force = false) {
      if (this.info && !force) return this.info;
      this.loading = true;
      try {
        this.info = await api.site();
        applyTheme(this.info?.settings?.theme);
        this.error = '';
      } catch (e: any) {
        this.error = e?.message || '站点信息加载失败';
      } finally {
        this.loading = false;
      }
      return this.info;
    },
  },
});
