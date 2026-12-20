import { z } from 'zod';
import { IdSchema } from '../common/id';
import { DateStringSchema, TimestampSchema } from '../common/date';
import { createMigrator } from '../../migrations/runner';

export const SleepEntryV1Schema = z.object({
  v:         z.literal(1),
  id:        IdSchema,
  date:      DateStringSchema,
  timestamp: TimestampSchema,
  durationH: z.number().min(0).max(24),          // durée totale en heures
  quality:   z.number().int().min(1).max(5),      // 1=très mauvais 5=excellent
  note:      z.string().optional(),
  bedtime:   z.string().regex(/^\d{2}:\d{2}$/).optional(),   // "23:30"
  wakeTime:  z.string().regex(/^\d{2}:\d{2}$/).optional(),   // "07:00"
});

export type SleepEntryV1 = z.infer<typeof SleepEntryV1Schema>;

// ─── V2: sleepScore pré-calculé pour aggregate() SQL ─────────────────────────
// score = (quality/5 × 50) + (clamp(durationH,6,9)−6)/3 × 50

export const SleepEntryV2Schema = SleepEntryV1Schema.extend({
  v: z.literal(2),
  sleepScore: z.number().int().min(0).max(100).optional(),
});

export type SleepEntryV2 = z.infer<typeof SleepEntryV2Schema>;

// ─── V3 (J5) : sommeil profond ───────────────────────────────────────────────
// Latence, réveils et profondeur auto-estimée ; recoveryScore calculé par
// computeRecoveryScore (src/modules/sleep/recovery.ts, formule sourcée).
// null = non saisi (nuits antérieures à V3 : aucune donnée inventée).

export const SleepEntryV3Schema = SleepEntryV2Schema.extend({
  v: z.literal(3),
  latencyMin: z.number().int().min(0).max(240).nullable(),
  wakeCount: z.number().int().min(0).max(20).nullable(),
  depthScore: z.number().int().min(0).max(10).nullable(),
  recoveryScore: z.number().int().min(0).max(100).nullable(),
});

export type SleepEntryV3 = z.infer<typeof SleepEntryV3Schema>;
export type SleepEntryLatest = SleepEntryV3;

export const SleepEntrySchema = z.discriminatedUnion('v', [
  SleepEntryV1Schema,
  SleepEntryV2Schema,
  SleepEntryV3Schema,
]);
export type SleepEntry = z.infer<typeof SleepEntrySchema>;

export const SLEEP_ENTRY_LATEST_VERSION = 3;

export function computeSleepScore(quality: number, durationH: number): number {
  const qualityScore = (quality / 5) * 50;
  const durationScore = (Math.min(9, Math.max(6, durationH)) - 6) / 3 * 50;
  return Math.round(qualityScore + durationScore);
}

const sleepMigrations = {
  1: (data: SleepEntryV1): SleepEntryV2 => ({
    ...data,
    v: 2,
    sleepScore: computeSleepScore(data.quality, data.durationH),
  }),
  2: (data: SleepEntryV2): SleepEntryV3 => ({
    ...data,
    v: 3,
    latencyMin: null,
    wakeCount: null,
    depthScore: null,
    recoveryScore: null,
  }),
};

export const migrateSleepEntry = createMigrator<SleepEntry, SleepEntryLatest>(
  SleepEntrySchema,
  sleepMigrations,
  SLEEP_ENTRY_LATEST_VERSION,
);
