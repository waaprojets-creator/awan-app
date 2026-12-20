import { z } from 'zod';
import { DateStringSchema, TimestampSchema } from '../common/date';
import { createMigrator } from '../../migrations/runner';

/**
 * Bilan temporel d'une semaine ISO (lundi → dimanche), persisté (J2).
 * Clé : `time.week.{lundi}`. Invalidé quand une donnée source change.
 *
 * Heures :
 * - sommeil : nuits enregistrées (SleepService) ;
 * - production / friction / slack / somatique : durée des occurrences de tâches
 *   planifiées dans la semaine, par `timeCategory` ;
 * - T_somatique = sommeil + tâches somatiques (sport, prières, repas…) ;
 * - T_eveil = 168 − sommeil ;
 * - nonClasse = éveil non couvert par une tâche catégorisée.
 *
 * Indicateurs :
 * - Cet = occurrences cochées / occurrences planifiées (tenue des intentions,
 *   cible > 86,6 %, alerte < 70 %) ; null si rien n'est planifié ;
 * - partHorsFriction = 1 − T_friction / T_eveil (ancien « Cet » du code,
 *   renommé le 20.12.2026 : il ne mesurait que la friction).
 */
export const WeekTimeSummaryV1Schema = z.object({
  v: z.literal(1),
  weekStart: DateStringSchema,
  weekEnd: DateStringSchema,
  computedAt: TimestampSchema,
  sommeilH: z.number().min(0),
  T_production: z.number().min(0),
  T_friction: z.number().min(0),
  T_slack: z.number().min(0),
  T_somatique: z.number().min(0),
  T_eveil: z.number().min(0),
  nonClasseH: z.number().min(0),
  planned: z.number().int().min(0),
  completed: z.number().int().min(0),
  Cet: z.number().min(0).max(1).nullable(),
  partHorsFriction: z.number().min(0).max(1).nullable(),
  alertFriction: z.boolean(),
  alertCet: z.boolean(),
});

export type WeekTimeSummaryV1 = z.infer<typeof WeekTimeSummaryV1Schema>;
export const WeekTimeSummarySchema = z.discriminatedUnion('v', [WeekTimeSummaryV1Schema]);
export type WeekTimeSummary = z.infer<typeof WeekTimeSummarySchema>;
export const WEEK_TIME_SUMMARY_LATEST_VERSION = 1;
export type WeekTimeSummaryLatest = WeekTimeSummaryV1;

export const migrateWeekTimeSummary = createMigrator<WeekTimeSummary, WeekTimeSummaryLatest>(
  WeekTimeSummarySchema, {}, WEEK_TIME_SUMMARY_LATEST_VERSION,
);
