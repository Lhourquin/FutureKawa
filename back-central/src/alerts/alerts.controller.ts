import { Controller, Get, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CountryPrincipal } from '../auth/country-access.policy';
import { AlertDto } from './dto/alert.dto';
import { AlertsService } from './alerts.service';

@ApiTags('Alertes')
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get()
  @ApiOperation({
    summary: 'Lister les alertes actives',
    description:
      'Retourne les alertes detectees par le siege: conditions hors plage ou stockage superieur a 365 jours. Cet endpoint sert a prioriser les actions de supervision et de traitement des risques.',
  })
  @ApiOkResponse({
    description: 'Alertes des nœuds pays autorisés pour le compte courant.',
    type: AlertDto,
    isArray: true,
  })
  getAlerts(@Req() request: { user?: CountryPrincipal }): Promise<AlertDto[]> {
    return this.alertsService.getAlerts(request.user);
  }
}
