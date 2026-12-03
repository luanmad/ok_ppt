import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { toPointAmount } from '../../common/points';
import { decryptSecret, encryptSecret } from '../../common/secret-crypto';
import { envBool, envNumber, envString } from '../../config/config';
import { PrismaService } from '../../prisma/prisma.service';

const MAIL_CODE_KEY = 'mailAuthCodeEnc';

export const DEFAULT_SETTINGS = {
  siteName: '职业规划资料站',
  siteSubtitle: '2025 职业生涯规划书 · 精选 PPT 资料库',
  logoUrl: '',
  logoLightUrl: '/brand/logo-light.png',
  logoDarkUrl: '/brand/logo-dark.png',
  logoHistory: [] as any[],
  theme: 'navy',
  heroBadge: '2025 职业生涯规划 · 资料库',
  /** 全站统一预览页数：0 表示全部展示；正整数表示所有人最多看前 N 页 */
  previewLimit: 0,
  /** 是否在前台展示资料上架时间 */
  showUploadTime: true,
  heroTitle: '把你的职业规划，做成一份拿得出手的作品',
  heroDesc: '2,195 份专业职业规划 PPT 范本（含 103 套通用模板），覆盖计算机、临床医学、学前教育等 360+ 专业方向，在线逐页预览、按需下载。',
  notice: '',
  /** 顶部公告点击后的跳转地址；支持站内路径与 http(s) 链接 */
  noticeLink: '',
  vipContact: 'VIP 开通由管理员人工审核发放，请联系站点管理员',
  /** VIP 联系方式二维码图片地址（后台上传） */
  vipQrUrl: '',
  /** 推广期注册奖励：前 limit 名新注册用户额外获得 bonus 积分 */
  registerPromo: {
    enabled: false,
    limit: 100,
    bonus: 50,
    title: '新用户注册福利',
    desc: '推广期间，前 100 名注册的普通会员额外赠送 50 积分',
    /** 开启活动的时间；关闭后再次开启会重新计时 */
    startedAt: '',
  },
  /** 首页广告栏：开关 + 文案 + 图片 + 跳转 */
  ad: {
    enabled: false,
    label: '推广',
    title: '',
    subtitle: '',
    imageUrl: '',
    linkUrl: '',
    buttonText: '了解详情',
  },
  icp: '',
  seoKeywords: '职业生涯规划,职业规划PPT,大学生职业规划大赛,职业规划书模板',
  features: {
    register: true,
    preview: true,
    download: true,
    bulkDownload: false,
    /** 普通会员是否可手动触发预览生成；关闭后仅超管可触发，避免并发转换拖垮服务器 */
    manualPreview: true,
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
  points: {
    enabled: true,
    registerBonus: 30,
    inviteEnabled: true,
    inviterBonus: 30,
    inviteeBonus: 15,
    inviteTitle: '邀请好友，双方得积分',
    inviteDesc: '好友通过你的邀请链接注册成功后，双方都能获得积分奖励',
    checkInEnabled: true,
    checkInBonus: 20,
    mbPerPoint: 1,
    minCost: 0.1,
  },
  mail: {
    enabled: true,
    host: 'smtp.163.com',
    port: 465,
    secure: true,
    fromEmail: '',
    fromName: '职业规划资料站',
    authCodeConfigured: false,
    authCodeSource: 'none',
  },
} as const;

export type SiteSettings = typeof DEFAULT_SETTINGS;

/** 可选主题键，后台只允许写入这些值 */
export const THEMES = ['navy', 'apple', 'red', 'ink', 'gold', 'teal'];

function cleanText(v: any, max: number) {
  return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** 只接受站内路径或 http(s) 链接，挡掉 javascript: / data: 等协议 */
function cleanLink(v: any, max = 500) {
  const s = String(v ?? '').trim().slice(0, max);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  return '';
}

/** 图片地址仅接受站内品牌资源或 http(s) 链接 */
function cleanImageUrl(v: any, max = 500) {
  const s = String(v ?? '').trim().slice(0, max);
  if (!s) return '';
  if (s.startsWith('/api/site/brand/')) return s;
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  return '';
}

function toInt(v: any, fallback: number, min: number, max: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

@Injectable()
export class SettingsService {
  private readonly logger = new Logger('Settings');

  constructor(private readonly prisma: PrismaService) {}

  private merge(stored: Record<string, any>): any {
    const base: any = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    for (const [k, v] of Object.entries(stored || {})) {
      // 只接受已声明的配置键，避免敏感密文等内部键通过 API 泄漏
      if (!(k in DEFAULT_SETTINGS)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
        base[k] = { ...base[k], ...v };
      } else {
        base[k] = v;
      }
    }
    return base;
  }

  private async stored(): Promise<Record<string, any>> {
    const rows = await this.prisma.siteSetting.findMany();
    const out: Record<string, any> = {};
    for (const row of rows) {
      try {
        out[row.key] = JSON.parse(row.value);
      } catch {
        out[row.key] = row.value;
      }
    }
    return out;
  }

  async getAll(): Promise<any> {
    const stored = await this.stored();
    const all = this.merge(stored);
    all.previewLimit = toInt(all.previewLimit, 0, 0, 500);
    all.noticeLink = cleanLink(all.noticeLink);
    all.vipQrUrl = cleanImageUrl(all.vipQrUrl);
    const promo = all.registerPromo || {};
    const started = String(promo.startedAt || '');
    all.registerPromo = {
      enabled: promo.enabled === true,
      limit: toInt(promo.limit, 100, 1, 100000),
      bonus: toInt(promo.bonus, 50, 0, 100000),
      title: cleanText(promo.title, 40) || DEFAULT_SETTINGS.registerPromo.title,
      desc: cleanText(promo.desc, 120) || DEFAULT_SETTINGS.registerPromo.desc,
      startedAt: started && !Number.isNaN(new Date(started).getTime()) ? started : '',
    };
    const ad = all.ad || {};
    all.ad = {
      enabled: ad.enabled === true,
      label: cleanText(ad.label, 8) || '推广',
      title: cleanText(ad.title, 40),
      subtitle: cleanText(ad.subtitle, 120),
      imageUrl: cleanImageUrl(ad.imageUrl),
      linkUrl: cleanLink(ad.linkUrl),
      buttonText: cleanText(ad.buttonText, 12) || '了解详情',
    };
    all.points = this.sanitizePoints(all.points);

    // 发件邮箱/授权码：DB 密文优先，其次环境变量；对外只暴露是否已配置，不返回密文
    const enc = stored[MAIL_CODE_KEY];
    let dbCode = '';
    if (typeof enc === 'string' && enc) {
      try {
        dbCode = decryptSecret(enc);
      } catch (e: any) {
        this.logger.error(`邮件授权码解密失败：${e?.message}`);
      }
    }
    const envEmail = envString('SMTP_USER', '');
    const envCode = envString('SMTP_AUTH_CODE', '');
    all.mail.fromEmail = all.mail.fromEmail || envEmail || 'luanmad_okppt@163.com';
    all.mail.host = all.mail.host || envString('SMTP_HOST', 'smtp.163.com');
    all.mail.port = Number(all.mail.port) || envNumber('SMTP_PORT', 465);
    all.mail.secure = all.mail.secure !== false;
    all.mail.fromName = all.mail.fromName || envString('MAIL_FROM_NAME', '职业规划资料站');
    all.mail.authCodeConfigured = !!dbCode || !!envCode;
    all.mail.authCodeSource = dbCode ? 'database' : envCode ? 'env' : 'none';
    delete (all.mail as any).authCode;
    return all;
  }

  /** 仅供服务端发送邮件使用，包含解密后的授权码 */
  async getMailConfig(): Promise<{
    enabled: boolean;
    host: string;
    port: number;
    secure: boolean;
    fromEmail: string;
    fromName: string;
    authCode: string;
    source: 'database' | 'env' | 'none';
  }> {
    const all = await this.getAll();
    const stored = await this.stored();
    const enc = stored[MAIL_CODE_KEY];
    let dbCode = '';
    if (typeof enc === 'string' && enc) {
      try {
        dbCode = decryptSecret(enc);
      } catch (e: any) {
        this.logger.error(`邮件授权码解密失败：${e?.message}`);
      }
    }
    const envCode = envString('SMTP_AUTH_CODE', '');
    return {
      enabled: all.mail.enabled !== false,
      host: String(all.mail.host || 'smtp.163.com'),
      port: toInt(all.mail.port, 465, 1, 65535),
      secure: all.mail.secure !== false,
      fromEmail: String(all.mail.fromEmail || envString('SMTP_USER', 'luanmad_okppt@163.com')),
      fromName: String(all.mail.fromName || '职业规划资料站'),
      authCode: dbCode || envCode,
      source: dbCode ? 'database' : envCode ? 'env' : 'none',
    };
  }

  async getPublic() {
    const all = await this.getAll();
    const promo = all.registerPromo;
    let claimed = 0;
    let remaining = promo.limit;
    let active = false;
    if (promo.enabled && promo.startedAt) {
      claimed = await this.prisma.user.count({ where: { createdAt: { gte: new Date(promo.startedAt) } } });
      remaining = Math.max(0, promo.limit - claimed);
      active = remaining > 0;
    }
    return {
      siteName: all.siteName,
      siteSubtitle: all.siteSubtitle,
      logoUrl: all.logoUrl,
      logoLightUrl: all.logoLightUrl,
      logoDarkUrl: all.logoDarkUrl,
      theme: all.theme,
      heroBadge: all.heroBadge,
      previewLimit: all.previewLimit,
      showUploadTime: all.showUploadTime !== false,
      heroTitle: all.heroTitle,
      heroDesc: all.heroDesc,
      notice: all.notice,
      noticeLink: all.noticeLink,
      vipContact: all.vipContact,
      vipQrUrl: all.vipQrUrl,
      icp: all.icp,
      seoKeywords: all.seoKeywords,
      features: all.features,
      registerPromo: {
        enabled: promo.enabled,
        active,
        limit: promo.limit,
        bonus: promo.bonus,
        title: promo.title,
        desc: promo.desc,
        claimed,
        remaining,
      },
      ad: all.ad,
      downloadQuota: all.downloadQuota,
      points: {
        enabled: all.points.enabled !== false,
        registerBonus: all.points.registerBonus,
        inviteEnabled: all.points.inviteEnabled !== false,
        inviterBonus: all.points.inviterBonus,
        inviteeBonus: all.points.inviteeBonus,
        inviteTitle: all.points.inviteTitle,
        inviteDesc: all.points.inviteDesc,
        checkInEnabled: all.points.checkInEnabled !== false,
        checkInBonus: all.points.checkInBonus,
        mbPerPoint: all.points.mbPerPoint,
        minCost: all.points.minCost,
      },
    };
  }

  private sanitizePoints(value: any) {
    const v = value || {};
    return {
      enabled: v.enabled !== false,
      registerBonus: toInt(v.registerBonus, 30, 0, 100000),
      inviteEnabled: v.inviteEnabled !== false,
      inviterBonus: toInt(v.inviterBonus, 30, 0, 100000),
      inviteeBonus: toInt(v.inviteeBonus, 15, 0, 100000),
      inviteTitle: cleanText(v.inviteTitle, 40) || DEFAULT_SETTINGS.points.inviteTitle,
      inviteDesc: cleanText(v.inviteDesc, 120) || DEFAULT_SETTINGS.points.inviteDesc,
      checkInEnabled: v.checkInEnabled !== false,
      checkInBonus: toInt(v.checkInBonus, 20, 0, 100000),
      mbPerPoint: toPointAmount(v.mbPerPoint, 1, 0.1, 1000),
      minCost: toPointAmount(v.minCost, 0.1, 0.1, 10000),
    };
  }

  private sanitizeMail(value: any) {
    const v = value || {};
    const email = String(v.fromEmail || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('发件邮箱格式不正确');
    return {
      enabled: v.enabled !== false,
      host: String(v.host || 'smtp.163.com').trim().slice(0, 120),
      port: toInt(v.port, 465, 1, 65535),
      secure: v.secure !== false,
      fromEmail: email,
      fromName: String(v.fromName || '职业规划资料站').trim().slice(0, 60),
    };
  }

  private sanitizeRegisterPromo(value: any, current: any) {
    const v = value || {};
    const cur = current || {};
    const enabled = v.enabled === true;
    const wasEnabled = cur.enabled === true;
    const curStart = String(cur.startedAt || '');
    const curStartValid = curStart && !Number.isNaN(new Date(curStart).getTime());
    const startedAt = enabled
      ? wasEnabled && curStartValid
        ? curStart
        : new Date().toISOString()
      : curStartValid
        ? curStart
        : '';
    return {
      enabled,
      limit: toInt(v.limit, 100, 1, 100000),
      bonus: toInt(v.bonus, 50, 0, 100000),
      title: cleanText(v.title, 40) || DEFAULT_SETTINGS.registerPromo.title,
      desc: cleanText(v.desc, 120) || DEFAULT_SETTINGS.registerPromo.desc,
      startedAt,
    };
  }

  private sanitizeAd(value: any) {
    const v = value || {};
    return {
      enabled: v.enabled === true,
      label: cleanText(v.label, 8) || '推广',
      title: cleanText(v.title, 40),
      subtitle: cleanText(v.subtitle, 120),
      imageUrl: cleanImageUrl(v.imageUrl),
      linkUrl: cleanLink(v.linkUrl),
      buttonText: cleanText(v.buttonText, 12) || '了解详情',
    };
  }

  async update(patch: Record<string, any>, adminId: number) {
    const changes = patch || {};
    for (const [key, value] of Object.entries(changes)) {
      if (!(key in DEFAULT_SETTINGS)) continue;

      if (key === 'theme' && !THEMES.includes(String(value))) continue;

      if (key === 'previewLimit') {
        await this.save('previewLimit', toInt(value, 0, 0, 500), adminId);
        continue;
      }

      if (key === 'showUploadTime') {
        await this.save('showUploadTime', value !== false && value !== 'false', adminId);
        continue;
      }

      if (key === 'noticeLink') {
        await this.save('noticeLink', cleanLink(value), adminId);
        continue;
      }

      if (key === 'vipQrUrl') {
        await this.save('vipQrUrl', cleanImageUrl(value), adminId);
        continue;
      }

      if (key === 'registerPromo') {
        const all = await this.getAll();
        await this.save('registerPromo', this.sanitizeRegisterPromo(value, all.registerPromo), adminId);
        continue;
      }

      if (key === 'ad') {
        await this.save('ad', this.sanitizeAd(value), adminId);
        continue;
      }

      if (key === 'points') {
        await this.save('points', this.sanitizePoints(value), adminId);
        continue;
      }

      if (key === 'mail') {
        const mail = this.sanitizeMail(value);
        const rawAuthCode = typeof (value as any)?.authCode === 'string' ? (value as any).authCode.trim() : '';
        // 授权码只保存 AES-256-GCM 密文，绝不写入 mail 明文对象
        if (rawAuthCode) {
          await this.save(MAIL_CODE_KEY, encryptSecret(rawAuthCode), adminId);
        } else if ((value as any)?.clearAuthCode === true) {
          await this.prisma.siteSetting.deleteMany({ where: { key: MAIL_CODE_KEY } });
        }
        await this.save('mail', mail, adminId);
        continue;
      }

      await this.save(key, value, adminId);
    }
    return this.getAll();
  }

  private async save(key: string, value: any, adminId: number) {
    const json = JSON.stringify(value);
    await this.prisma.siteSetting.upsert({
      where: { key },
      update: { value: json, updatedBy: adminId },
      create: { key, value: json, updatedBy: adminId },
    });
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

  /** 上传 VIP 二维码 / 广告图后，把地址写回对应配置 */
  async saveAsset(kind: 'vipQr' | 'adImage', url: string, adminId: number) {
    if (kind === 'vipQr') {
      return this.update({ vipQrUrl: url }, adminId);
    }
    const all = await this.getAll();
    return this.update({ ad: { ...all.ad, imageUrl: url } }, adminId);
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
