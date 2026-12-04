import { Controller, Get } from '@nestjs/common';
import { PublicHealth } from '../brazil-api-token.guard';
import { HealthDto } from './dto/health.dto';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @PublicHealth(true)
  getHealth(): HealthDto {
    return this.healthService.getHealth();
  }
}
