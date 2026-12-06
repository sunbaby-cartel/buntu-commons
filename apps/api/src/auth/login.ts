import { randomBytes } from 'node:crypto';
import { AccessTokens } from './access-token.js';
import { hashPassword, verifyPassword } from './password.js';
import { canonicalEmail } from './registration.js';
import type { UserDto } from '../../../../packages/contracts/dist/index.js';

export type LoginAccount = {
  id: string;
  name: string;
  email: string;
  role: UserDto['role'];
  passwordHash: string;
  active: boolean;
  authVersion: number;
};

/** The adapter must use the same canonical email format as registration. */
export interface LoginAccountReader {
  findByEmail(email: string): Promise<LoginAccount | null>;
}

export type LoginResult = { kind: 'success'; accessToken: string; user: UserDto } | { kind: 'invalid' };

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
    const normalizedEmail = canonicalEmail(email);
    if (!normalizedEmail || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') === 0 ||
        Buffer.byteLength(password, 'utf8') > 1024) {
      return { kind: 'invalid' };
    }
    const account = await this.accounts.findByEmail(normalizedEmail);
    const matches = await verifyPassword(password, account?.passwordHash ?? this.dummyHash);
    if (!account || account.active !== true || !matches) return { kind: 'invalid' };
    const accessToken = await this.tokens.issue({ userId: account.id, authVersion: account.authVersion });
    // Explicitly select the public fields; never expose the password hash or auth version.
    const user: UserDto = { id: account.id, name: account.name, email: account.email, role: account.role, active: true };
    return { kind: 'success', accessToken, user };
  }
}
