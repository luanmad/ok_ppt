import http from './http';

export type Category = { id: number; name: string; parentId: number | null; count: number; sortOrder: number };

export type MaterialItem = {
  code: string;
  title: string;
  categoryId: number;
  categoryName: string;
  major: string;
  ext: string;
  fileSize: number;
  pageCount: number;
  downloadCount: number;
  previewCount: number;
  hasPreview: boolean;
  canPreview: boolean;
  docVipOnly?: boolean;
  coverUrl: string | null;
};

export type SiteInfo = {
  settings: {
    siteName: string;
    siteSubtitle: string;
    logoUrl: string;
    logoLightUrl: string;
    logoDarkUrl: string;
    theme: string;
    heroBadge: string;
    previewLimit?: number;
    showUploadTime?: boolean;
    heroTitle: string;
    heroDesc: string;
    notice: string;
    noticeLink?: string;
    vipContact: string;
    vipQrUrl?: string;
    registerPromo?: {
      enabled: boolean;
      active: boolean;
      limit: number;
      bonus: number;
      title: string;
      desc: string;
      claimed: number;
      remaining: number;
    };
    ad?: {
      enabled: boolean;
      label: string;
      title: string;
      subtitle: string;
      imageUrl: string;
      linkUrl: string;
      buttonText: string;
    };
    icp: string;
    seoKeywords: string;
    features: Record<string, boolean>;
    points?: {
      enabled: boolean;
      registerBonus: number;
      inviteEnabled: boolean;
      inviterBonus: number;
      inviteeBonus: number;
      inviteTitle: string;
      inviteDesc: string;
      checkInEnabled: boolean;
      checkInBonus: number;
      mbPerPoint: number;
      minCost: number;
    };
    downloadQuota?: any;
  };
  categories: Category[];
  hotKeywords?: string[];
  stats: { materialCount: number; categoryCount: number; downloadCount: number };
};

export const api = {
  site: () => http.get<{ data: SiteInfo }>('/site').then((r) => r.data.data),

  materials: (params: Record<string, any>) =>
    http.get<{ data: any }>('/materials', { params }).then((r) => r.data.data),

  logSearch: (keyword: string) =>
    http.post<{ data: { logged: boolean } }>('/materials/search-log', { keyword }).then((r) => r.data.data),

  material: (code: string) => http.get<{ data: any }>(`/materials/${code}`).then((r) => r.data.data),

  requestPreview: (code: string) =>
    http.post<{ data: any }>(`/materials/${code}/preview-request`).then((r) => r.data.data),

  previewStatus: (code: string) =>
    http.get<{ data: any }>(`/materials/${code}/preview-status`).then((r) => r.data.data),

  toggleFavorite: (code: string) =>
    http.post<{ data: { favorited: boolean } }>(`/materials/${code}/favorite`).then((r) => r.data.data),

  createTicket: (code: string) =>
    http
      .post<{ data: { url: string; fileName: string; expiresIn: number; pointCost: number; pointsBalance: number | null; downloadMode: string } }>(
        `/materials/${code}/download`,
      )
      .then((r) => r.data.data),

  captcha: () => http.get<{ data: any }>('/auth/captcha').then((r) => r.data.data),

  sendCode: (payload: any) => http.post<{ data: any }>('/auth/email-code', payload).then((r) => r.data.data),

  register: (payload: any) => http.post<{ data: any }>('/auth/register', payload).then((r) => r.data.data),

  login: (payload: any) => http.post<{ data: any }>('/auth/login', payload).then((r) => r.data.data),

  logout: () => http.post('/auth/logout'),

  me: () => http.get<{ data: any }>('/auth/me').then((r) => r.data.data),

  changePassword: (payload: { currentPassword: string; password: string }) =>
    http.post<{ data: { ok: boolean } }>('/auth/change-password', payload).then((r) => r.data.data),

  requestReset: (payload: any) => http.post<{ data: any }>('/auth/password/request', payload).then((r) => r.data.data),

  resetPassword: (payload: any) => http.post('/auth/password/reset', payload).then((r) => r.data.data),

  favorites: () => http.get<{ data: MaterialItem[] }>('/favorites').then((r) => r.data.data),

  downloads: () => http.get<{ data: any[] }>('/me/downloads').then((r) => r.data.data),

  downloadQuota: () => http.get<{ data: any }>('/me/download-quota').then((r) => r.data.data),

  pointsAccount: () => http.get<{ data: any }>('/me/points').then((r) => r.data.data),

  checkIn: () => http.post<{ data: any }>('/me/check-in').then((r) => r.data.data),

  adminOverview: () => http.get<{ data: any }>('/admin/overview').then((r) => r.data.data),

  adminUsers: (params: any) => http.get<{ data: any }>('/admin/users', { params }).then((r) => r.data.data),

  adminUser: (id: number) => http.get<{ data: any }>(`/admin/users/${id}`).then((r) => r.data.data),

  adminCreateUser: (payload: any) => http.post<{ data: any }>('/admin/users', payload).then((r) => r.data.data),

  adminUpdateUser: (id: number, payload: any) =>
    http.patch<{ data: any }>(`/admin/users/${id}`, payload).then((r) => r.data.data),

  adminSetPassword: (id: number, password: string) =>
    http.post(`/admin/users/${id}/password`, { password }),

  adminAdjustPoints: (id: number, amount: number, note?: string) =>
    http.post<{ data: any }>(`/admin/users/${id}/points`, { amount, note }).then((r) => r.data.data),

  adminRiskAlerts: (params: any) => http.get<{ data: any }>('/admin/users/risk-alerts', { params }).then((r) => r.data.data),

  adminHandleRiskAlert: (id: number, payload: any) =>
    http.patch<{ data: any }>(`/admin/users/risk-alerts/${id}`, payload).then((r) => r.data.data),

  adminMaterials: (params: any) => http.get<{ data: any }>('/admin/materials', { params }).then((r) => r.data.data),

  adminUpdateMaterial: (code: string, payload: any) =>
    http.patch<{ data: any }>(`/admin/materials/${code}`, payload).then((r) => r.data.data),

  adminUploadMaterial: (form: FormData) =>
    http.post<{ data: any }>('/admin/materials/upload', form).then((r) => r.data.data),

  adminGeneratePreviews: (code: string) =>
    http.post<{ data: any }>(`/admin/materials/${code}/previews`).then((r) => r.data.data),

  adminCategories: () => http.get<{ data: any }>('/admin/categories').then((r) => r.data.data),

  adminCreateCategory: (payload: any) => http.post<{ data: any }>('/admin/categories', payload).then((r) => r.data.data),

  adminSettings: () => http.get<{ data: any }>('/admin/settings').then((r) => r.data.data),

  adminSaveSettings: (payload: any) => http.put<{ data: any }>('/admin/settings', payload).then((r) => r.data.data),

  adminUploadLogo: (form: FormData) =>
    http.post<{ data: any }>('/admin/settings/logo', form).then((r) => r.data.data),

  adminUploadAsset: (form: FormData) =>
    http.post<{ data: any }>('/admin/settings/asset', form).then((r) => r.data.data),

  adminRestoreLogo: () => http.post<{ data: any }>('/admin/settings/logo/restore').then((r) => r.data.data),

  adminAuditLogs: (params: any) => http.get<{ data: any }>('/admin/audit-logs', { params }).then((r) => r.data.data),

  notifications: (params: any) => http.get<{ data: any }>('/notifications', { params }).then((r) => r.data.data),

  notificationUnread: () => http.get<{ data: { count: number } }>('/notifications/unread-count').then((r) => r.data.data),

  readNotification: (id: number) => http.post<{ data: any }>(`/notifications/${id}/read`).then((r) => r.data.data),

  readAllNotifications: () => http.post<{ data: any }>('/notifications/read-all').then((r) => r.data.data),

  deleteNotification: (id: number) => http.delete<{ data: any }>(`/notifications/${id}`).then((r) => r.data.data),

  submitFeedback: (form: FormData) => http.post<{ data: any }>('/feedback', form).then((r) => r.data.data),

  myFeedback: (params: any) => http.get<{ data: any }>('/feedback/mine', { params }).then((r) => r.data.data),

  adminFeedback: (params: any) => http.get<{ data: any }>('/admin/feedback', { params }).then((r) => r.data.data),

  adminFeedbackSummary: () => http.get<{ data: any }>('/admin/feedback/summary').then((r) => r.data.data),

  adminHandleFeedback: (id: number, payload: any) =>
    http.patch<{ data: any }>(`/admin/feedback/${id}`, payload).then((r) => r.data.data),

  adminNotifications: (params: any) => http.get<{ data: any }>('/admin/notifications', { params }).then((r) => r.data.data),

  adminSendNotification: (payload: any) =>
    http.post<{ data: any }>('/admin/notifications/send', payload).then((r) => r.data.data),
};

export function formatSize(bytes: number) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDate(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
