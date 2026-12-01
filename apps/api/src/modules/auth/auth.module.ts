import { Module } from '@nestjs/common';
import { SecurityServicesModule } from '../security/security.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

import { PointsModule } from '../points/points.module';

@Module({
  imports: [SecurityServicesModule, PointsModule],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
