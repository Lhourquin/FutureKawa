import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { RequestHandler } from 'express';
import { AppModule } from './app.module';
import { BrazilApiTokenGuard } from './brazil-api-token.guard';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('FutureKawa Back Brazil')
    .setDescription('API REST du nœud pays Brésil : lots, mesures IoT et alertes.')
    .setVersion('1.0.0')
    .build();

  // Swagger is registered on Express directly, outside the Nest global guard.
  const tokenGuard = app.get(BrazilApiTokenGuard);
  const protectDocs: RequestHandler = (req, res, next) => {
    if (!tokenGuard.isAuthorized(req.headers.authorization)) {
      res.status(401).end();
      return;
    }
    next();
  };
  app.use(['/api/docs', '/api/docs-json', '/api/docs-yaml'], protectDocs);

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'FutureKawa Brazil API Docs',
  });

  await app.listen(process.env.PORT ?? 3001, process.env.HOST || '127.0.0.1');
}
bootstrap();
