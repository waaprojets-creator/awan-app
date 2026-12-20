import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { occursOn, occurrenceTimeOn } from '@/utils/rrule';

/** Début de série d'une tâche récurrente : date planifiée, sinon date de création. */
export function seriesStart(task: ScheduleTaskLatest): string {
  return task.scheduledDate ?? task.date;
}

/** La tâche est-elle au programme du jour `date` (ponctuelle ou occurrence de série) ? */
export function isTaskOnDate(task: ScheduleTaskLatest, date: string): boolean {
  if (task.rrule) return occursOn(task.rrule, seriesStart(task), date);
  return task.scheduledDate === date;
}

/**
 * Tâches actives du jour `date`. Pour une occurrence de série sans heure propre,
 * l'heure fixée par la règle (BYHOUR/BYMINUTE) devient son `timeHHMM`.
 */
export function tasksForDate(tasks: ScheduleTaskLatest[], date: string): ScheduleTaskLatest[] {
  const out: ScheduleTaskLatest[] = [];
  for (const t of tasks) {
    if (t.status !== 'active' || !isTaskOnDate(t, date)) continue;
    if (t.rrule && !t.timeHHMM) {
      const hhmm = occurrenceTimeOn(t.rrule, seriesStart(t), date);
      out.push(hhmm ? { ...t, timeHHMM: hhmm } : t);
    } else {
      out.push(t);
    }
  }
  return out;
}
