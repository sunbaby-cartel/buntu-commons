import { SetMetadata } from '@nestjs/common';
import type { AccountRole } from './authorization.js';

export const REQUIRED_ROLES = Symbol('required-roles');

/** Explicitly lists every role permitted to access a protected route. */
export const Roles = (...roles: AccountRole[]) => SetMetadata(REQUIRED_ROLES, roles);
