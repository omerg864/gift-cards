import type { NestApplicationOptions } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';
import { AppModule } from './app.module';
import { steadyReply } from './app/auth/steady-reply';
import { startAuth } from './app/auth/vidar';
import type { Configuration } from './config/configuration';

/** Sets up the whole app. The order matters. */
export async function createApp(
  options: NestApplicationOptions = {},
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
    ...options,
    bodyParser: false,
  });
  const config = app.get<ConfigService<Configuration, true>>(ConfigService);

  app.enableCors({ origin: config.get('CLIENT_URL', { infer: true }) });
  // These two read the request themselves, so they go before the body parsers.
  app.use(steadyReply);
  app.use(startAuth(app));
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });
  app.useGlobalPipes(new ZodValidationPipe());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Gift Cards API')
      .setDescription('The Gift Cards API description')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('User')
      .addTag('Card')
      .addTag('Supplier')
      .addTag('Settings')
      .build(),
  );
  SwaggerModule.setup('api/docs', app, document);
  return app;
}
