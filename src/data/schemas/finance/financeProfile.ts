import { z } from 'zod';
import { TimestampSchema } from '../common/date';
import { createMigrator } from '../../migrations/runner';

/**
 * Profil financier (J6), clé unique `finance.profile`. Strictement local :
 * exclu de la sauvegarde (voir storage/localOnly.ts). Montants mensuels nets,
 * dans la devise de l'utilisateur ; null = non saisi.
 */
export const FINANCE_PROFILE_KEY = 'finance.profile';

export const FinanceProfileV1Schema = z.object({
  v: z.literal(1),
  monthlyNetIncome: z.number().nonnegative().nullable(),
  liquidSavings: z.number().nonnegative().nullable(),
  monthlyExpenses: z.number().nonnegative().nullable(),
  updatedAt: TimestampSchema,
});

export type FinanceProfileV1 = z.infer<typeof FinanceProfileV1Schema>;
export const FinanceProfileSchema = z.discriminatedUnion('v', [FinanceProfileV1Schema]);
export type FinanceProfile = z.infer<typeof FinanceProfileSchema>;
export type FinanceProfileLatest = FinanceProfileV1;
export const FINANCE_PROFILE_LATEST_VERSION = 1;

export const migrateFinanceProfile = createMigrator<FinanceProfile, FinanceProfileLatest>(
  FinanceProfileSchema,
  {},
  FINANCE_PROFILE_LATEST_VERSION,
);
