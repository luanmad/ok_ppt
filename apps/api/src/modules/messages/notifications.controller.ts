import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { NotificationListDto } from './messages.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Query() query: NotificationListDto, @Req() req: Request) {
    return this.notifications.list((req as any).user.id, query);
  }

  @Get('unread-count')
  unread(@Req() req: Request) {
    return this.notifications.unreadCount((req as any).user.id);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@Req() req: Request) {
    return this.notifications.markAllRead((req as any).user.id);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.notifications.markRead((req as any).user.id, id);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.notifications.remove((req as any).user.id, id);
  }
}
