import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Pool } from 'pg';
import { CountryCode } from '../shared/enums/country-code.enum';
import { getAuthDatabaseUrl } from './auth.config';
import { Role } from './roles.decorator';

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  country: CountryCode | 'all';
  active: boolean;
  tokenVersion: number;
}

const IDENTITY_COLUMNS = 'id, email, role, country, active, token_version AS "tokenVersion"';

@Injectable()
export class AuthUsersRepository implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthUsersRepository.name);
  private readonly pool = new Pool({
    connectionString: getAuthDatabaseUrl(),
    max: 10,
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
  });

  constructor() {
    this.pool.on('error', () => this.logger.error('Connexion inactive à la base auth perdue.'));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.pool.query(`SELECT ${IDENTITY_COLUMNS}, password_hash FROM auth_users LIMIT 0`);
    } catch (error) {
      await this.pool.end();
      const code = (error as { code?: string }).code;
      throw new Error(`Base auth inaccessible ou non migrée (${code ?? 'connexion'}). Vérifier AUTH_DATABASE_URL et lancer auth:migrate.`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  findByEmail(email: string): Promise<(AuthUser & { passwordHash: string }) | undefined> {
    return this.findOne(
      `SELECT ${IDENTITY_COLUMNS}, password_hash AS "passwordHash" FROM auth_users WHERE email = $1`,
      email,
    );
  }

  findById(id: string): Promise<AuthUser | undefined> {
    return this.findOne(`SELECT ${IDENTITY_COLUMNS} FROM auth_users WHERE id = $1`, id);
  }

  private async findOne<T extends AuthUser>(sql: string, value: string): Promise<T | undefined> {
    try {
      const result = await this.pool.query<T>(sql, [value]);
      return result.rows[0];
    } catch {
      this.logger.error('Échec de lecture de la base auth.');
      throw new ServiceUnavailableException('Authentification temporairement indisponible');
    }
  }
}
