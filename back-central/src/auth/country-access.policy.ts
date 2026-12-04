import { CountryCode } from '../shared/enums/country-code.enum';

export interface CountryPrincipal {
  readonly role?: unknown;
  readonly country?: unknown;
}

type CountryScope = CountryCode | 'all';
type CountryAccess = 'read' | 'write';
const countryCodes: ReadonlySet<unknown> = new Set(Object.values(CountryCode));

export function isCountryCode(value: unknown): value is CountryCode {
  return countryCodes.has(value);
}

export function getCountryScope(user?: CountryPrincipal): CountryScope | null {
  if (user?.role === 'admin' && user.country === 'all') return 'all';
  if (user?.role === 'operator' && isCountryCode(user.country)) return user.country;
  return null;
}

export function canAccessCountry(
  user: CountryPrincipal | undefined,
  country: CountryCode,
  access: CountryAccess,
): boolean {
  const scope = getCountryScope(user);
  if (scope === null) return false;
  return scope === 'all' ? access === 'read' : scope === country;
}
