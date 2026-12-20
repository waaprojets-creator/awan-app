import { z } from 'zod';
import { DateStringSchema, TimestampSchema } from '../common/date';
import { createMigrator } from '../../migrations/runner';

const Item = z.number().int().min(1).max(5);

/** Relevé quotidien de fatigue décisionnelle (J8), clé `conative.checkin.{date}`. */
export const DepletionCheckinV1Schema = z.object({
  v: z.literal(1),
  date: DateStringSchema,
  timestamp: TimestampSchema,
  drained: Item,
  focus: Item,
  resist: Item,
  /** 0–100, 100 = épuisement maximal (depletionScore). */
  score: z.number().int().min(0).max(100),
});

export type DepletionCheckinV1 = z.infer<typeof DepletionCheckinV1Schema>;
export const DepletionCheckinSchema = z.discriminatedUnion('v', [DepletionCheckinV1Schema]);
export type DepletionCheckin = z.infer<typeof DepletionCheckinSchema>;
export type DepletionCheckinLatest = DepletionCheckinV1;
export const DEPLETION_CHECKIN_LATEST_VERSION = 1;

export const migrateDepletionCheckin = createMigrator<DepletionCheckin, DepletionCheckinLatest>(
  DepletionCheckinSchema, {}, DEPLETION_CHECKIN_LATEST_VERSION,
);
