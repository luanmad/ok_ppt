import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { envBool, envNumber, envString } from '../../config/config';
import { buildUserContext } from '../../common/jwt-auth.guard';
import { AuthUser } from '../../common/decorators';
import { P } from '../../common/permissions';
import { contentDisposition, randomToken, safeDownloadName, sha256 } from '../../common/utils';
import { PrismaService } from '../../prisma/prisma.service';
import { DownloadQuotaService } from './download-quota.service';
import { PointsService } from '../points/points.service';
import { RateLimitService } from '../security/rate-limit.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';

export const CONTENT_TYPES: Record<string, string> = {
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

/** 预览生成任务去重：code -> 提交时间 */
const previewJobs = new Map<string, number>();

/** 预览脚本所在的项目根目录 */
function projectRoot() {
  return (
    envString('PROJECT_ROOT', '') ||
    [process.cwd(), path.resolve(process.cwd(), '../..'), path.resolve(process.cwd(), '..')].find((p) =>
      fs.existsSync(path.join(p, 'scripts', 'export-previews.py')),
    ) ||
    path.resolve(process.cwd(), '../..')
  );
}

/** 渲染脚本写入的实时进度文件 */
function previewProgressFile(code: string) {
  const dir = path.join(projectRoot(), 'data', 'tmp', 'preview-progress');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${code}.json`);
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly rateLimit: RateLimitService,
    private readonly quota: DownloadQuotaService,
    private readonly points: PointsService,
    private readonly settings: SettingsService,
  ) {}

  /** 记录一次真实搜索：去掉首尾空格、压缩连续空白，最多保留 50 字 */
  async logSearch(keyword: string, user?: AuthUser, ip?: string) {
    const clean = String(keyword || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    if (!clean) return { logged: false };
    await this.prisma.searchLog.create({
      data: {
        keyword: clean,
        userId: user?.id ?? null,
        ip: ip?.slice(0, 64) || null,
      },
    });
    return { logged: true };
  }

  async categories() {
    const [cats, grouped] = await Promise.all([
      this.prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
      this.prisma.material.groupBy({ by: ['categoryId'], where: { status: 'enabled' }, _count: { _all: true } }),
    ]);
    const ownMap = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    const childrenMap = new Map<number, number[]>();
    for (const c of cats) {
      if (c.parentId) {
        const list = childrenMap.get(c.parentId) || [];
        list.push(c.id);
        childrenMap.set(c.parentId, list);
      }
    }
    return cats.map((c) => {
      const own = ownMap.get(c.id) || 0;
      const childTotal = (childrenMap.get(c.id) || []).reduce((sum, id) => sum + (ownMap.get(id) || 0), 0);
      return {
        id: c.id,
        name: c.name,
        parentId: c.parentId,
        sortOrder: c.sortOrder,
        count: own + childTotal,
      };
    });
  }

  private async categoryIdsWithChildren(categoryId: number) {
    const children = await this.prisma.category.findMany({ where: { parentId: categoryId }, select: { id: true } });
    return [categoryId, ...children.map((c) => c.id)];
  }

  async list(query: { page: number; pageSize: number; categoryId?: number; keyword?: string; sort?: string }, user?: AuthUser) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(48, Math.max(1, Number(query.pageSize) || 24));
    const where: any = { status: 'enabled' };
    if (query.categoryId) where.categoryId = { in: await this.categoryIdsWithChildren(Number(query.categoryId)) };
    if (query.keyword && query.keyword.trim()) {
      const kw = query.keyword.trim();
      where.OR = [{ title: { contains: kw } }, { code: { contains: kw.toUpperCase() } }, { major: { contains: kw } }];
    }

    const orderBy =
      query.sort === 'popular'
        ? [{ downloadCount: 'desc' as const }, { previewCount: 'desc' as const }, { id: 'asc' as const }]
        : [{ id: 'asc' as const }];

    const [total, rows] = await Promise.all([
      this.prisma.material.count({ where }),
      this.prisma.material.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { category: true, pages: { take: 1, select: { pageNo: true } } },
      }),
    ]);

    return {
      items: rows.map((m) => this.mapItem(m, user)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  private mapItem(m: any, user?: AuthUser) {
    const canPreview = !!user?.permissions?.includes(P.MATERIAL_PREVIEW);
    const hasPreview = Array.isArray(m.pages) ? m.pages.length > 0 : m.pageCount > 0;
    return {
      code: m.code,
      title: m.title,
      categoryId: m.categoryId,
      categoryName: m.category?.name || '',
      major: m.major || '',
      ext: m.ext,
      fileSize: m.fileSize,
      pageCount: m.pageCount,
      downloadCount: m.downloadCount,
      previewCount: m.previewCount,
      hasPreview,
      canPreview,
      docVipOnly: false,
      // 封面（第 1 页）对游客公开；逐页预览仍需要登录与预览权限
      coverUrl: hasPreview ? `/api/materials/${m.code}/cover` : null,
    };
  }

  async detail(code: string, user?: AuthUser) {
    const m = await this.prisma.material.findUnique({
      where: { code },
      include: {
        category: true,
        pages: { orderBy: { pageNo: 'asc' } },
        related: { select: { code: true, title: true, ext: true, fileSize: true, pageCount: true } },
        relatedBy: {
          where: { status: 'enabled' },
          orderBy: { code: 'asc' },
          select: { code: true, title: true, ext: true, fileSize: true, pageCount: true },
        },
      },
    });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');

    const canPreview = !!user?.permissions?.includes(P.MATERIAL_PREVIEW);
    const canDownload = !!user?.permissions?.includes(P.MATERIAL_DOWNLOAD);
    const isVip = !!user?.isVip;
    const previewLimit = Number((await this.settings.getAll()).previewLimit) || 0;
    const hasPreview = m.pages.length > 0;
    const visiblePages = canPreview
      ? previewLimit > 0
        ? m.pages.slice(0, previewLimit)
        : m.pages
      : [];
    const isFavorite = user
      ? !!(await this.prisma.favorite.findUnique({ where: { userId_materialId: { userId: user.id, materialId: m.id } } }))
      : false;

    let downloadCost = 0;
    let pointsCfg: any = null;
    if ((canDownload && !isVip) || m.relatedBy.length) pointsCfg = await this.points.getConfig();
    if (canDownload && !isVip && pointsCfg) {
      downloadCost = this.points.costForSize(m.fileSize, pointsCfg);
    }

    if (user && canPreview) {
      this.prisma.material
        .update({ where: { id: m.id }, data: { previewCount: { increment: 1 } } })
        .catch(() => undefined);
    }

    return {
      code: m.code,
      title: m.title,
      categoryId: m.categoryId,
      categoryName: m.category?.name || '',
      major: m.major || '',
      ext: m.ext,
      fileSize: m.fileSize,
      pageCount: m.pageCount,
      downloadCount: m.downloadCount,
      previewCount: m.previewCount,
      createdAt: m.createdAt,
      hasPreview,
      canPreview,
      canDownload,
      isVip,
      downloadMode: isVip ? 'vip' : canDownload ? 'points' : 'locked',
      downloadCost,
      pointsBalance: user ? user.points : null,
      previewLimit: previewLimit > 0 ? previewLimit : null,
      previewTotal: m.pages.length,
      lockedPreviewPages: hasPreview && previewLimit > 0 ? Math.max(0, m.pages.length - previewLimit) : 0,
      isFavorite,
      locked: !canPreview,
      docVipOnly: false,
      coverUrl: hasPreview ? `/api/materials/${m.code}/cover` : null,
      pages: visiblePages.map((p) => ({
        pageNo: p.pageNo,
        url: `/api/materials/${m.code}/pages/${p.pageNo}`,
        width: p.width,
        height: p.height,
      })),
      relatedDocs: m.relatedBy.map((d) => ({
        ...d,
        canDownload,
        downloadMode: isVip ? 'vip' : canDownload ? 'points' : 'locked',
        downloadCost: canDownload && !isVip ? this.points.costForSize(d.fileSize, pointsCfg) : 0,
        url: `/material/${d.code}`,
      })),
      relatedPpt: m.related
        ? {
            ...m.related,
            url: `/material/${m.related.code}`,
          }
        : null,
    };
  }

  /**
   * 公开封面图：只返回第 1 页，供未登录用户浏览列表与详情时识别资料。
   * 不校验预览权限、不计预览次数，按 IP 限流防止批量抓取。
   */
  async cover(code: string, ip: string) {
    await this.rateLimit.consume('cover:ip', ip || 'unknown', 900, 60, '封面请求过于频繁');
    const m = await this.prisma.material.findUnique({
      where: { code },
      include: { pages: { where: { pageNo: 1 }, take: 1 } },
    });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');
    const pageRow = m.pages[0];
    if (!pageRow) throw new NotFoundException('该资料暂无封面图');
    if (!this.storage.previewExists(pageRow.imageKey)) throw new NotFoundException('该资料暂无封面图');
    return { absPath: this.storage.readPreview(pageRow.imageKey), imageKey: pageRow.imageKey };
  }

  async page(code: string, pageNo: number, user: AuthUser, ip: string) {
    await this.rateLimit.consume('preview:ip', ip || 'unknown', 600, 60, '预览请求过于频繁');
    const m = await this.prisma.material.findUnique({
      where: { code },
      include: { pages: { where: { pageNo: Number(pageNo) } } },
    });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');
    const previewLimit = Number((await this.settings.getAll()).previewLimit) || 0;
    if (previewLimit > 0 && Number(pageNo) > previewLimit) {
      throw new ForbiddenException(`本站预览图仅展示前 ${previewLimit} 页`);
    }
    const pageRow = m.pages[0];
    if (!pageRow) throw new NotFoundException('该页预览图尚未生成');
    if (!this.storage.previewExists(pageRow.imageKey)) throw new NotFoundException('该页预览图尚未生成');
    return {
      absPath: this.storage.readPreview(pageRow.imageKey),
      imageKey: pageRow.imageKey,
      material: m,
      user,
    };
  }

  async createDownloadTicket(code: string, user: AuthUser, ip: string) {
    if (!envBool('FEATURE_DOWNLOAD', true)) throw new ForbiddenException('下载功能暂未开放');

    const m = await this.prisma.material.findUnique({ where: { code } });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');
    if (!this.storage.exists(this.storage.resolveMaterialPath(m.fileKey))) {
      throw new NotFoundException('原始文件缺失，请联系管理员');
    }

    await this.quota.assertCanDownload(user);
    const pay = await this.points.assertCanDownload(user, m);
    await this.rateLimit.consume('download:user', String(user.id), envNumber('DOWNLOAD_HOURLY_LIMIT', 60), 3600, '下载过于频繁');

    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.prisma.downloadToken.create({
      data: {
        tokenHash: sha256(token, envString('JWT_SECRET')),
        userId: user.id,
        materialId: m.id,
        expiresAt,
        ip: ip || null,
      },
    });
    return {
      url: `/api/download/${token}`,
      expiresAt,
      expiresIn: 300,
      fileName: safeDownloadName(m.code, m.title, m.ext),
      pointCost: pay.cost,
      pointsBalance: pay.balance,
      downloadMode: user.isVip ? 'vip' : 'points',
    };
  }

  async createBulkTickets(codes: string[], user: AuthUser, ip: string) {
    if (!user.permissions.includes(P.MATERIAL_DOWNLOAD_BULK)) throw new ForbiddenException('当前账号不支持批量下载');
    if (!envBool('FEATURE_DOWNLOAD', true)) throw new ForbiddenException('下载功能暂未开放');
    const list = (codes || []).slice(0, 10);
    if (list.length === 0) throw new BadRequestException('请选择要下载的资料');
    const results: Array<Record<string, unknown>> = [];
    for (const code of list) results.push({ code, ...(await this.createDownloadTicket(code, user, ip)) });
    return { items: results };
  }

  /** 一次性令牌兑换：校验用户/VIP 有效期/资料状态 → 返回发文件所需信息 */
  async redeem(token: string, ip: string) {
    const hash = sha256(token, envString('JWT_SECRET'));
    const record = await this.prisma.downloadToken.findUnique({ where: { tokenHash: hash } });
    if (!record) throw new NotFoundException('下载链接无效');
    if (record.expiresAt < new Date()) throw new BadRequestException('下载链接已过期，请重新发起下载');

    const [user, material] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: record.userId },
        include: { roles: { include: { role: { include: { permissions: true } } } } },
      }),
      this.prisma.material.findUnique({ where: { id: record.materialId } }),
    ]);
    if (!material || material.status !== 'enabled') throw new NotFoundException('资料已下架');
    if (!user || user.status !== 'active') throw new ForbiddenException('账号状态异常');
    if (user.downloadDisabled) throw new ForbiddenException('下载功能已被管理员冻结，请联系客服');

    const ctx = buildUserContext(user);
    if (!ctx.permissions.includes(P.MATERIAL_DOWNLOAD)) throw new ForbiddenException('VIP 已过期或未开通，无法下载');

    const [prepared, pointsConfig] = await Promise.all([this.quota.prepare(ctx), this.points.getConfig()]);
    let charged = 0;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.downloadToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date(), ip: ip || null },
      });
      if (claimed.count === 0) throw new BadRequestException('下载链接已使用，请重新发起下载');

      // 与令牌核销放在同一事务：额度/积分不足时令牌不消耗，也不会重复扣
      await this.quota.consumeInTx(tx, record.userId, prepared);
      const pay = await this.points.chargeInTx(tx, record.userId, material, pointsConfig, ctx.isVip);
      charged = pay.cost;

      await tx.downloadLog.create({
        data: { userId: record.userId, materialId: record.materialId, pointCost: pay.cost, ip: ip || null },
      });
      await tx.material.update({ where: { id: material.id }, data: { downloadCount: { increment: 1 } } });
    });

    // 风险检测失败不能影响用户下载
    this.quota.detectRisk(record.userId, ctx).catch(() => undefined);

    const absPath = this.storage.readMaterial(material.fileKey);
    return {
      absPath,
      fileKey: material.fileKey,
      fileName: safeDownloadName(material.code, material.title, material.ext),
      contentType: CONTENT_TYPES[material.ext] || 'application/octet-stream',
      disposition: contentDisposition(safeDownloadName(material.code, material.title, material.ext)),
      accelUri: this.storage.accelUri(material.fileKey),
      pointCost: charged,
    };
  }

  /** 按需生成预览：后台调用本机渲染脚本（LibreOffice 优先，PowerPoint 回退） */
  async requestPreview(code: string, user?: AuthUser) {
    // 后台可关闭普通会员手动触发，避免多人并发转换把服务器内存打满
    const all: any = await this.settings.getAll();
    if (all.features?.manualPreview === false && !user?.isSuperAdmin) {
      throw new ForbiddenException('预览图由管理员统一生成，请稍后再来查看');
    }
    const m = await this.prisma.material.findUnique({
      where: { code },
      include: { pages: { take: 1, select: { pageNo: true } } },
    });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');
    if (m.ext === '.doc' || m.ext === '.docx') {
      throw new BadRequestException('Word 文档的预览图由导入流水线生成，请在服务器执行 scripts/import-word-docs.py 重试');
    }
    if (m.pages.length > 0) return { queued: false, reason: 'ready', message: '预览图已就绪，请刷新页面' };
    if (previewJobs.has(code)) return { queued: false, reason: 'running', message: '预览图正在生成，请稍后刷新' };

    const root = projectRoot();
    const script = path.join(root, 'scripts', 'export-previews.py');
    const progress = previewProgressFile(code);
    try {
      fs.rmSync(progress, { force: true });
    } catch {
      /* ignore */
    }
    const python = envString('PYTHON_BIN', 'python');
    const child = spawn(
      python,
      [script, '--codes', code, '--max-pages', '200', '--progress-file', progress],
      {
        cwd: root,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      },
    );
    child.on('error', (e) => {
      previewJobs.delete(code);
      try {
        fs.writeFileSync(
          progress,
          JSON.stringify({
            stage: 'error',
            progress: 0,
            done: 0,
            total: 0,
            error: `预览进程启动失败：${e.message}`,
            updatedAt: Date.now(),
          }),
        );
      } catch {
        /* ignore */
      }
    });
    child.on('exit', () => previewJobs.delete(code));
    child.unref();
    previewJobs.set(code, Date.now());
    return { queued: true, reason: 'queued', message: '已提交后台生成，预计 30–120 秒完成' };
  }

  /** 查询预览生成进度：给前端进度条轮询，不依赖刷新详情页 */
  async previewStatus(code: string) {
    const m = await this.prisma.material.findUnique({
      where: { code },
      select: { code: true, ext: true, pageCount: true, _count: { select: { pages: true } } },
    });
    if (!m) throw new NotFoundException('资料不存在或已下架');
    const pages = m._count.pages;
    let progress: any = null;
    try {
      progress = JSON.parse(fs.readFileSync(previewProgressFile(code), 'utf8'));
    } catch {
      progress = null;
    }
    const fresh = progress && Date.now() - Number(progress.updatedAt || 0) < 30 * 60 * 1000;

    if (pages > 0) {
      return {
        status: 'done',
        progress: 100,
        done: pages,
        total: m.pageCount || pages,
        message: `预览图已生成，共 ${pages} 页`,
      };
    }
    if (fresh && progress.stage === 'error') {
      return {
        status: 'failed',
        progress: 0,
        done: 0,
        total: m.pageCount || 0,
        message: progress.error || '预览生成失败，请重新生成',
      };
    }
    if (previewJobs.has(code) || (fresh && progress.stage !== 'done')) {
      return {
        status: 'running',
        progress: fresh ? Number(progress.progress) || 5 : 5,
        done: fresh ? Number(progress.done) || 0 : 0,
        total: (fresh && Number(progress.total)) || m.pageCount || 0,
        stage: fresh ? progress.stage : 'queued',
        message: '正在生成预览图',
      };
    }
    return {
      status: 'idle',
      progress: 0,
      done: 0,
      total: m.pageCount || 0,
      message: '尚未生成预览图',
    };
  }

  async toggleFavorite(code: string, user: AuthUser) {
    const m = await this.prisma.material.findUnique({ where: { code } });
    if (!m || m.status !== 'enabled') throw new NotFoundException('资料不存在或已下架');
    const existing = await this.prisma.favorite.findUnique({
      where: { userId_materialId: { userId: user.id, materialId: m.id } },
    });
    if (existing) {
      await this.prisma.favorite.delete({ where: { id: existing.id } });
      return { favorited: false };
    }
    await this.prisma.favorite.create({ data: { userId: user.id, materialId: m.id } });
    return { favorited: true };
  }

  async myFavorites(user: AuthUser) {
    const rows = await this.prisma.favorite.findMany({
      where: { userId: user.id, material: { status: 'enabled' } },
      orderBy: { createdAt: 'desc' },
      include: { material: { include: { category: true } } },
      take: 100,
    });
    return rows.map((r) => this.mapItem(r.material, user));
  }

  async myDownloads(user: AuthUser) {
    const rows = await this.prisma.downloadLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { material: true },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.material.code,
      title: r.material.title,
      ext: r.material.ext,
      createdAt: r.createdAt,
      fileSize: r.material.fileSize,
      pointCost: r.pointCost,
    }));
  }

  async myDownloadQuota(user: AuthUser) {
    return this.quota.getSummary(user);
  }
}
