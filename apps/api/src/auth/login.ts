import { randomBytes } from 'node:crypto';
import { AccessTokens } from './access-token.js';
import { hashPassword, verifyPassword } from './password.js';

export type LoginAccount = {
  id: string;
  passwordHash: string;
  active: boolean;
  authVersion: number;
};

/** The adapter must apply the same agreed email normalization as registration. */
export interface LoginAccountReader {
  findByEmail(email: string): Promise<LoginAccount | null>;
}

export type LoginResult = { kind: 'success'; accessToken: string } | { kind: 'invalid' };

/** Domain logic only; an HTTP endpoint and persistent adapter are still required. */
export class Login {
  private constructor(
    private readonly accounts: LoginAccountReader,
    private readonly tokens: AccessTokens,
    private readonly dummyHash: string,
  ) {}

  static async create(accounts: LoginAccountReader, tokens: AccessTokens): Promise<Login> {
    const dummyPassword = randomBytes(32).toString('base64url');
    return new Login(accounts, tokens, await hashPassword(dummyPassword));
  }

  async execute(email: string, password: string): Promise<LoginResult> {
    if (typeof email !== 'string' || email.length === 0 || email.length > 320 ||
        typeof password !== 'string' || Buffer.byteLength(password, 'utf8') === 0 ||
        Buffer.byteLength(password, 'utf8') > 1024) {
      return { kind: 'invalid' };
    }
    // The account reader applies the agreed canonicalization; do not assume it here.
    const account = await this.accounts.findByEmail(email);
    const matches = await verifyPassword(password, account?.passwordHash ?? this.dummyHash);
    if (!account || account.active !== true || !matches) return { kind: 'invalid' };
    const accessToken = await this.tokens.issue({ userId: account.id, authVersion: account.authVersion });
    return { kind: 'success', accessToken };
  }
}
