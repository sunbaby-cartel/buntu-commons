import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Authorization, type AccountRole } from './authorization.js';
import { REQUIRED_ROLES } from './roles.js';

/** Register a real Authorization provider using this token when the database is ready. */
export const AUTHORIZATION = Symbol('authorization');

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(AUTHORIZATION) private readonly authorization: Authorization,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string | string[] };
      rawHeaders?: string[];
      user?: { id: string; role: AccountRole; authVersion: number };
    }>();
    const roles = this.reflector.getAllAndOverride<readonly AccountRole[]>(REQUIRED_ROLES, [
      context.getHandler(), context.getClass(),
    ]);
    // Protected endpoints must opt in to a specific set of roles.
    if (!roles?.length) throw new ForbiddenException();
    const authorizationHeaderCount = (request.rawHeaders ?? []).filter(
      (_, index, headers) => index % 2 === 0 && headers[index].toLowerCase() === 'authorization',
    ).length;
    const header = request.headers.authorization;
    if (authorizationHeaderCount > 1 || typeof header !== 'string' || header.length > 4110) {
      throw new UnauthorizedException();
    }
    const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
    if (!match) throw new UnauthorizedException();

    const decision = await this.authorization.decide(match[1], roles);
    if (decision.kind === 'unauthenticated') throw new UnauthorizedException();
    if (decision.kind === 'forbidden') throw new ForbiddenException();
    request.user = { id: decision.account.id, role: decision.account.role, authVersion: decision.account.authVersion };
    return true;
  }
}
