import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { ACCESS_COOKIE, buildUserContext } from '../../common/jwt-auth.guard';
import { envBool, envNumber, envString, isProd } from '../../config/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PointsService } from '../points/points.service';
import { CaptchaService } from '../security/captcha.service';
import { MailService } from '../security/mail.service';
import { RateLimitService } from '../security/rate-limit.service';
import { VerificationService } from '../security/verification.service';
import { SettingsService } from '../settings/settings.service';
import { LoginDto, RegisterDto, ResetPasswordDto, SendEmailCodeDto } from './auth.dto';

export const REFRESH_COOKIE = 'okppt_rt';

const WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'qwerty123',
  'abc12345',
  'admin123',
  'admin123456',
  'iloveyou',
  '11111111',
  '88888888',
  'a1234567',
  '123qweasd',
  'woaini1314',
]);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly captcha: CaptchaService,
    private readonly verification: VerificationService,
    private readonly mail: MailService,
    private readonly rateLimit: RateLimitService,
    private readonly points: PointsService,
    private readonly settings: SettingsService,
  ) {}

  private async assertRegisterOpen() {
    const all: any = await this.settings.getAll();
    if (all.features?.register === false) {
      throw new ForbiddenException('当前暂未开放注册，请关注站点公告');
    }
    return all;
  }

  captchaCode() {
    return this.captcha.create();
  }

  private async requireCaptcha(id?: string, code?: string) {
    if (!envBool('CAPTCHA_ENABLED', true)) return;
    if (!this.captcha.verify(id, code)) throw new BadRequestException('图形验证码不正确或已过期');
  }

  private assertPasswordStrength(password: string) {
    if (password.length < 8 || password.length > 64) throw new BadRequestException('密码长度需为 8-64 位');
    if (WEAK_PASSWORDS.has(password.toLowerCase())) throw new BadRequestException('该密码过于常见，请更换');
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
    if (classes < 3) throw new BadRequestException('密码需包含大小写字母、数字、符号中的至少三类');
  }

  async sendEmailCode(dto: SendEmailCodeDto, ip: string) {
    await this.requireCaptcha(dto.captchaId, dto.captchaCode);
    if (dto.scene === 'register') await this.assertRegisterOpen();

    await this.rateLimit.consume('email:60s', dto.email, 1, 60, '验证码发送过于频繁');
    await this.rateLimit.consume('email:1h', dto.email, 5, 3600, '该邮箱 1 小时内获取验证码次数过多');
    await this.rateLimit.consume('email:ip', ip || 'unknown', 20, 3600, '当前网络获取验证码次数过多');

    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (dto.scene === 'register' && existing) throw new ConflictException('该邮箱已注册，请直接登录');

    // 找回密码：允许填登录邮箱，也允许填绑定的备用邮箱；验证码发到实际可收信的地址
    let verifyTarget = dto.email;
    let sendTarget = dto.email;
    let viaRecovery = false;
    if (dto.scene === 'reset') {
      const user = await this.findResetUser(dto.email);
      if (!user) throw new BadRequestException('该邮箱尚未注册或未绑定备用邮箱');
      verifyTarget = user.email;
      if (user.recoveryEmail) {
        sendTarget = user.recoveryEmail;
        viaRecovery = true;
      }
    }

    const { code } = await this.verification.issue(verifyTarget, dto.scene, ip);
    const result = await this.mail.sendVerificationCode(sendTarget, code, dto.scene);
    return {
      expiresIn: 300,
      delivered: result.delivered,
      viaRecovery,
      sentTo: viaRecovery ? this.maskEmail(sendTarget) : undefined,
      // 仅开发环境回传明文验证码
      devCode: envBool('CAPTCHA_DEBUG', false) ? code : undefined,
    };
  }

  /** 找回密码时按登录邮箱或备用邮箱定位账号 */
  private findResetUser(identifier: string) {
    const key = (identifier || '').trim().toLowerCase();
    if (!key) return Promise.resolve(null);
    return this.prisma.user.findFirst({
      where: { OR: [{ email: key }, { recoveryEmail: key }] },
    });
  }

  /** 277093375@qq.com -> 277******@qq.com，用于前端提示，不暴露完整地址 */
  private maskEmail(email: string) {
    const [name, domain] = String(email || '').split('@');
    if (!name || !domain) return email;
    const visible = name.slice(0, Math.min(3, name.length));
    return `${visible}${'*'.repeat(Math.max(3, name.length - visible.length))}@${domain}`;
  }

  async register(dto: RegisterDto, ip: string, res: Response) {
    await this.requireCaptcha(dto.captchaId, dto.captchaCode);
    const all = await this.assertRegisterOpen();
    this.assertPasswordStrength(dto.password);

    const emailTaken = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (emailTaken) throw new ConflictException('该邮箱已注册');
    const phoneTaken = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (phoneTaken) throw new ConflictException('该手机号已注册');
    const nicknameTaken = await this.prisma.user.findFirst({ where: { nickname: dto.nickname } });
    if (nicknameTaken) throw new ConflictException('该昵称已被使用，请更换');

    await this.verification.verifyAndConsume(dto.email, 'register', dto.code);

    const inviteCode = (dto.inviteCode || '').trim().toUpperCase();
    const inviter = inviteCode
      ? await this.prisma.user.findUnique({ where: { referralCode: inviteCode }, select: { id: true, status: true } })
      : null;
    if (inviteCode && (!inviter || inviter.status !== 'active')) throw new BadRequestException('邀请码无效或邀请人账号已停用');

    const passwordHash = await bcrypt.hash(dto.password, envNumber('BCRYPT_COST', 12));
    const roleUser = await this.prisma.role.findUnique({ where: { code: 'USER' } });
    const referralCode = await this.points.newReferralCode();
    const pointsConfig = await this.points.getConfig();
    const promo = all.registerPromo || {};
    const promoStart = promo.startedAt ? new Date(promo.startedAt) : null;
    const promoUsable =
      promo.enabled === true &&
      Number(promo.bonus) > 0 &&
      Number(promo.limit) > 0 &&
      promoStart !== null &&
      !Number.isNaN(promoStart.getTime());
    let promoRank: number | null = null;

    let user: any;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            phone: dto.phone,
            passwordHash,
            nickname: dto.nickname,
            status: 'active',
            points: 0,
            referralCode,
          },
        });
        if (promoUsable) {
          // 创建后再按自增 id 排名，SQLite 写事务串行，可避免并发注册抢到同一名次
          const rank = await tx.user.count({
            where: { createdAt: { gte: promoStart as Date }, id: { lte: created.id } },
          });
          if (rank <= Number(promo.limit)) promoRank = rank;
        }
        if (roleUser) await tx.userRole.create({ data: { userId: created.id, roleId: roleUser.id } });
        await this.points.grantRegistration(tx, created.id, pointsConfig);
        if (inviter) await this.points.grantReferral(tx, created.id, inviter.id, pointsConfig);
        if (promoRank) {
          await this.points.grantRegisterPromo(
            tx,
            created.id,
            Number(promo.bonus),
            promoRank,
            Number(promo.limit),
          );
        }
        return created;
      });
    } catch (e: any) {
      if (e?.code === 'P2002') {
        const target = String(e?.meta?.target || '');
        if (target.includes('nickname')) throw new ConflictException('该昵称已被使用，请更换');
        throw new ConflictException('邮箱、手机号或邀请码已被占用，请检查后重试');
      }
      throw e;
    }

    const loaded = await this.loadUser(user.id);
    return this.issueSession(loaded, res);
  }

  async login(dto: LoginDto, ip: string, res: Response) {
    await this.requireCaptcha(dto.captchaId, dto.captchaCode);
    await this.rateLimit.consume('login:ip', ip || 'unknown', 10, 60, '登录请求过于频繁');

    const account = dto.account.trim();
    await this.assertNotLocked(account);

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: account.toLowerCase() }, { phone: account }] },
    });

    const ok = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;
    await this.prisma.loginAttempt.create({ data: { ip: ip || null, account, success: ok } });

    if (!user || !ok) throw new UnauthorizedException('账号或密码不正确');
    if (user.status !== 'active') throw new ForbiddenException('账号已被禁用，请联系管理员');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const loaded = await this.loadUser(user.id);
    return this.issueSession(loaded, res);
  }

  async refresh(refreshToken: string | undefined, res: Response) {
    if (!refreshToken) throw new UnauthorizedException('登录状态已失效，请重新登录');
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: envString('JWT_SECRET') });
    } catch {
      throw new UnauthorizedException('登录状态已失效，请重新登录');
    }
    if (payload?.typ !== 'refresh') throw new UnauthorizedException('登录状态已失效，请重新登录');

    const user = await this.prisma.user.findUnique({ where: { id: Number(payload.sub) } });
    if (!user || user.status !== 'active') throw new UnauthorizedException('账号不可用，请重新登录');

    const loaded = await this.loadUser(user.id);
    return this.issueSession(loaded, res);
  }

  async logout(res: Response) {
    const secure = isProd();
    res.clearCookie(ACCESS_COOKIE, { path: '/', secure, sameSite: 'strict' });
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth', secure, sameSite: 'strict' });
    return { ok: true };
  }

  async requestReset(dto: any, ip: string) {
    await this.requireCaptcha(dto.captchaId, dto.captchaCode);
    await this.rateLimit.consume('email:60s', dto.email, 1, 60, '验证码发送过于频繁');
    await this.rateLimit.consume('email:1h', dto.email, 5, 3600, '该邮箱 1 小时内获取验证码次数过多');
    await this.rateLimit.consume('email:ip', ip || 'unknown', 20, 3600, '当前网络获取验证码次数过多');
    const user = await this.findResetUser(dto.email);
    if (!user) throw new BadRequestException('该邮箱尚未注册或未绑定备用邮箱');
    const sendTarget = user.recoveryEmail || user.email;
    const viaRecovery = Boolean(user.recoveryEmail);
    const { code } = await this.verification.issue(user.email, 'reset', ip);
    const result = await this.mail.sendVerificationCode(sendTarget, code, 'reset');
    return {
      expiresIn: 300,
      delivered: result.delivered,
      viaRecovery,
      sentTo: viaRecovery ? this.maskEmail(sendTarget) : undefined,
      devCode: envBool('CAPTCHA_DEBUG', false) ? code : undefined,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    this.assertPasswordStrength(dto.password);
    const user = await this.findResetUser(dto.email);
    if (!user) throw new BadRequestException('该邮箱尚未注册或未绑定备用邮箱');
    // 验证码统一按账号登录邮箱作为 key 存储，无论发到登录邮箱还是备用邮箱
    await this.verification.verifyAndConsume(user.email, 'reset', dto.code);
    const passwordHash = await bcrypt.hash(dto.password, envNumber('BCRYPT_COST', 12));
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    return { ok: true };
  }

  /** 登录后自助改密；初始密码 / 后台重置后的首次改密也走这里 */
  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('账号不存在');
    const ok = await bcrypt.compare(currentPassword || '', user.passwordHash);
    if (!ok) throw new BadRequestException('当前密码不正确');
    if (currentPassword === newPassword) throw new BadRequestException('新密码不能与当前密码相同');
    this.assertPasswordStrength(newPassword);
    const passwordHash = await bcrypt.hash(newPassword, envNumber('BCRYPT_COST', 12));
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false },
    });
    return { ok: true };
  }

  async me(user: any) {
    const account = await this.points.getAccount(user.id);
    return {
      ...user,
      points: account.points,
      referralCode: account.referralCode,
      inviteCount: account.inviteCount,
      checkIn: account.checkIn,
      pointTransactions: account.transactions,
      vipDaysLeft: user.vipExpireAt
        ? Math.max(0, Math.ceil((new Date(user.vipExpireAt).getTime() - Date.now()) / 86400000))
        : null,
    };
  }

  private async loadUser(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: { include: { role: { include: { permissions: true } } } } },
    });
    if (!user) throw new UnauthorizedException('账号不存在');
    return user;
  }

  private async assertNotLocked(account: string) {
    const lastSuccess = await this.prisma.loginAttempt.findFirst({
      where: { account, success: true },
      orderBy: { createdAt: 'desc' },
    });
    const since = lastSuccess ? lastSuccess.createdAt : new Date(Date.now() - 24 * 3600 * 1000);
    const failures = await this.prisma.loginAttempt.findMany({
      where: { account, success: false, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
    });
    if (failures.length < 5) return;
    const last = failures[0].createdAt;
    const lockMs = failures.length >= 10 ? 24 * 3600 * 1000 : 15 * 60 * 1000;
    const until = last.getTime() + lockMs;
    if (Date.now() < until) {
      const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000));
      throw new HttpException(`密码错误次数过多，账号已临时锁定，请 ${minutes} 分钟后重试`, 423);
    }
  }

  private async issueSession(user: any, res: Response) {
    const accessTtl = envNumber('JWT_ACCESS_TTL', 900);
    const refreshTtl = envNumber('JWT_REFRESH_TTL', 604800);
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, typ: 'access' },
      { secret: envString('JWT_SECRET'), expiresIn: accessTtl },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, typ: 'refresh' },
      { secret: envString('JWT_SECRET'), expiresIn: refreshTtl },
    );

    const secure = isProd();
    res.cookie(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      path: '/',
      maxAge: accessTtl * 1000,
    });
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure,
      path: '/api/auth',
      maxAge: refreshTtl * 1000,
    });

    const ctx = buildUserContext(user);
    return {
      accessToken,
      expiresIn: accessTtl,
      user: {
        ...ctx,
        nickname: user.nickname,
        vipDaysLeft: ctx.vipExpireAt
          ? Math.max(0, Math.ceil((new Date(ctx.vipExpireAt).getTime() - Date.now()) / 86400000))
          : null,
      },
    };
  }
}
