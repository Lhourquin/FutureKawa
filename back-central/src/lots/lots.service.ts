import { BadGatewayException, Injectable } from '@nestjs/common';
import { LotDetailDto } from './dto/lot-detail.dto';
import { MeasurementHistoryItemDto } from './dto/measurement-history-item.dto';
import { BrazilBackendClient } from '../shared/clients/brazil-backend.client';
import { CountryCode } from '../shared/enums/country-code.enum';

@Injectable()
export class LotsService {
  constructor(private readonly brazilBackendClient: BrazilBackendClient) {}

  async getLotDetail(countryCode: CountryCode, lotId: string): Promise<LotDetailDto> {
    return this.getClient(countryCode).getLotDetail(lotId);
  }

  async getMeasurements(
    countryCode: CountryCode,
    lotId: string,
  ): Promise<MeasurementHistoryItemDto[]> {
    return this.getClient(countryCode).getMeasurements(lotId);
  }

  private getClient(countryCode: CountryCode): BrazilBackendClient {
    if (countryCode === CountryCode.BR) return this.brazilBackendClient;
    throw new BadGatewayException(`Country backend ${countryCode} is not available yet`);
  }
}
