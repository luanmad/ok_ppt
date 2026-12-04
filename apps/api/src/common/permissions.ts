/** 权限码与角色默认权限（RBAC，后端每个接口挂权限码，前端只做展示层控制） */

export const P = {
  MATERIAL_LIST: 'material:list',
  MATERIAL_DETAIL: 'material:detail',
  MATERIAL_PREVIEW: 'material:preview',
  MATERIAL_DOWNLOAD: 'material:download',
  MATERIAL_DOWNLOAD_BULK: 'material:download:bulk',
  FAVORITE_MANAGE: 'favorite:manage',
  DOWNLOAD_HISTORY: 'download:history',
  ADMIN_USER_VIEW: 'admin:user:view',
  ADMIN_USER_UPDATE: 'admin:user:update',
  ADMIN_MATERIAL_VIEW: 'admin:material:view',
  ADMIN_MATERIAL_UPDATE: 'admin:material:update',
  ADMIN_SETTINGS: 'admin:settings',
  ADMIN_AUDIT: 'admin:audit',
  ADMIN_FEEDBACK: 'admin:feedback',
  ADMIN_NOTIFICATION: 'admin:notification',
} as const;

export const ROLE_DEFS: Array<{ code: string; name: string; permissions: string[] }> = [
  {
    code: 'USER',
    name: '普通会员',
    permissions: [
      P.MATERIAL_LIST,
      P.MATERIAL_DETAIL,
      P.MATERIAL_PREVIEW,
      P.MATERIAL_DOWNLOAD,
      P.FAVORITE_MANAGE,
      P.DOWNLOAD_HISTORY,
    ],
  },
  {
    code: 'VIP',
    name: 'VIP 会员',
    permissions: [
      P.MATERIAL_LIST,
      P.MATERIAL_DETAIL,
      P.MATERIAL_PREVIEW,
      P.FAVORITE_MANAGE,
      P.DOWNLOAD_HISTORY,
      P.MATERIAL_DOWNLOAD,
      P.MATERIAL_DOWNLOAD_BULK,
    ],
  },
  {
    code: 'SUPER_ADMIN',
    name: '超级管理员',
    permissions: [
      P.MATERIAL_LIST,
      P.MATERIAL_DETAIL,
      P.MATERIAL_PREVIEW,
      P.MATERIAL_DOWNLOAD,
      P.MATERIAL_DOWNLOAD_BULK,
      P.FAVORITE_MANAGE,
      P.DOWNLOAD_HISTORY,
      P.ADMIN_USER_VIEW,
      P.ADMIN_USER_UPDATE,
      P.ADMIN_MATERIAL_VIEW,
      P.ADMIN_MATERIAL_UPDATE,
      P.ADMIN_SETTINGS,
      P.ADMIN_AUDIT,
      P.ADMIN_FEEDBACK,
      P.ADMIN_NOTIFICATION,
    ],
  },
];
