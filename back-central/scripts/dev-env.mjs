import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const root = new URL('../../', import.meta.url);
const paths = ['back-central/.env', 'back-brazil/.env', 'back-brazil/server/.env'];
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const existing = paths.map((path) => {
  try {
    return parseEnv(read(path));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
});
const tokens = new Set(existing.filter(Boolean).map((env) => env.BRAZIL_API_TOKEN));
if (tokens.size > 1 || [...tokens].some((token) => !token || !/^[A-Za-z0-9._~+/-]{32,}=*$/.test(token))) {
  console.error('Fichiers .env existants conservés : configurez-y le même BRAZIL_API_TOKEN (32 caractères minimum), puis relancez.');
  process.exit(1);
}

const randomSecret = () => randomBytes(32).toString('hex');
const token = [...tokens][0] ?? randomSecret();
const password = randomSecret();

for (const [index, path] of paths.entries()) {
  if (existing[index]) continue;
  const example = read(`${path}.example`);
  const contents = index === 0
    ? example
        .replace('GENERATE_JWT_SECRET', randomSecret())
        .replaceAll('GENERATE_AUTH_POSTGRES_PASSWORD', password)
        .replace('GENERATE_BRAZIL_API_TOKEN', token)
    : `${example.trimEnd()}\n\nBRAZIL_API_TOKEN=${token}\n`;
  writeFileSync(new URL(path, root), contents, { flag: 'wx', mode: 0o600 });
  console.log(`${path} créé.`);
}
