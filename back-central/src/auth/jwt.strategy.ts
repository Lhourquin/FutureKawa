import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { isUUID } from 'class-validator';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthUsersRepository } from './auth-users.repository';
import { getJwtSecret, JWT_AUDIENCE, JWT_ISSUER } from './auth.config';

interface JwtPayload {
  sub?: unknown;
  email?: unknown;
  role?: unknown;
  country?: unknown;
  version?: unknown;
  exp?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly users: AuthUsersRepository) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: getJwtSecret(),
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async validate(payload: JwtPayload) {
    if (typeof payload?.sub !== 'string' || !isUUID(payload.sub, '4') || typeof payload.exp !== 'number') {
      throw new UnauthorizedException();
    }
    const user = await this.users.findById(payload.sub);
    if (!user?.active || user.tokenVersion !== payload.version || user.role !== payload.role || user.country !== payload.country || user.email !== payload.email) {
      throw new UnauthorizedException();
    }
    return { userId: user.id, email: user.email, role: user.role, country: user.country };
  }
}
