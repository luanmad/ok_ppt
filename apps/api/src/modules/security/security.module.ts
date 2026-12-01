import { Global, Module } from '@nestjs/common';
import { CaptchaService } from './captcha.service';
import { MailService } from './mail.service';
import { RateLimitService } from './rate-limit.service';
import { VerificationService } from './verification.service';

@Global()
@Module({
  providers: [CaptchaService, MailService, RateLimitService, VerificationService],
  exports: [CaptchaService, MailService, RateLimitService, VerificationService],
})
export class SecurityServicesModule {}
