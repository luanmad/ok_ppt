import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { MaterialsService } from '../materials/materials.service';
import { AuditService } from './audit.service';

const ALLOWED_EXT = new Set(['.ppt', '.pptx']);

@Injectable()
export class AdminMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly previews: MaterialsService,
    private readonly audit: AuditService,
  ) {}

  async list(query: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.categoryId) where.categoryId = Number(query.categoryId);
    if (query.keyword) {
      const kw = String(query.keyword).trim();
      where.OR = [{ title: { contains: kw } }, { code: { contains: kw.toUpperCase() } }, { major: { contains: kw } }];
    }
    const [total, rows] = await Promise.all([
      this.prisma.material.count({ where }),
      this.prisma.material.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { category: true },
      }),
    ]);
    return {
      items: rows.map((m) => ({
        id: m.id,
        code: m.code,
        title: m.title,
        categoryId: m.categoryId,
        categoryName: m.category?.name || '',
        major: m.major,
        ext: m.ext,
        fileSize: m.fileSize,
        pageCount: m.pageCount,
        status: m.status,
        downloadCount: m.downloadCount,
        previewCount: m.previewCount,
        createdAt: m.createdAt,
        hasPreview: this.storage.previewExists(`${m.code}/p1.jpg`),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  async update(code: string, dto: any, adminId: number, ip: string) {
    const m = await this.prisma.material.findUnique({ where: { code } });
    if (!m) throw new NotFoundException('资料不存在');
    const data: any = {};
    if (dto.status) data.status = dto.status;
    if (dto.title) data.title = dto.title;
    if (dto.categoryId) {
      const cat = await this.prisma.category.findUnique({ where: { id: Number(dto.categoryId) } });
      if (!cat) throw new NotFoundException('分类不存在');
      data.categoryId = Number(dto.categoryId);
    }
    if (dto.major !== undefined) data.major = dto.major;
    const updated = await this.prisma.material.update({ where: { code }, data });
    await this.audit.log({
      adminId,
      action: 'material:update',
      target: `material#${code}`,
      detail: { before: { status: m.status, title: m.title, categoryId: m.categoryId }, patch: data },
      ip,
    });
    return { code: updated.code, status: updated.status, title: updated.title };
  }

  async upload(file: any, dto: any, adminId: number, ip: string) {
    if (!file) throw new BadRequestException('请选择要上传的 PPT 文件');
    const original = this.decodeName(file.originalname);
    const ext = path.extname(original).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) throw new BadRequestException('仅支持 .ppt / .pptx 文件');
    if (file.size > 100 * 1024 * 1024) throw new BadRequestException('单文件不能超过 100MB');

    let categoryId = Number(dto.categoryId) || 0;
    if (!categoryId) {
      const first = await this.prisma.category.findFirst({ orderBy: { sortOrder: 'asc' } });
      if (!first) throw new BadRequestException('请先在后台创建分类');
      categoryId = first.id;
    } else {
      const cat = await this.prisma.category.findUnique({ where: { id: categoryId } });
      if (!cat) throw new NotFoundException('分类不存在');
    }

    const code = await this.nextCode();
    const fileKey = await this.storage.persistUploadedFile(file.path, code, ext);
    const title = (dto.title || path.basename(original, ext)).slice(0, 120);

    const created = await this.prisma.material.create({
      data: {
        code,
        title,
        categoryId,
        fileKey,
        fileSize: file.size,
        ext,
        pageCount: 0,
        status: 'enabled',
        major: dto.major || null,
        originalTitle: original,
        sourceRelPath: null,
      },
    });

    await this.audit.log({
      adminId,
      action: 'material:upload',
      target: `material#${code}`,
      detail: { title, fileKey, size: file.size },
      ip,
    });

    // 上传后自动排队生成真实页数与整本预览（失败不阻断上传结果）
    this.previews.requestPreview(created.code).catch(() => undefined);

    return {
      code: created.code,
      title: created.title,
      hint: '上传成功，真实页数与预览图将在后台自动生成（通常 10–40 秒），也可在资料管理中手动触发。',
    };
  }

  async categories() {
    const cats = await this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
    const grouped = await this.prisma.material.groupBy({ by: ['categoryId'], _count: { _all: true } });
    const countMap = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    return cats.map((c) => ({ id: c.id, name: c.name, sourceFolder: c.sourceFolder, sortOrder: c.sortOrder, count: countMap.get(c.id) || 0 }));
  }

  async createCategory(dto: any, adminId: number, ip: string) {
    const exists = await this.prisma.category.findUnique({ where: { name: dto.name } });
    if (exists) throw new BadRequestException('分类名称已存在');
    const created = await this.prisma.category.create({
      data: { name: dto.name, sourceFolder: dto.sourceFolder || null, sortOrder: Number(dto.sortOrder) || 0 },
    });
    await this.audit.log({ adminId, action: 'category:create', target: `category#${created.id}`, detail: dto, ip });
    return created;
  }

  async overview() {
    const now = new Date();
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const [users, activeUsers, vipUsers, materials, enabledMaterials, downloads, weekDownloads, pendingPreview, pendingRisks, recentUsers, topMaterials] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { status: 'active' } }),
        this.prisma.user.count({
          where: { OR: [{ vipExpireAt: { gt: now } }, { roles: { some: { role: { code: 'VIP' } } }, vipExpireAt: null }] },
        }),
        this.prisma.material.count(),
        this.prisma.material.count({ where: { status: 'enabled' } }),
        this.prisma.downloadLog.count(),
        this.prisma.downloadLog.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
        this.prisma.material.count({ where: { pages: { none: {} } } }),
        this.prisma.riskAlert.count({ where: { status: 'pending' } }),
        this.prisma.user.findMany({ orderBy: { id: 'desc' }, take: 5, select: { id: true, email: true, nickname: true, createdAt: true } }),
        this.prisma.material.findMany({ orderBy: { downloadCount: 'desc' }, take: 5, select: { code: true, title: true, downloadCount: true } }),
      ]);

    return {
      users,
      activeUsers,
      vipUsers,
      materials,
      enabledMaterials,
      disabledMaterials: materials - enabledMaterials,
      downloads,
      weekDownloads,
      pendingPreview,
      pendingRisks,
      recentUsers,
      topMaterials,
    };
  }

  private decodeName(name: string) {
    try {
      const fixed = Buffer.from(name, 'latin1').toString('utf8');
      return fixed.includes('\uFFFD') ? name : fixed;
    } catch {
      return name;
    }
  }

  private async nextCode(): Promise<string> {
    const last = await this.prisma.material.findFirst({
      where: { code: { startsWith: 'PPT' } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    let n = last ? Number(String(last.code).replace(/^PPT/, '')) || 0 : 0;
    for (let i = 0; i < 50; i += 1) {
      n += 1;
      const code = `PPT${String(n).padStart(5, '0')}`;
      const exists = await this.prisma.material.findUnique({ where: { code } });
      if (!exists) return code;
    }
    throw new BadRequestException('资料编号生成失败，请稍后重试');
  }
}
