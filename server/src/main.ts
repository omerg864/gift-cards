// Looks unused, but hosts such as Vercel only accept a main file that imports NestJS itself.
import '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { createApp } from './create-app';

async function bootstrap() {
  const app = await createApp();
  const port = app.get(ConfigService).get<number>('PORT') || 3000;
  await app.listen(port);
  console.log(`Server running on port ${port}`);
}
bootstrap().catch((error: Error) => {
  console.error(error);
  process.exit(1);
});
