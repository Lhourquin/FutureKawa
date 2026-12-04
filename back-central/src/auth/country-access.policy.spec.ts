import { CountryCode } from '../shared/enums/country-code.enum';
import { canAccessCountry, getCountryScope } from './country-access.policy';
import type { CountryPrincipal } from './country-access.policy';

describe('Politique d’accès pays', () => {
  const countries = Object.values(CountryCode);

  it.each(countries)('autorise le siège à lire %s sans droit d’écriture', (country) => {
    const admin = { role: 'admin', country: 'all' };
    expect(getCountryScope(admin)).toBe('all');
    expect(canAccessCountry(admin, country, 'read')).toBe(true);
    expect(canAccessCountry(admin, country, 'write')).toBe(false);
  });

  it.each(countries)('limite les lectures et écritures de l’opérateur %s à son pays', (country) => {
    const operator = { role: 'operator', country };
    expect(getCountryScope(operator)).toBe(country);
    for (const target of countries) {
      expect(canAccessCountry(operator, target, 'read')).toBe(target === country);
      expect(canAccessCountry(operator, target, 'write')).toBe(target === country);
    }
  });

  const invalidPrincipals: Array<[string, CountryPrincipal | undefined]> = [
    ['sans identité', undefined],
    ['sans pays', { role: 'operator' }],
    ['avec pays vide', { role: 'operator', country: '' }],
    ['avec périmètre global', { role: 'operator', country: 'all' }],
    ['avec pays inconnu', { role: 'operator', country: 'XX' }],
    ['avec rôle inconnu', { role: 'other', country: CountryCode.BR }],
    ['administrateur sans périmètre global', { role: 'admin', country: CountryCode.BR }],
  ];

  it.each(invalidPrincipals)('refuse le compte %s', (_label, principal) => {
    expect(getCountryScope(principal)).toBeNull();
    expect(canAccessCountry(principal, CountryCode.BR, 'read')).toBe(false);
    expect(canAccessCountry(principal, CountryCode.BR, 'write')).toBe(false);
  });
});
