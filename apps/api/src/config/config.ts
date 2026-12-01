/**
 * 环境配置读取工具。
 * 全部使用函数按需读取（ConfigModule 在模块初始化时已把 .env 注入 process.env）。
 */

export function envString(key: string, fallback = ''): string {
  const v = process.env[key];
  return v === undefined || v === '' ? fallback : v;
}

export function envNumber(key: string, fallback: number): number {
  const v = Number(process.env[key]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export function envBool(key: string, fallback = false): boolean {
  const v = (process.env[key] || '').toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

export function envList(key: string): string[] {
  return (process.env[key] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const isProd = () => envString('NODE_ENV', 'development') === 'production';
