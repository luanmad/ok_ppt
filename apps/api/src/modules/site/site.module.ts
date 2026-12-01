import { Module } from '@nestjs/common';
import { MaterialsModule } from '../materials/materials.module';
import { SiteController } from './site.controller';

@Module({
  imports: [MaterialsModule],
  controllers: [SiteController],
})
export class SiteModule {}
