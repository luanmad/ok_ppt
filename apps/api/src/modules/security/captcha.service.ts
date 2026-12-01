import { Injectable, Logger } from '@nestjs/common';
import { envBool } from '../../config/config';
import { randomToken } from '../../common/utils';

interface CaptchaEntry {
  code: string;
  expiresAt: number;
}

/** 图形验证码：服务端生成 SVG，5 分钟内一次性使用（内存存储，单实例够用） */
@Injectable()
export class CaptchaService {
  private readonly logger = new Logger('Captcha');
  private readonly store = new Map<string, CaptchaEntry>();
  private readonly alphabet = 'ABCDEFGHJKLMNPQRSTUVWXY3456789';

  create(length = 4) {
    const code = Array.from({ length }, () => this.alphabet[Math.floor(Math.random() * this.alphabet.length)]).join('');
    const id = randomToken(16);
    const ttl = 300;
    this.store.set(id, { code, expiresAt: Date.now() + ttl * 1000 });
    if (this.store.size > 20000) this.sweep();

    const svg = this.buildSvg(code);
    const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    return {
      id,
      svgDataUrl,
      expiresIn: ttl,
      // 仅开发环境（CAPTCHA_DEBUG=true）返回明文，便于本地联调与自动化测试
      code: envBool('CAPTCHA_DEBUG', false) ? code : undefined,
    };
  }

  verify(id: string | undefined, input: string | undefined): boolean {
    if (!id || !input) return false;
    const entry = this.store.get(id);
    if (!entry) return false;
    this.store.delete(id); // 一次性
    if (entry.expiresAt < Date.now()) return false;
    return entry.code.toUpperCase() === input.trim().toUpperCase();
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.store) if (v.expiresAt < now) this.store.delete(k);
  }

  private buildSvg(code: string): string {
    const width = 128;
    const height = 44;
    const colors = ['#014DB2', '#0b2f6b', '#2f6fd0', '#1c4f9c'];
    let chars = '';
    const step = width / (code.length + 1);
    code.split('').forEach((c, i) => {
      const x = step * (i + 1);
      const y = 28 + Math.floor(Math.random() * 6 - 3);
      const rotate = Math.floor(Math.random() * 36 - 18);
      const color = colors[i % colors.length];
      chars += `<text x="${x.toFixed(1)}" y="${y}" font-size="${24 + Math.floor(Math.random() * 4)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" fill="${color}" text-anchor="middle" transform="rotate(${rotate} ${x.toFixed(1)} ${y})">${c}</text>`;
    });
    let noise = '';
    for (let i = 0; i < 3; i += 1) {
      const x1 = Math.random() * width;
      const y1 = Math.random() * height;
      const x2 = Math.random() * width;
      const y2 = Math.random() * height;
      noise += `<path d="M${x1.toFixed(0)},${y1.toFixed(0)} L${x2.toFixed(0)},${y2.toFixed(0)}" stroke="rgba(1,77,178,0.18)" stroke-width="1"/>`;
    }
    for (let i = 0; i < 24; i += 1) {
      noise += `<circle cx="${(Math.random() * width).toFixed(0)}" cy="${(Math.random() * height).toFixed(0)}" r="1" fill="rgba(1,22,69,0.12)"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="10" fill="#eef4fd"/><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="none" stroke="#d5e3f8"/>${noise}${chars}</svg>`;
  }
}
