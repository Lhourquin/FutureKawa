import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isEmail } from 'class-validator';
import { Pool } from 'pg';
import { getAuthDatabaseUrl } from '../src/auth/auth.config';
import { getCountryScope } from '../src/auth/country-access.policy';
import { hashPassword } from '../src/auth/password';

async function main() {
  const [command, emailArg, role, country] = process.argv.slice(2);
  if (command === 'add' && (!emailArg || !isEmail(emailArg) || emailArg.length > 254 || !getCountryScope({ role, country }))) {
    throw new Error('Usage : pnpm auth:add <email> <admin all | operator BR|EC|CO>');
  }
  if (command === 'seed' && process.env.NODE_ENV !== 'development') {
    throw new Error('Le seed est réservé au mode development.');
  }
  if (command !== 'migrate' && command !== 'seed' && command !== 'add') {
    throw new Error('Commande inconnue.');
  }

  const pool = new Pool({ connectionString: getAuthDatabaseUrl(), connectionTimeoutMillis: 3000 });
  try {
    if (command === 'migrate') {
      const sql = await readFile(resolve(__dirname, '../db/001-auth.sql'), 'utf8');
      await pool.query(sql);
      console.log('Schéma auth à jour.');
      return;
    }

    const accounts = command === 'add'
      ? [[emailArg.trim().toLowerCase(), role, country]]
      : [['admin@futurekawa.com', 'admin', 'all'], ['brazil@futurekawa.com', 'operator', 'BR']];

    for (const [email, accountRole, accountCountry] of accounts) {
      const password = randomBytes(24).toString('base64url');
      const result = await pool.query(
        'INSERT INTO auth_users (id, email, password_hash, role, country) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING',
        [randomUUID(), email, await hashPassword(password), accountRole, accountCountry],
      );
      console.log(result.rowCount ? `${email} : ${password}` : `${email} : compte déjà présent, mot de passe inchangé`);
    }
  } finally {
    await pool.end();
  }
}

void main().catch((error: Error & { code?: string }) => {
  console.error(error.code ? `Commande auth échouée (${error.code}).` : error.message);
  process.exitCode = 1;
});
