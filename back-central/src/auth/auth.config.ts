export const JWT_ISSUER = 'futurekawa-central';
export const JWT_AUDIENCE = 'futurekawa-web';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET est obligatoire (32 octets minimum).');
  }
  return secret;
}

export function getAuthDatabaseUrl(): string {
  const value = process.env.AUTH_DATABASE_URL;
  if (!value || !/^postgres(?:ql)?:\/\//.test(value)) {
    throw new Error('AUTH_DATABASE_URL doit désigner la base PostgreSQL dédiée à l’authentification.');
  }
  return value;
}
