import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators';
import { AuthUser } from '../../common/decorators';
import { P } from '../../common/permissions';
import { MaterialsService } from '../materials/materials.service';

@Controller()
export class UserCenterController {
  constructor(private readonly materials: MaterialsService) {}

  @Get('favorites')
  @RequirePermissions(P.FAVORITE_MANAGE)
  favorites(@CurrentUser() user: AuthUser) {
    return this.materials.myFavorites(user);
  }

  @Get('me/downloads')
  @RequirePermissions(P.DOWNLOAD_HISTORY)
  downloads(@CurrentUser() user: AuthUser) {
    return this.materials.myDownloads(user);
  }

  @Get('me/download-quota')
  @RequirePermissions(P.DOWNLOAD_HISTORY)
  quota(@CurrentUser() user: AuthUser) {
    return this.materials.myDownloadQuota(user);
  }
}
