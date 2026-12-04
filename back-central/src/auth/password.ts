import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const OPTIONS = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 64;
const HASH_PREFIX = 'scrypt-v1';

export const DUMMY_PASSWORD_HASH = `${HASH_PREFIX}:${'00'.repeat(16)}:${'00'.repeat(KEY_BYTES)}`;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_BYTES, OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `${HASH_PREFIX}:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [version, salt, key, extra] = encoded.split(':');
  if (version !== HASH_PREFIX || extra !== undefined || !/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{128}$/.test(key)) {
    return false;
  }
  const candidate = await deriveKey(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(candidate, Buffer.from(key, 'hex'));
}
