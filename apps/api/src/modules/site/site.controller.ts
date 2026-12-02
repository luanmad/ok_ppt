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
    const [settings, categories, materialCount, downloadSum, searchRank] = await Promise.all([
      this.settings.getPublic(),
      this.materials.categories(),
      this.prisma.material.count({ where: { status: 'enabled' } }),
      this.prisma.material.aggregate({ where: { status: 'enabled' }, _sum: { downloadCount: true } }),
      this.prisma.searchLog.groupBy({
        by: ['keyword'],
        _count: { keyword: true },
        orderBy: [{ _count: { keyword: 'desc' } }, { keyword: 'asc' }],
        take: 10,
      }),
    ]);
    // 热门搜索：真实搜索次数降序取 Top10；冷启动不足 10 个时用固定词补齐
    const fallbackHotKeywords = ['环境工程', '学前教育', '计算机', '护理学', '会计学', '土木工程', '临床医学', '汉语言', '市场营销', '英语'];
    const hotKeywords = Array.from(new Set([
      ...searchRank.map((row) => row.keyword),
      ...fallbackHotKeywords,
    ])).slice(0, 10);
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
