import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { canAccessCountry, isCountryCode } from './country-access.policy';
import type { CountryPrincipal } from './country-access.policy';

@Injectable()
export class CountryOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, params, method } = context.switchToHttp().getRequest<{
      user?: CountryPrincipal;
      params: { countryCode?: string };
      method: string;
    }>();
    const country = params.countryCode;
    if (!isCountryCode(country)) {
      throw new BadRequestException('Code pays invalide');
    }

    const access = method === 'GET' || method === 'HEAD' ? 'read' : 'write';
    if (!canAccessCountry(user, country, access)) {
      throw new ForbiddenException('Accès interdit pour ce pays');
    }
    return true;
  }
}
