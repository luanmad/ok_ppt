import fs from 'fs';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { AuthUser } from '../../common/decorators';
import { P } from '../../common/permissions';
import { getIp } from '../../common/utils';
import { envBool } from '../../config/config';
import { StorageService } from '../storage/storage.service';
import { MaterialsService } from './materials.service';
import { BulkDownloadDto, ListMaterialsDto } from './materials.dto';

@Controller('materials')
export class MaterialsController {
  constructor(
    private readonly materials: MaterialsService,
    private readonly storage: StorageService,
  ) {}

  @Public()
  @Get()
  list(@Query() query: ListMaterialsDto, @CurrentUser() user?: AuthUser) {
    return this.materials.list(query as any, user);
  }

  /** 公开记录搜索词；仅显式提交搜索时由前端调用，用于热门搜索 Top10 */
  @Public()
  @Post('search-log')
  @HttpCode(200)
  logSearch(
    @Body() body: { keyword?: string },
    @CurrentUser() user?: AuthUser,
    @Req() req?: Request,
  ) {
    return this.materials.logSearch(body?.keyword || '', user, req ? getIp(req) : undefined);
  }

  @Public()
  @Get(':code')
  detail(@Param('code') code: string, @CurrentUser() user?: AuthUser) {
    return this.materials.detail(code.toUpperCase(), user);
  }

  /** 公开封面（第 1 页），游客可见；逐页预览仍需登录 */
  @Public()
  @Get(':code/cover')
  async cover(@Param('code') code: string, @Req() req: Request, @Res() res: Response) {
    const result = await this.materials.cover(code.toUpperCase(), getIp(req));
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (envBool('ACCEL_REDIRECT', false)) {
      res.setHeader('X-Accel-Redirect', this.storage.accelPreviewUri(result.imageKey));
      res.end();
      return;
    }
    res.sendFile(result.absPath);
  }

  /** 分页预览图：登录 + 普通会员权限；Cookie 或 Bearer 均可 */
  @Get(':code/pages/:pageNo')
  @RequirePermissions(P.MATERIAL_PREVIEW)
  async page(
    @Param('code') code: string,
    @Param('pageNo', ParseIntPipe) pageNo: number,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const result = await this.materials.page(code.toUpperCase(), pageNo, user, getIp(req));
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (envBool('ACCEL_REDIRECT', false)) {
      res.setHeader('X-Accel-Redirect', this.storage.accelPreviewUri(result.imageKey));
      res.end();
      return;
    }
    res.sendFile(result.absPath);
  }

  @Post(':code/preview-request')
  @HttpCode(200)
  @RequirePermissions(P.MATERIAL_PREVIEW)
  requestPreview(@Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.materials.requestPreview(code.toUpperCase(), user);
  }

  @Get(':code/preview-status')
  @RequirePermissions(P.MATERIAL_PREVIEW)
  previewStatus(@Param('code') code: string) {
    return this.materials.previewStatus(code.toUpperCase());
  }

  @Post(':code/download')
  @HttpCode(200)
  @RequirePermissions(P.MATERIAL_DOWNLOAD)
  createTicket(@Param('code') code: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.materials.createDownloadTicket(code.toUpperCase(), user, getIp(req));
  }

  @Post('bulk-download')
  @HttpCode(200)
  @RequirePermissions(P.MATERIAL_DOWNLOAD_BULK)
  bulk(@Body() dto: BulkDownloadDto, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.materials.createBulkTickets(dto.codes, user, getIp(req));
  }

  @Post(':code/favorite')
  @HttpCode(200)
  @RequirePermissions(P.FAVORITE_MANAGE)
  favorite(@Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.materials.toggleFavorite(code.toUpperCase(), user);
  }
}

/** 一次性下载令牌兑换（令牌绑定用户 + 资料，5 分钟、单次有效） */
@Controller('download')
export class DownloadController {
  constructor(private readonly materials: MaterialsService) {}

  @Public()
  @Get(':token')
  async download(@Param('token') token: string, @Req() req: Request, @Res() res: Response) {
    const file = await this.materials.redeem(token, getIp(req));
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', file.disposition);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (envBool('ACCEL_REDIRECT', false)) {
      // 后端完成全部鉴权后，才把内部转发地址交给 Nginx；浏览器看不到真实路径
      res.setHeader('X-Accel-Redirect', file.accelUri);
      res.end();
      return;
    }
    // 本地开发态：无 Nginx，直接流式下发
    fs.createReadStream(file.absPath).pipe(res);
  }
}
