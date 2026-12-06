import { z } from 'zod';
import { hashPassword } from './password.js';

// Proposed policy: confirm email semantics and limits with the database owner.
const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
export function canonicalEmail(input: unknown): string | null {
  const parsed = email.safeParse(input);
  return parsed.success ? parsed.data : null;
}

const displayName = z.string().trim().min(1).max(120);
const fields = {
  email,
  password: z.string()
    .refine(value => Array.from(value).length >= 15)
    .refine(value => Buffer.byteLength(value, 'utf8') <= 1024),
};

// Accept either established API spelling or the frontend's name field, never both.
export const registrationInput = z.union([
  z.strictObject({ displayName, ...fields }),
  z.strictObject({ name: displayName, ...fields }).transform(({ name, ...rest }) => ({ displayName: name, ...rest })),
]);

/** The implementation must atomically enforce canonical-email uniqueness and create only MEMBER accounts. */
export interface MemberAccountWriter {
  createMember(data: { displayName: string; email: string; passwordHash: string }): Promise<'created' | 'duplicate'>;
}

export type RegistrationResult = { kind: 'accepted' } | { kind: 'invalid' };

/** Domain logic only; HTTP validation, abuse limits, verification and database wiring remain. */
export class Registration {
  constructor(private readonly accounts: MemberAccountWriter) {}

  async execute(input: unknown): Promise<RegistrationResult> {
    const parsed = registrationInput.safeParse(input);
    if (!parsed.success) return { kind: 'invalid' };
    const { displayName, email, password } = parsed.data;
    const passwordHash = await hashPassword(password);
    await this.accounts.createMember({ displayName, email, passwordHash });
    // Duplicate and new accounts receive the same domain result.
    return { kind: 'accepted' };
  }
}
