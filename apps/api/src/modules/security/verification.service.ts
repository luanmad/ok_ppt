import { BadRequestException, Injectable } from '@nestjs/common';
import { envString } from '../../config/config';
import { randomCode, sha256 } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';

/** 邮箱验证码：只存哈希、5 分钟过期、最多错 5 次、用后即焚 */
@Injectable()
export class VerificationService {
  constructor(private readonly prisma: PrismaService) {}

  private hash(code: string) {
    return sha256(code, envString('JWT_SECRET'));
  }

  async issue(target: string, scene: string, ip?: string) {
    const code = randomCode(6);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.prisma.verification.create({
      data: { target, scene, codeHash: this.hash(code), expiresAt, ip: ip || null },
    });
    return { code, expiresAt };
  }

  async verifyAndConsume(target: string, scene: string, code: string) {
    const record = await this.prisma.verification.findFirst({
      where: { target, scene, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) throw new BadRequestException('请先获取验证码');
    if (record.expiresAt < new Date()) throw new BadRequestException('验证码已过期，请重新获取');
    if (record.attempts >= 5) {
      await this.prisma.verification.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      throw new BadRequestException('验证码错误次数过多，请重新获取');
    }
    if (record.codeHash !== this.hash(code)) {
      await this.prisma.verification.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException('验证码不正确');
    }
    await this.prisma.verification.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    return true;
  }
}
