import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators';
import { P } from '../../common/permissions';
import { getIp } from '../../common/utils';
import { FeedbackService } from '../messages/feedback.service';
import { AdminFeedbackListDto, AdminHandleFeedbackDto } from '../messages/messages.dto';
import { AuditService } from './audit.service';

@Controller('admin/feedback')
@RequirePermissions(P.ADMIN_FEEDBACK)
export class AdminFeedbackController {
  constructor(
    private readonly feedback: FeedbackService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query() query: AdminFeedbackListDto) {
    return this.feedback.adminList(query);
  }

  @Get('summary')
  summary() {
    return this.feedback.summary();
  }

  @Patch(':id')
  async handle(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminHandleFeedbackDto,
    @Req() req: Request,
  ) {
    const adminId = (req as any).user.id;
    const updated = await this.feedback.handle(id, dto, adminId);
    await this.audit.log({
      adminId,
      action: 'feedback:handle',
      target: `feedback#${id}`,
      detail: { status: updated.status, replied: !!dto.reply, note: dto.adminNote },
      ip: getIp(req),
    });
    return updated;
  }
}
