import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/decorators';
import { P } from '../../common/permissions';
import { PointsService } from './points.service';

@Controller('me')
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get('points')
  @RequirePermissions(P.DOWNLOAD_HISTORY)
  account(@CurrentUser() user: AuthUser) {
    return this.points.getAccount(user.id);
  }

  @Post('check-in')
  @HttpCode(200)
  @RequirePermissions(P.DOWNLOAD_HISTORY)
  checkIn(@CurrentUser() user: AuthUser) {
    return this.points.checkIn(user.id);
  }
}
