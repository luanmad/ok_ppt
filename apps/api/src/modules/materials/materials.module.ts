import { Module } from '@nestjs/common';
import { DownloadController, MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';
import { DownloadQuotaService } from './download-quota.service';
import { UserCenterController } from './user-center.controller';

import { PointsModule } from '../points/points.module';

@Module({
  imports: [PointsModule],
  controllers: [MaterialsController, DownloadController, UserCenterController],
  providers: [MaterialsService, DownloadQuotaService],
  exports: [MaterialsService, DownloadQuotaService],
})
export class MaterialsModule {}
