import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { envBool } from '../../config/config';
import { SettingsService } from '../settings/settings.service';

const SCENE_TEXT: Record<string, string> = {
  register: '注册',
  login: '登录',
  reset: '重置密码',
};

/** 邮件服务：发件邮箱与授权码从超管后台读取（授权码加密存储），环境变量作为初始回退 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');
  private transporter: Transporter | null = null;
  private cacheKey = '';

  constructor(private readonly settings: SettingsService) {}

  private async getTransporter(cfg: {
    host: string;
    port: number;
    secure: boolean;
    fromEmail: string;
    authCode: string;
  }): Promise<Transporter> {
    const key = [cfg.host, cfg.port, cfg.secure, cfg.fromEmail, cfg.authCode].join('|');
    if (this.transporter && this.cacheKey === key) return this.transporter;
    const transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.fromEmail,
        pass: cfg.authCode,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    } as any);
    this.transporter = transport;
    this.cacheKey = key;
    return transport;
  }

  async sendVerificationCode(email: string, code: string, scene: string) {
    const cfg = await this.settings.getMailConfig();
    if (!cfg.enabled || !cfg.authCode || !cfg.fromEmail) {
      if (envBool('MAIL_DEV_FALLBACK', false)) {
        this.logger.warn(`[DEV] 邮件服务未配置，邮箱 ${email} 的${SCENE_TEXT[scene] || ''}验证码：${code}`);
        return { delivered: false, devCode: code };
      }
      throw new ServiceUnavailableException('邮件服务尚未配置，请联系管理员');
    }

    const fromName = cfg.fromName || '职业规划资料站';
    const from = `${fromName} <${cfg.fromEmail}>`;
    const subject = `【${fromName}】${SCENE_TEXT[scene] || ''}验证码`;
    const html = `
      <div style="font-family:-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;max-width:520px;margin:0 auto;padding:28px 24px;background:#F9F9F9;border-radius:16px;">
        <div style="color:#001645;font-size:20px;font-weight:700;margin-bottom:8px;">${fromName}</div>
        <div style="color:#4a5568;font-size:14px;line-height:1.8;">您正在${SCENE_TEXT[scene] || '验证'}，验证码 5 分钟内有效，请勿转发给他人。</div>
        <div style="margin:20px 0;padding:16px 0;text-align:center;background:linear-gradient(135deg,#014DB2,#001645);border-radius:12px;color:#fff;font-size:30px;letter-spacing:8px;font-weight:700;">${code}</div>
        <div style="color:#8b95a5;font-size:12px;">如非本人操作，请忽略本邮件。</div>
      </div>`;

    const text = `【${fromName}】${SCENE_TEXT[scene] || ''}验证码：${code}（5 分钟内有效）`;
    try {
      const transporter = await this.getTransporter(cfg);
      await transporter.sendMail({
        from,
        to: email,
        subject,
        text,
        html,
      });
      return { delivered: true, source: cfg.source };
    } catch (e: any) {
      this.logger.error(`发送邮件失败：${e?.message}`);
      throw new ServiceUnavailableException('验证码邮件发送失败，请稍后重试或联系管理员');
    }
  }
}
