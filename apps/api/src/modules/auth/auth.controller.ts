import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getIp } from '../../common/utils';
import { CurrentUser, Public } from '../../common/decorators';
import { AuthService, REFRESH_COOKIE } from './auth.service';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  ResetPasswordRequestDto,
  SendEmailCodeDto,
} from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('captcha')
  captcha() {
    return this.auth.captchaCode();
  }

  @Public()
  @Post('email-code')
  @HttpCode(200)
  sendEmailCode(@Body() dto: SendEmailCodeDto, @Req() req: Request) {
    return this.auth.sendEmailCode(dto, getIp(req));
  }

  @Public()
  @Post('register')
  @HttpCode(200)
  register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.register(dto, getIp(req), res);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(dto, getIp(req), res);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = (req as any).cookies?.[REFRESH_COOKIE];
    return this.auth.refresh(token, res);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    return this.auth.logout(res);
  }

  @Public()
  @Post('password/request')
  @HttpCode(200)
  requestReset(@Body() dto: ResetPasswordRequestDto, @Req() req: Request) {
    return this.auth.requestReset(dto, getIp(req));
  }

  @Public()
  @Post('password/reset')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Get('me')
  me(@CurrentUser() user: any) {
    return this.auth.me(user);
  }

  /** 登录后自助改密；初始密码未修改前仅本接口与 /me、/logout 可用 */
  @Post('change-password')
  @HttpCode(200)
  changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: any) {
    return this.auth.changePassword(user.id, dto.currentPassword, dto.password);
  }

  /** 微信 / QQ 登录为二期能力（P4），一期仅保留入口开关位 */
  @Public()
  @Get('oauth/:provider/start')
  oauthStart(): never {
    throw new HttpException('微信 / QQ 登录为二期能力，当前版本暂未开放，请使用邮箱或手机号登录', HttpStatus.NOT_IMPLEMENTED);
  }
}
