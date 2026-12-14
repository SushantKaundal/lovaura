import type { MigrationDefinition } from '../migrator.js';
import { migration as m0001 } from './0001-utc-baseline.js';
import { migration as m0002 } from './0002-owner-identity.js';
import { migration as m0003 } from './0003-rate-limits.js';

/**
 * The reviewed migration list, in order. Add new migrations at the end; never edit or reorder one that has
 * already run in any environment. An explicit list (not a glob) works the same under tsx and compiled dist.
 */
export const migrations: readonly MigrationDefinition[] = [m0001, m0002, m0003];
