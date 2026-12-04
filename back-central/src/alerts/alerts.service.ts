import { ForbiddenException, Injectable } from '@nestjs/common';
import { getCountryScope } from '../auth/country-access.policy';
import type { CountryPrincipal } from '../auth/country-access.policy';
import { AlertDto } from './dto/alert.dto';
import { BrazilBackendClient } from '../shared/clients/brazil-backend.client';
import { CountryCatalogService } from '../shared/services/country-catalog.service';
import { CountryCode } from '../shared/enums/country-code.enum';

@Injectable()
export class AlertsService {
  constructor(
    private readonly countryCatalogService: CountryCatalogService,
    private readonly brazilBackendClient: BrazilBackendClient,
  ) {}

  async getAlerts(user?: CountryPrincipal): Promise<AlertDto[]> {
    const scope = getCountryScope(user);
    if (scope === null) throw new ForbiddenException('Périmètre pays invalide');
    if (scope !== 'all' && scope !== CountryCode.BR) return [];

    const remoteBrazilAlerts = await this.brazilBackendClient.getAlerts();
    const brazilCountry = this.countryCatalogService.getByCode(CountryCode.BR);
    const normalizedBrazilAlerts = remoteBrazilAlerts.map((alert) => ({
      ...alert,
      countryCode: brazilCountry?.code ?? CountryCode.BR,
      countryName: brazilCountry?.name ?? 'Bresil',
    }));

    return normalizedBrazilAlerts.sort((left, right) =>
      right.detectedAt.localeCompare(left.detectedAt),
    );
  }
}
