import { hashPassword } from '../auth/password.js';
import { registrationInput } from '../auth/registration.js';

/** The database implementation must serialize every attempt and enforce both invariants atomically. */
export interface AdminBootstrapStore {
  createFirstAdministrator(input: { displayName: string; email: string; passwordHash: string }): Promise<
    'created' | 'already-initialized' | 'duplicate-email'
  >;
}

export type BootstrapResult =
  | { kind: 'created' | 'already-initialized' | 'duplicate-email' | 'invalid' | 'confirmation-required' };

/** Restricted to an explicitly authorized local administrative command, never a public endpoint. */
export class AdminBootstrap {
  constructor(private readonly accounts: AdminBootstrapStore) {}

  async execute(input: unknown, confirmation: string): Promise<BootstrapResult> {
    if (confirmation !== 'CREATE_FIRST_ADMIN') return { kind: 'confirmation-required' };
    const parsed = registrationInput.safeParse(input);
    if (!parsed.success) return { kind: 'invalid' };
    const { displayName, email, password } = parsed.data;
    const passwordHash = await hashPassword(password);
    return { kind: await this.accounts.createFirstAdministrator({ displayName, email, passwordHash }) };
  }
}
