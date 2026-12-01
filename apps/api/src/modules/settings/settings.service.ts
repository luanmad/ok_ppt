import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const DEFAULT_SETTINGS = {
  siteName: '职业规划资料站',
  siteSubtitle: '2025 职业生涯规划书 · 精选 PPT 资料库',
  logoUrl: '',
  logoLightUrl: '/brand/logo-light.png',
  logoDarkUrl: '/brand/logo-dark.png',
  logoHistory: [] as any[],
  theme: 'navy',
  heroTitle: '把你的职业规划，做成一份拿得出手的作品',
  heroDesc: '2,195 份专业职业规划 PPT 范本（含 103 套通用模板），覆盖计算机、临床医学、学前教育等 360+ 专业方向，在线逐页预览、按需下载。',
  notice: '',
  vipContact: 'VIP 开通由管理员人工审核发放，请联系站点管理员',
  icp: '',
  seoKeywords: '职业生涯规划,职业规划PPT,大学生职业规划大赛,职业规划书模板',
  features: {
    register: true,
    preview: true,
    download: true,
    bulkDownload: false,
    wechatLogin: false,
    qqLogin: false,
  },
  downloadQuota: {
    enabled: true,
    dailyLimit: 30,
    monthlyLimit: 100,
    riskMonths: 4,
    riskEnabled: true,
  },
} as const;

export type SiteSettings = typeof DEFAULT_SETTINGS;

/** 可选主题键，后台只允许写入这些值 */
export const THEMES = ['navy', 'apple', 'red', 'ink', 'gold', 'teal'];

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private merge(stored: Record<string, any>): any {
    const base: any = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    for (const [k, v] of Object.entries(stored || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
        base[k] = { ...base[k], ...v };
      } else {
        base[k] = v;
      }
    }
    return base;
  }

  async getAll(): Promise<any> {
    const rows = await this.prisma.siteSetting.findMany();
    const stored: Record<string, any> = {};
    for (const row of rows) {
      try {
        stored[row.key] = JSON.parse(row.value);
      } catch {
        stored[row.key] = row.value;
      }
    }
    return this.merge(stored);
  }

  async getPublic() {
    const all = await this.getAll();
    return {
      siteName: all.siteName,
      siteSubtitle: all.siteSubtitle,
      logoUrl: all.logoUrl,
      logoLightUrl: all.logoLightUrl,
      logoDarkUrl: all.logoDarkUrl,
      theme: all.theme,
      heroTitle: all.heroTitle,
      heroDesc: all.heroDesc,
      notice: all.notice,
      vipContact: all.vipContact,
      icp: all.icp,
      seoKeywords: all.seoKeywords,
      features: all.features,
      downloadQuota: all.downloadQuota,
    };
  }

  async update(patch: Record<string, any>, adminId: number) {
    const changes = patch || {};
    for (const [key, value] of Object.entries(changes)) {
      if (!(key in DEFAULT_SETTINGS)) continue;
      if (key === 'theme' && !THEMES.includes(String(value))) continue;
      const json = JSON.stringify(value);
      await this.prisma.siteSetting.upsert({
        where: { key },
        update: { value: json, updatedBy: adminId },
        create: { key, value: json, updatedBy: adminId },
      });
    }
    return this.getAll();
  }

  /** 上传新 Logo 后调用：把旧的一对 Logo 压入历史栈，再写入新地址 */
  async saveLogoVersion(payload: { variant: 'light' | 'dark'; url: string }, adminId: number) {
    const all = await this.getAll();
    const history = Array.isArray(all.logoHistory) ? all.logoHistory : [];
    history.unshift({
      light: all.logoLightUrl,
      dark: all.logoDarkUrl,
      at: new Date().toISOString(),
      by: adminId,
    });
    const patch: Record<string, any> = {
      logoHistory: history.slice(0, 8),
      logoLightUrl: payload.variant === 'light' ? payload.url : all.logoLightUrl,
      logoDarkUrl: payload.variant === 'dark' ? payload.url : all.logoDarkUrl,
    };
    return this.update(patch, adminId);
  }

  /** 恢复上一版本（从历史栈弹出最近一条），可连续点击逐步回退 */
  async restoreLogo(adminId: number) {
    const all = await this.getAll();
    const history = Array.isArray(all.logoHistory) ? all.logoHistory.slice() : [];
    if (!history.length) return { restored: false, settings: all };
    const prev = history.shift();
    const patch: Record<string, any> = {
      logoHistory: history,
      logoLightUrl: prev.light || '/brand/logo-light.png',
      logoDarkUrl: prev.dark || '/brand/logo-dark.png',
    };
    const settings = await this.update(patch, adminId);
    return { restored: true, restoredFrom: prev.at, settings };
  }
}
