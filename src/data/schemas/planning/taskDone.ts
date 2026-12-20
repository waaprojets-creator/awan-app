import { z } from 'zod';
import { DateStringSchema } from '../common/date';
import { createMigrator } from '../../migrations/runner';

/**
 * Occurrences de tâches récurrentes cochées un jour donné (J2).
 * Une tâche ponctuelle porte sa complétion dans `status` ; une tâche RRULE ne le
 * peut pas (« done » terminerait la série) : sa complétion est tenue par jour.
 * Clé : `planning.done.{date}`.
 */
export const TaskDoneDayV1Schema = z.object({
  v: z.literal(1),
  date: DateStringSchema,
  taskIds: z.array(z.string()),
});

export type TaskDoneDayV1 = z.infer<typeof TaskDoneDayV1Schema>;
export const TaskDoneDaySchema = z.discriminatedUnion('v', [TaskDoneDayV1Schema]);
export type TaskDoneDay = z.infer<typeof TaskDoneDaySchema>;
export const TASK_DONE_DAY_LATEST_VERSION = 1;
export type TaskDoneDayLatest = TaskDoneDayV1;

export const migrateTaskDoneDay = createMigrator<TaskDoneDay, TaskDoneDayLatest>(
  TaskDoneDaySchema, {}, TASK_DONE_DAY_LATEST_VERSION,
);
