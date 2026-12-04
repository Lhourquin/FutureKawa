import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthUsersRepository } from './auth-users.repository';
import { DUMMY_PASSWORD_HASH, verifyPassword } from './password';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly users: AuthUsersRepository,
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string }> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user?.active || !valid) throw new UnauthorizedException('Identifiants invalides');

    return {
      accessToken: await this.jwtService.signAsync({
        sub: user.id,
        email: user.email,
        role: user.role,
        country: user.country,
        version: user.tokenVersion,
      }),
    };
  }
}
