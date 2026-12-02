import fs from 'fs';
import path from 'path';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { envString } from '../../config/config';
import { RequirePermissions } from '../../common/decorators';
import { P } from '../../common/permissions';
import { getIp } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { AdminCategoryDto, AdminAuditListDto } from './admin.dto';
import { AdminMaterialsService } from './admin-materials.service';
import { AuditService } from './audit.service';

const LOGO_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
const ASSET_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const logoStorage = () => {
  const multer = require('multer');
  return multer.diskStorage({
    destination: (_req: any, _file: any, cb: any) => {
      const dir = path.resolve(process.cwd(), envString('TMP_ROOT', '../../data/tmp'));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: any, file: any, cb: any) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `logo-${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
    },
  });
};

@Controller('admin')
export class AdminMetaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly materials: AdminMaterialsService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  @Get('overview')
  @RequirePermissions(P.ADMIN_MATERIAL_VIEW)
  overview() {
    return this.materials.overview();
  }

  @Get('categories')
  @RequirePermissions(P.ADMIN_MATERIAL_VIEW)
  categories() {
    return this.materials.categories();
  }

  @Post('categories')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_MATERIAL_UPDATE)
  createCategory(@Body() dto: AdminCategoryDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.materials.createCategory(dto, adminId, getIp(req));
  }

  @Get('settings')
  @RequirePermissions(P.ADMIN_SETTINGS)
  getSettings() {
    return this.settings.getAll();
  }

  /** 上传 Logo：variant=light（浅底用） / dark（深底用），自动压入历史版本 */
  @Post('settings/logo')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_SETTINGS)
  @UseInterceptors(FileInterceptor('file', { storage: logoStorage(), limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadLogo(@UploadedFile() file: any, @Body() body: { variant?: string }, @Req() req: Request) {
    if (!file) throw new BadRequestException('请选择 Logo 图片');
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!LOGO_EXT.has(ext)) throw new BadRequestException('仅支持 PNG / JPG / WebP / SVG');
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException('Logo 不能超过 5MB');
    const variant = body?.variant === 'dark' ? 'dark' : 'light';
    const adminId = (req as any).user.id;
    const saved = await this.storage.persistBrandLogo(file.path, variant, ext);
    const settings = await this.settings.saveLogoVersion({ variant, url: saved.url }, adminId);
    await this.audit.log({
      adminId,
      action: 'settings:logo:upload',
      target: `logo#${variant}`,
      detail: { url: saved.url, size: file.size },
      ip: getIp(req),
    });
    return { url: saved.url, variant, settings };
  }

  @Post('settings/logo/restore')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_SETTINGS)
  async restoreLogo(@Req() req: Request) {
    const adminId = (req as any).user.id;
    const result = await this.settings.restoreLogo(adminId);
    if (result.restored) {
      await this.audit.log({
        adminId,
        action: 'settings:logo:restore',
        target: 'site_settings',
        detail: { restoredFrom: (result as any).restoredFrom },
        ip: getIp(req),
      });
    }
    return result;
  }

  /** 上传 VIP 二维码 / 广告图：kind=vipQr|adImage，直接写回站点设置 */
  @Post('settings/asset')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_SETTINGS)
  @UseInterceptors(FileInterceptor('file', { storage: logoStorage(), limits: { fileSize: 8 * 1024 * 1024 } }))
  async uploadAsset(@UploadedFile() file: any, @Body() body: { kind?: string }, @Req() req: Request) {
    if (!file) throw new BadRequestException('请选择图片');
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ASSET_EXT.has(ext)) throw new BadRequestException('仅支持 PNG / JPG / WebP');
    if (file.size > 8 * 1024 * 1024) throw new BadRequestException('图片不能超过 8MB');
    const kind = body?.kind === 'adImage' ? 'adImage' : 'vipQr';
    const adminId = (req as any).user.id;
    const saved = await this.storage.persistBrandAsset(file.path, kind === 'vipQr' ? 'vip-qr' : 'ad', ext);
    const settings = await this.settings.saveAsset(kind, saved.url, adminId);
    await this.audit.log({
      adminId,
      action: 'settings:asset:upload',
      target: `asset#${kind}`,
      detail: { url: saved.url, size: file.size },
      ip: getIp(req),
    });
    return { url: saved.url, kind, settings };
  }

  @Put('settings')
  @RequirePermissions(P.ADMIN_SETTINGS)
  async updateSettings(@Body() body: Record<string, any>, @Req() req: Request) {
    const adminId = (req as any).user.id;
    const result = await this.settings.update(body, adminId);
    await this.audit.log({
      adminId,
      action: 'settings:update',
      target: 'site_settings',
      detail: Object.keys(body || {}),
      ip: getIp(req),
    });
    return result;
  }

  @Get('audit-logs')
  @RequirePermissions(P.ADMIN_AUDIT)
  async auditLogs(@Query() query: AdminAuditListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 30));
    const where: any = {};
    if (query.keyword) {
      const kw = String(query.keyword).trim();
      where.OR = [{ action: { contains: kw } }, { target: { contains: kw } }];
    }
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map((r) => ({
        ...r,
        detail: r.detail ? this.safeJson(r.detail) : null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  private safeJson(s: string) {
    try {
      return JSON.parse(s);
    } catch {
      return s;
    }
  }
}
