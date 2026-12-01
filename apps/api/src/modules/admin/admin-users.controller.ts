import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators';
import { P } from '../../common/permissions';
import { getIp } from '../../common/utils';
import { AdminAdjustPointsDto, AdminCreateUserDto, AdminHandleRiskDto, AdminRiskAlertListDto, AdminSetPasswordDto, AdminUpdateUserDto, AdminUserListDto } from './admin.dto';
import { AdminUsersService } from './admin-users.service';

@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @RequirePermissions(P.ADMIN_USER_VIEW)
  list(@Query() query: AdminUserListDto) {
    return this.users.list(query);
  }

  @Get('risk-alerts')
  @RequirePermissions(P.ADMIN_USER_VIEW)
  riskAlerts(@Query() query: AdminRiskAlertListDto) {
    return this.users.riskAlerts(query);
  }

  @Patch('risk-alerts/:id')
  @RequirePermissions(P.ADMIN_USER_UPDATE)
  handleRiskAlert(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminHandleRiskDto,
    @Req() req: Request,
  ) {
    const adminId = (req as any).user.id;
    return this.users.handleRiskAlert(id, dto, adminId, getIp(req));
  }

  @Get(':id')
  @RequirePermissions(P.ADMIN_USER_VIEW)
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.users.findOne(id);
  }

  @Post()
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_USER_UPDATE)
  create(@Body() dto: AdminCreateUserDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.users.create(dto, adminId, getIp(req));
  }

  @Patch(':id')
  @RequirePermissions(P.ADMIN_USER_UPDATE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminUpdateUserDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.users.update(id, dto, adminId, getIp(req));
  }

  @Post(':id/password')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_USER_UPDATE)
  setPassword(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminSetPasswordDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.users.setPassword(id, dto.password, adminId, getIp(req));
  }

  @Post(':id/points')
  @HttpCode(200)
  @RequirePermissions(P.ADMIN_USER_UPDATE)
  adjustPoints(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminAdjustPointsDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    return this.users.adjustPoints(id, dto, adminId, getIp(req));
  }
}
