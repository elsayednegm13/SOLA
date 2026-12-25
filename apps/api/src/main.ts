import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { parseAllowedCorsOrigins } from './common/http/cors.util';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  if (process.env.NODE_ENV === 'production') {
    // Fail fast instead of silently falling back to localhost/dev defaults.
    const required = [
      'DATABASE_URL',
      'REDIS_URL',
      'S3_ENDPOINT',
      'S3_ACCESS_KEY',
      'S3_SECRET_KEY',
    ];
    const missing = required.filter((name) => !process.env[name]?.trim());
    if (missing.length > 0) {
      throw new Error(`Missing required production env vars: ${missing.join(', ')}`);
    }
    if (process.env.ENABLE_DEV_OTP_RESPONSE === 'true') {
      logger.warn(
        'ENABLE_DEV_OTP_RESPONSE=true: staging trial mode, OTP codes are returned in API responses. Disable before real production.'
      );
    }
  }

  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();

  app.use(helmet());
  app.setGlobalPrefix('api/v1');

  const corsOrigins = parseAllowedCorsOrigins();

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (corsOrigins.length > 0) {
        callback(null, corsOrigins.includes(origin));
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  const enableSwagger =
    process.env.ENABLE_SWAGGER === 'true' || process.env.NODE_ENV !== 'production';

  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Sola Platform API')
      .setDescription('Core REST API for the Sola Islamic Marriage Platform')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT || 8000);
  await app.listen(port, '0.0.0.0');
  logger.log(`Sola API listening on 0.0.0.0:${port} (prefix: /api/v1)`);
}

bootstrap();
