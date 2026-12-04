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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { envString } from '../../config/config';
import { CreateFeedbackDto, MyFeedbackListDto } from './messages.dto';
import { FeedbackService } from './feedback.service';

const feedbackStorage = () => {
  const multer = require('multer');
  return multer.diskStorage({
    destination: (_req: any, _file: any, cb: any) => {
      const dir = path.resolve(process.cwd(), envString('TMP_ROOT', '../../data/tmp'));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: any, file: any, cb: any) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `feedback-${Date.now()}-${Math.random().toString(16).slice(2, 8)}${ext}`);
    },
  });
};

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { storage: feedbackStorage(), limits: { fileSize: 5 * 1024 * 1024 } }))
  create(@UploadedFile() file: any, @Body() dto: CreateFeedbackDto, @Req() req: Request) {
    return this.feedback.create((req as any).user.id, dto, file);
  }

  @Get('mine')
  mine(@Query() query: MyFeedbackListDto, @Req() req: Request) {
    return this.feedback.mine((req as any).user.id, query);
  }

  @Get(':id/image')
  async image(@Param('id', ParseIntPipe) id: number, @Req() req: Request, @Res() res: Response) {
    const abs = await this.feedback.image((req as any).user, id);
    const mime = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    // 直接用 Express 发送，避免全局响应拦截器把文件流包成 JSON
    res.sendFile(abs);
  }
}
