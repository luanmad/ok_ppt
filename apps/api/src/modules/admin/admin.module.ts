import { Module } from '@nestjs/common';
import { MaterialsModule } from '../materials/materials.module';
import { PointsModule } from '../points/points.module';
import { AdminMaterialsController } from './admin-materials.controller';
import { AdminMaterialsService } from './admin-materials.service';
import { AdminMetaController } from './admin-meta.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AuditService } from './audit.service';

@Module({
  imports: [MaterialsModule, PointsModule],
  controllers: [AdminUsersController, AdminMaterialsController, AdminMetaController],
  providers: [AdminUsersService, AdminMaterialsService, AuditService],
  exports: [AuditService],
})
export class AdminModule {}
