import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

/** 全局 JWT 模块（签名/校验时按需传入 secret） */
@Global()
@Module({
  imports: [JwtModule.register({})],
  exports: [JwtModule],
})
export class SecurityModule {}
