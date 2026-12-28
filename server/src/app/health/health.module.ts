import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  // Only the health route uses this limit: 60 requests a minute per visitor.
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
