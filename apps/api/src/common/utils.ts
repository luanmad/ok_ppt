import { createHash, randomBytes, randomInt } from 'crypto';
import type { Request } from 'express';

export function sha256(input: string, pepper = ''): string {
  return createHash('sha256').update(input + pepper).digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function randomCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i += 1) out += String(randomInt(0, 10));
  return out;
}

export function getIp(req: Request): string {
  const fwd = (req.headers['x-forwarded-for'] as string) || '';
  const ip = fwd.split(',')[0].trim() || req.socket?.remoteAddress || '';
  return ip.replace(/^::ffff:/, '');
}

/** 生成下载文件名：编号 + 清洗后的标题，避免暴露原始中文路径 */
export function safeDownloadName(code: string, title: string, ext: string): string {
  const clean = (title || '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[（）()【】\[\]（）]/g, '')
    .trim()
    .slice(0, 40);
  return `${code}${clean ? '-' + clean : ''}${ext}`;
}

export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export function dayFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 3600 * 1000);
}
