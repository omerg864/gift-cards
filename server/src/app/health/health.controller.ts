import {
  Controller,
  Get,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { HealthService } from './health.service';
import { VisitorThrottlerGuard } from './visitor-throttler.guard';

/** Open to everyone, so it never says what is wrong. */
@Controller('api/health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @UseGuards(VisitorThrottlerGuard)
  async getHealth(): Promise<{ status: string }> {
    if (!(await this.healthService.isUp())) {
      throw new ServiceUnavailableException({ status: 'unavailable' });
    }
    return { status: 'ok' };
  }
}
