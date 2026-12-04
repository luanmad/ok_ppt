import { Module } from '@nestjs/common';
import { MaterialsModule } from '../materials/materials.module';
import { MessagesModule } from '../messages/messages.module';
import { PointsModule } from '../points/points.module';
import { AdminFeedbackController } from './admin-feedback.controller';
import { AdminMaterialsController } from './admin-materials.controller';
import { AdminMaterialsService } from './admin-materials.service';
import { AdminMetaController } from './admin-meta.controller';
import { AdminNotificationsController } from './admin-notifications.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AuditService } from './audit.service';

@Module({
  imports: [MaterialsModule, PointsModule, MessagesModule],
  controllers: [
    AdminUsersController,
    AdminMaterialsController,
    AdminMetaController,
    AdminFeedbackController,
    AdminNotificationsController,
  ],
  providers: [AdminUsersService, AdminMaterialsService, AuditService],
  exports: [AuditService],
})
export class AdminModule {}
