import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

export const INTERNAL_TICKET_SECRET = Symbol('internal-ticket-secret');

/** Authenticates only the trusted realtime service; configure a distinct random secret. */
@Injectable()
export class InternalServiceGuard implements CanActivate {
  private readonly key: Buffer;

  constructor(@Inject(INTERNAL_TICKET_SECRET) secret: string) {
    if (typeof secret !== 'string' || !/^[A-Za-z0-9_-]{43,86}$/.test(secret)) throw new Error('Invalid internal service secret');
    const bytes = Buffer.from(secret, 'base64url');
    if (bytes.length < 32 || bytes.length > 64 || bytes.toString('base64url') !== secret) throw new Error('Invalid internal service secret');
    this.key = bytes;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string | string[] }; rawHeaders?: string[] }>();
    const count = (request.rawHeaders ?? []).filter((value, index) => index % 2 === 0 && value.toLowerCase() === 'authorization').length;
    const header = request.headers.authorization;
    if (count > 1 || typeof header !== 'string' || header.length > 100) throw new UnauthorizedException();
    const match = /^Bearer ([A-Za-z0-9_-]{43,86})$/i.exec(header);
    if (!match) throw new UnauthorizedException();
    const candidate = Buffer.from(match[1], 'base64url');
    if (candidate.length !== this.key.length || candidate.toString('base64url') !== match[1] || !timingSafeEqual(candidate, this.key)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
