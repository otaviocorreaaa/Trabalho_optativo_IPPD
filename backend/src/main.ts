import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Libera o acesso do frontend, que roda em outra origem
  // (por exemplo, o Live Server em http://127.0.0.1:5500).
  app.enableCors();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
