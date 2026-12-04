export interface CurrentUser {
  sub: string;
  email: string;
  role: 'admin' | 'operator';
  country: string; // 'all' pour le siège, 'BR'/'EC'/'CO' pour un exploitant
}

function decodeJwt(token: string): CurrentUser | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as CurrentUser;
  } catch {
    return null;
  }
}

export function useCurrentUser(): CurrentUser | null {
  const token = localStorage.getItem('fk_token');
  if (!token) return null;
  return decodeJwt(token);
}

const isCountryCode = (code: string) => code === 'BR' || code === 'EC' || code === 'CO';

export const canManageCountry = (user: CurrentUser | null, code: string): boolean =>
  isCountryCode(code) && user?.role === 'operator' && user.country === code;

export const canReadCountry = (user: CurrentUser | null, code: string): boolean =>
  isCountryCode(code) && (
    (user?.role === 'admin' && user.country === 'all') || canManageCountry(user, code)
  );
