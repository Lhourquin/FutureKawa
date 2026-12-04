import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertDto } from '../../alerts/dto/alert.dto';
import { CountryCode } from '../enums/country-code.enum';
import { LotDetailDto } from '../../lots/dto/lot-detail.dto';
import { MeasurementHistoryItemDto } from '../../lots/dto/measurement-history-item.dto';
import { LotSummaryDto } from '../../countries/dto/lot-summary.dto';

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

const CACHE_TTL_MS = 30_000;
const MAX_STALE_AGE_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_RETRIES = 1;

// CountryClient (implémentation HTTP Brésil).
// Lectures : cache frais 30 s, timeout 5 s, 1 retry et repli sur panne uniquement.
@Injectable()
export class BrazilBackendClient {
  private readonly logger = new Logger(BrazilBackendClient.name);
  private readonly baseUrl: string;
  private readonly authorization: string;
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private cacheRevision = 0;

  constructor(config: ConfigService) {
    const token = config.get<string>('BRAZIL_API_TOKEN');
    if (!token || token.length < 32 || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) {
      throw new Error(
        'BRAZIL_API_TOKEN must be a Bearer token of at least 32 characters',
      );
    }
    this.authorization = `Bearer ${token}`;
    this.baseUrl = (
      config.get<string>('BRAZIL_API_BASE_URL') ?? 'http://127.0.0.1:3001/api'
    ).replace(/\/+$/, '');
  }

  async getLots(): Promise<LotSummaryDto[]> {
    return this.fetchWithCache<LotSummaryDto[]>('/lots');
  }

  async getLotDetail(lotId: string): Promise<LotDetailDto> {
    const lot = await this.fetchWithCache<{
      id: string; reference: string; warehouseId: string; warehouseName: string;
      countryCode: 'BR'; productName: string; producer: string;
      harvestDate: string; storedAt: string; storageDays: number; quantityKg: number;
      latestTemperatureC: number | null; latestHumidityPercent: number | null;
      latestMeasuredAt: string | null; conditionsInRange: boolean | null;
    }>(this.lotPath(lotId));

    return {
      id: lot.id,
      reference: lot.reference,
      countryCode: CountryCode.BR,
      countryName: 'Bresil',
      productName: lot.productName,
      producer: lot.producer,
      harvestDate: lot.harvestDate,
      storedAt: lot.storedAt,
      storageDays: lot.storageDays,
      quantityKg: lot.quantityKg,
      latestTemperatureC: lot.latestTemperatureC,
      latestHumidityPercent: lot.latestHumidityPercent,
      latestMeasuredAt: lot.latestMeasuredAt,
      conditionsInRange: lot.conditionsInRange,
    };
  }

  async getMeasurements(lotId: string): Promise<MeasurementHistoryItemDto[]> {
    return this.fetchWithCache<MeasurementHistoryItemDto[]>(`${this.lotPath(lotId)}/measurements`);
  }

  async getAlerts(): Promise<AlertDto[]> {
    return this.fetchWithCache<AlertDto[]>('/alerts');
  }

  async getWarehouses(): Promise<unknown[]> {
    return this.fetchWithCache<unknown[]>('/lots/warehouses');
  }

  async createLot(data: unknown): Promise<LotDetailDto> {
    return this.writeLot<LotDetailDto>('POST', '/lots', data);
  }

  async updateLot(lotId: string, data: unknown): Promise<LotDetailDto> {
    return this.writeLot<LotDetailDto>('PATCH', this.lotPath(lotId), data);
  }

  async deleteLot(lotId: string): Promise<void> {
    await this.writeLot<void>('DELETE', this.lotPath(lotId));
  }

  private lotPath(lotId: string): string {
    // `warehouses` is a sibling static route, not a lot ID.
    if (
      !lotId ||
      lotId.length > 128 ||
      /[^A-Za-z0-9_-]/u.test(lotId) ||
      lotId.toLowerCase() === 'warehouses'
    ) {
      throw new BadRequestException('Identifiant de lot invalide');
    }
    return `/lots/${encodeURIComponent(lotId)}`;
  }

  private async writeLot<T>(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    try {
      const data = await this.fetchJson<T>(path, { method, body });
      this.invalidateLotsCache(path);
      return data;
    } catch (err) {
      if (err instanceof NotFoundException) this.invalidateLotsCache(path);
      throw err;
    }
  }

  private invalidateLotsCache(path: string): void {
    this.cacheRevision++;
    this.cache.delete('/lots');
    this.cache.delete('/lots/warehouses');
    this.cache.delete('/alerts');
    if (path !== '/lots') {
      this.cache.delete(path);
      this.cache.delete(`${path}/measurements`);
    }
  }

  private async fetchWithCache<T>(path: string): Promise<T> {
    const cached = this.cache.get(path) as CacheEntry<T> | undefined;
    if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return cached.data;
    }

    const revision = this.cacheRevision;
    try {
      const data = await this.fetchWithRetry<T>(path);
      // Do not repopulate the cache with a response started before an invalidation.
      if (revision === this.cacheRevision) {
        this.cache.set(path, { data, cachedAt: Date.now() });
      }
      return data;
    } catch (err) {
      if (err instanceof NotFoundException) {
        this.cacheRevision++;
        this.cache.delete(path);
      }
      if (
        err instanceof ServiceUnavailableException &&
        cached &&
        Date.now() - cached.cachedAt <= MAX_STALE_AGE_MS &&
        this.cache.get(path) === cached
      ) {
        this.logger.warn(`Backend Brésil indisponible — valeur en cache retournée pour ${path}`);
        return cached.data;
      }
      throw err;
    }
  }

  private async fetchWithRetry<T>(path: string, attempt = 0): Promise<T> {
    try {
      return await this.fetchJson<T>(path);
    } catch (err) {
      if (err instanceof ServiceUnavailableException && attempt < MAX_RETRIES) {
        this.logger.warn(`Retry ${attempt + 1}/${MAX_RETRIES} pour ${path}`);
        return this.fetchWithRetry<T>(path, attempt + 1);
      }
      throw err;
    }
  }

  private async fetchJson<T>(
    path: string,
    options: { method?: string; body?: unknown } = {},
  ): Promise<T> {
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const headers: Record<string, string> = { Authorization: this.authorization };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}${path}`, {
          method: options.method ?? 'GET',
          // Inspect 3xx as unexpected responses; never forward the credential.
          redirect: 'manual',
          signal: controller.signal,
          headers,
          body,
        });
      } catch {
        throw new ServiceUnavailableException('Backend Brésil indisponible');
      }

      if (!response.ok) {
        switch (response.status) {
          case 400:
            throw new BadRequestException('Requête refusée par le backend Brésil');
          case 404:
            throw new NotFoundException('Ressource introuvable sur le backend Brésil');
          case 409:
            throw new ConflictException('Conflit sur le backend Brésil');
          default:
            if (response.status >= 500) {
              throw new ServiceUnavailableException('Backend Brésil indisponible');
            }
            throw new BadGatewayException('Réponse inattendue du backend Brésil');
        }
      }
      if (response.status === 204 && options.method === 'DELETE') return undefined as T;
      try {
        return (await response.json()) as T;
      } catch {
        if (controller.signal.aborted) {
          throw new ServiceUnavailableException('Backend Brésil indisponible');
        }
        throw new BadGatewayException('Réponse invalide du backend Brésil');
      }
    } finally {
      clearTimeout(timer);
    }
  }
}
