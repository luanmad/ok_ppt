import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { MaterialsService } from '../materials/materials.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';

@Controller('site')
export class SiteController {
  constructor(
    private readonly settings: SettingsService,
    private readonly materials: MaterialsService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Public()
  @Get()
  async site() {
    const [settings, categories, materialCount, downloadSum] = await Promise.all([
      this.settings.getPublic(),
      this.materials.categories(),
      this.prisma.material.count({ where: { status: 'enabled' } }),
      this.prisma.material.aggregate({ where: { status: 'enabled' }, _sum: { downloadCount: true } }),
    ]);
    const hotKeywords = categories
      .filter((c) => c.parentId !== null && c.count > 0)
      .sort((a, b) => b.count - a.count || a.id - b.id)
      .slice(0, 6)
      .map((c) => c.name.replace(/专业$/, ''));
    return {
      settings,
      categories,
      stats: {
        materialCount,
        categoryCount: categories.filter((c) => c.count > 0).length,
        downloadCount: downloadSum._sum.downloadCount || 0,
      },
      hotKeywords,
    };
  }

  /** 站点 Logo 公开读取（后台上传的版本） */
  @Public()
  @Get('brand/:name')
  brand(@Param('name') name: string, @Res() res: Response) {
    const abs = this.storage.readBrand(name);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(abs);
  }
}
