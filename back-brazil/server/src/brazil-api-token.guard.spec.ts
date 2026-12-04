import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { BrazilApiTokenGuard, PublicHealth } from './brazil-api-token.guard';

const token = 'a'.repeat(32);

class Routes {
  @PublicHealth(true)
  health() {}

  lots() {}
}

function guardWith(value: string | undefined): BrazilApiTokenGuard {
  const config = new ConfigService();
  jest.spyOn(config, 'get').mockReturnValue(value);
  return new BrazilApiTokenGuard(config, new Reflector());
}

function request(handler: () => void, authorization?: string): ExecutionContext {
  return {
    getHandler: jest.fn().mockReturnValue(handler),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: () => ({ headers: { authorization } }),
    }),
  } as ExecutionContext;
}

describe('BrazilApiTokenGuard', () => {
  it.each([undefined, '', 'a'.repeat(31), ' '.repeat(32)])(
    'refuse une configuration de jeton absente ou invalide (%p)',
    (value) => {
      expect(() => guardWith(value)).toThrow('BRAZIL_API_TOKEN');
    },
  );

  it('ne demande pas de jeton pour la sonde publique', () => {
    expect(guardWith(token).canActivate(request(Routes.prototype.health))).toBe(true);
  });

  it('accepte le jeton exact avec un schéma Bearer insensible à la casse', () => {
    expect(guardWith(token).canActivate(request(Routes.prototype.lots, `bearer ${token}`))).toBe(true);
  });

  it.each([undefined, `Basic ${token}`, `Bearer ${'b'.repeat(32)}`, 'Bearer court', `Bearer ${token}, Bearer ${token}`])(
    'refuse une autorisation absente ou invalide (%p)',
    (header) => {
      expect(() => guardWith(token).canActivate(request(Routes.prototype.lots, header))).toThrow(UnauthorizedException);
    },
  );
});
