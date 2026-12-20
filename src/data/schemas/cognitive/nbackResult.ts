import { z } from 'zod';
import { DateStringSchema, TimestampSchema } from '../common/date';
import { IdSchema } from '../common/id';
import { createMigrator } from '../../migrations/runner';

/** Résultat d'une partie de N-Back (J7), clé `cognitive.nback.{id}` (id = dateId). */
export const NBackResultV1Schema = z.object({
  v: z.literal(1),
  id: IdSchema,
  date: DateStringSchema,
  timestamp: TimestampSchema,
  n: z.number().int().min(1).max(4),
  trials: z.number().int().positive(),
  hits: z.number().int().min(0),
  misses: z.number().int().min(0),
  falseAlarms: z.number().int().min(0),
  correctRejections: z.number().int().min(0),
  accuracy: z.number().min(0).max(1),
});

export type NBackResultV1 = z.infer<typeof NBackResultV1Schema>;
export const NBackResultSchema = z.discriminatedUnion('v', [NBackResultV1Schema]);
export type NBackResult = z.infer<typeof NBackResultSchema>;
export type NBackResultLatest = NBackResultV1;
export const NBACK_RESULT_LATEST_VERSION = 1;

export const migrateNBackResult = createMigrator<NBackResult, NBackResultLatest>(
  NBackResultSchema, {}, NBACK_RESULT_LATEST_VERSION,
);
