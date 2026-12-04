import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

export const PublicHealth = Reflector.createDecorator<boolean>();

@Injectable()
export class BrazilApiTokenGuard implements CanActivate {
  private readonly tokenDigest: Buffer;

  constructor(config: ConfigService, private readonly reflector: Reflector) {
    const token = config.get<string>('BRAZIL_API_TOKEN');
    if (!token || token.length < 32 || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) {
      throw new Error(
        'BRAZIL_API_TOKEN must be a Bearer token of at least 32 characters',
      );
    }
    this.tokenDigest = this.digest(token);
  }

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.get(PublicHealth, context.getHandler()) === true) {
      return true;
    }
    const { authorization } = context.switchToHttp().getRequest<Request>().headers;
    if (this.isAuthorized(authorization)) {
      return true;
    }
    throw new UnauthorizedException();
  }

  isAuthorized(authorization: string | undefined): boolean {
    const match = /^Bearer +([A-Za-z0-9._~+/-]+=*)$/i.exec(authorization ?? '');
    // Compare fixed-length digests, including when a candidate has a different length.
    return (
      match !== null && timingSafeEqual(this.digest(match[1]), this.tokenDigest)
    );
  }

  private digest(token: string): Buffer {
    return createHash('sha256').update(token).digest();
  }
}
