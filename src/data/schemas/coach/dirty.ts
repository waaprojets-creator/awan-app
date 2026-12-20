import { z } from 'zod';
import { DateStringSchema } from '../common/date';
import { DomainSchema } from './rule';
import { createMigrator } from '../../migrations/runner';

/**
 * Drapeau « à recalculer » du Coach pour un jour (J1, dirty flags).
 * Une saisie marque son domaine ; le calcul n'a lieu qu'à l'ouverture de
 * l'écran Coach. Clé : `coach.dirty.{date}`.
 */
export const CoachDirtyV1Schema = z.object({
  v: z.literal(1),
  date: DateStringSchema,
  domains: z.array(DomainSchema),
});

export type CoachDirtyV1 = z.infer<typeof CoachDirtyV1Schema>;
export const CoachDirtySchema = z.discriminatedUnion('v', [CoachDirtyV1Schema]);
export type CoachDirty = z.infer<typeof CoachDirtySchema>;
export const COACH_DIRTY_LATEST_VERSION = 1;
export type CoachDirtyLatest = CoachDirtyV1;

export const migrateCoachDirty = createMigrator<CoachDirty, CoachDirtyLatest>(
  CoachDirtySchema,
  {},
  COACH_DIRTY_LATEST_VERSION,
);
