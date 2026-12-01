import fs from 'fs';
import path from 'path';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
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
import { AdminMaterialsService } from './admin-materials.service';
import { MaterialsService } from '../materials/materials.service';
import { AdminMaterialListDto, AdminUpdateMaterialDto, AdminUploadMaterialDto } from './admin.dto';

// 临时目录按请求时读取环境变量，避免依赖注入时序
const multerStorage = () => {
  const multer = require('multer');
  return multer.diskStorage({
    destination: (_req: any, _file: any, cb: any) => {
      const dir = path.resolve(process.cwd(), envString('TMP_ROOT', '../../data/tmp'));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: any, file: any, cb: any) => {
      const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
      cb(null, `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
    },
  });
};

@Controller('admin/materials')
export class AdminMaterialsController {
  constructor(
    private readonly materials: AdminMaterialsService,
    private readonly previews: MaterialsService,
  ) {}

  @Get()
  @RequirePermissions(P.ADMIN_MATERIAL_VIEW)
  list(@Query() query: AdminMaterialListDto) {
    return this.materials.list(query);
  }

  @Post('upload')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_MATERIAL_UPDATE)
  @UseInterceptors(FileInterceptor('file', { storage: multerStorage(), limits: { fileSize: 100 * 1024 * 1024 } }))
  upload(@UploadedFile() file: any, @Body() dto: AdminUploadMaterialDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.materials.upload(file, dto, adminId, getIp(req));
  }

  @Post(':code/previews')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_MATERIAL_UPDATE)
  generatePreviews(@Param('code') code: string) {
    return this.previews.requestPreview(code.toUpperCase());
  }

  @Patch(':code')
  @RequirePermissions(P.ADMIN_MATERIAL_UPDATE)
  update(@Param('code') code: string, @Body() dto: AdminUpdateMaterialDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.materials.update(code.toUpperCase(), dto, adminId, getIp(req));
  }
}
