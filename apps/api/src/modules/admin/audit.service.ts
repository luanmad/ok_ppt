import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  async log(input: {
    adminId: number;
    action: string;
    target?: string;
    detail?: any;
    ip?: string;
  }) {
    try {
      await this.prisma.auditLog.create({
        data: {
          adminId: input.adminId,
          action: input.action,
          target: input.target || null,
          detail: input.detail ? JSON.stringify(input.detail) : null,
          ip: input.ip || null,
        },
      });
    } catch (e: any) {
      this.logger.warn(`审计日志写入失败：${e?.message}`);
    }
  }
}
