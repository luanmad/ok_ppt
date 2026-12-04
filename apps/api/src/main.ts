import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { TransformInterceptor } from './common/transform.interceptor';
import { envNumber, envString, envList } from './config/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });

  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.enableCors({ origin: envList('APP_ORIGINS'), credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  const port = envNumber('PORT', 3000);
  const host = envString('HOST', '0.0.0.0');
  await app.listen(port, host);
  Logger.log(`API 已启动：http://${host}:${port}/api  (存储模式 ${envString('STORAGE_MODE', 'reference')})`, 'Bootstrap');
}

bootstrap();
