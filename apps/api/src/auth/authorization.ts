import { AccessTokens } from './access-token.js';
import type { AccountRole } from '../../../../packages/contracts/dist/index.js';

export type { AccountRole };
export type CurrentAccount = {
  id: string;
  active: boolean;
  role: AccountRole;
  authVersion: number;
};

/** Implement with the shared database; failures must reject rather than look like missing accounts. */
export interface AccountReader {
  findById(id: string): Promise<CurrentAccount | null>;
}

export type AccessDecision =
  | { kind: 'allowed'; account: CurrentAccount }
  | { kind: 'unauthenticated' }
  | { kind: 'forbidden' };

/** Access rules for protected routes. No hierarchy or public-route fallback is implied. */
export class Authorization {
  constructor(private readonly tokens: AccessTokens, private readonly accounts: AccountReader) {}

  async decide(token: string, permittedRoles: readonly AccountRole[]): Promise<AccessDecision> {
    let identity;
    try {
      identity = await this.tokens.verify(token);
    } catch {
      return { kind: 'unauthenticated' };
    }

    // Keep database failures outside the token catch: outages are not invalid credentials.
    const account = await this.accounts.findById(identity.userId);
    if (!account || account.id !== identity.userId || account.active !== true ||
        account.authVersion !== identity.authVersion) {
      return { kind: 'unauthenticated' };
    }
    if (!permittedRoles.includes(account.role)) return { kind: 'forbidden' };
    // Do not pass through extra database fields such as a password hash.
    return { kind: 'allowed', account: {
      id: account.id, active: account.active, role: account.role, authVersion: account.authVersion,
    } };
  }
}
