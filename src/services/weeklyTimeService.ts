import { getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import { Planner } from '@/modules/planning/api';
import { computeTimeFrame, isoWeekStart, FRICTION_MAX_H_PER_WEEK, type TimeFrame, type TimeInputs } from '@/modules/time/timeFrame';
import { migrateWeekTimeSummary, type WeekTimeSummaryLatest } from '@/data/schemas/time/weekTime';
import { addDaysIso } from '@/utils/date';
import { SleepService } from './sleepService';
import { TaskDoneService } from './taskDoneService';

const PREFIX = 'time.week';
// Calculs en cours par semaine : deux lectures simultanées d'une semaine absente
// partagent le même calcul au lieu d'en lancer deux en parallèle.
const inFlight = new Map<string, Promise<WeekTimeSummaryLatest>>();
const key = (weekStart: string) => `${PREFIX}.${weekStart}`;

async function loadInputs(from: string, to: string): Promise<TimeInputs> {
  const storage = await getStorage();
  const [tasks, doneByDate, sleep] = await Promise.all([
    new Planner(storage).getAllTasks(),
    TaskDoneService.getRange(from, to),
    SleepService.getAll(),
  ]);
  const sleepByDate = new Map<string, number>();
  for (const e of sleep) {
    if (e.date < from || e.date > to) continue;
    sleepByDate.set(e.date, (sleepByDate.get(e.date) ?? 0) + (e.durationH ?? 0));
  }
  return { tasks, doneByDate, sleepByDate };
}

function toSummary(f: TimeFrame): WeekTimeSummaryLatest {
  return {
    v: 2, weekStart: f.from, weekEnd: f.to, computedAt: Date.now(),
    sommeilH: f.sommeilH, T_production: f.T_production, T_friction: f.T_friction,
    T_slack: f.T_slack, T_somatique: f.T_somatique, T_eveil: f.T_eveil, nonClasseH: f.nonClasseH,
    planned: f.planned, completed: f.completed, Cet: f.Cet, partHorsFriction: f.partHorsFriction,
    alertFriction: f.alertFriction, alertCet: f.alertCet,
    deepWorkPlannedH: f.deepWorkPlannedH, deepWorkDoneH: f.deepWorkDoneH,
  };
}

/**
 * Bilans hebdomadaires persistés (J2). Un bilan stocké est servi tel quel ; il
 * n'est recalculé qu'après invalidation par un changement de ses données
 * (tâche, coche, nuit), jamais à chaque affichage.
 */
export const WeeklyTimeService = {
  /** Calcule, persiste et annonce (`week.summarized`) le bilan de la semaine. */
  summarize(weekStart: string): Promise<WeekTimeSummaryLatest> {
    const start = isoWeekStart(weekStart);
    const pending = inFlight.get(start);
    if (pending) return pending;
    const p = WeeklyTimeService._summarize(start).finally(() => inFlight.delete(start));
    inFlight.set(start, p);
    return p;
  },

  async _summarize(start: string): Promise<WeekTimeSummaryLatest> {
    const end = addDaysIso(start, 6);
    const summary = toSummary(computeTimeFrame(start, end, await loadInputs(start, end)));
    await (await getStorage()).set(key(start), summary);
    eventBus.emit('week.summarized', { weekStart: start });
    return summary;
  },

  /** Bilan stocké, ou calculé puis stocké s'il manque. */
  async getWeek(weekStart: string): Promise<WeekTimeSummaryLatest> {
    const start = isoWeekStart(weekStart);
    const stored = await (await getStorage()).get(key(start), migrateWeekTimeSummary);
    // Bilan antérieur à V2 (Deep Work inconnu) : recalculé une fois.
    return stored && stored.deepWorkPlannedH !== null ? stored : WeeklyTimeService.summarize(start);
  },

  /** `count` semaines finissant par celle de `lastWeekStart`, de la plus ancienne à la plus récente. */
  async getWeeks(lastWeekStart: string, count: number): Promise<WeekTimeSummaryLatest[]> {
    const last = isoWeekStart(lastWeekStart);
    const out: WeekTimeSummaryLatest[] = [];
    for (let i = count - 1; i >= 0; i--) out.push(await WeeklyTimeService.getWeek(addDaysIso(last, -7 * i)));
    return out;
  },

  /** Période libre (jour, mois, année) : calculée à la demande, non persistée. */
  async period(from: string, to: string): Promise<TimeFrame> {
    return computeTimeFrame(from, to, await loadInputs(from, to));
  },

  async invalidateWeekOf(date: string): Promise<void> {
    const start = isoWeekStart(date);
    await (await getStorage()).delete(key(start));
    eventBus.emit('week.invalidated', { weekStart: start });
  },

  async invalidateAll(): Promise<void> {
    const storage = await getStorage();
    for (const k of await storage.list(`${PREFIX}.`)) await storage.delete(k);
    eventBus.emit('week.invalidated', { weekStart: null });
  },

  /**
   * Invalidation sur événements. Une tâche modifiée (date inconnue, RRULE
   * possible sur plusieurs semaines) invalide tout ; une nuit (`day.ended`)
   * invalide sa semaine.
   */
  subscribe(): () => void {
    const fail = (err: unknown) => console.error('[WeeklyTime] invalidation failed:', err);
    const offs = [
      eventBus.on('task.modified', () => { WeeklyTimeService.invalidateAll().catch(fail); }),
      eventBus.on('day.ended', ({ date }) => { WeeklyTimeService.invalidateWeekOf(date).catch(fail); }),
    ];
    return () => { for (const off of offs) off(); };
  },
};

/** Vue commune d'un bilan stocké et d'une période calculée. */
export function summaryToFrame(s: WeekTimeSummaryLatest): TimeFrame {
  return {
    from: s.weekStart, to: s.weekEnd, days: 7, periodHours: 168,
    sommeilH: s.sommeilH, T_production: s.T_production, productionDoneH: null,
    deepWorkPlannedH: s.deepWorkPlannedH, deepWorkDoneH: s.deepWorkDoneH, T_friction: s.T_friction,
    T_slack: s.T_slack, T_somatique: s.T_somatique, T_eveil: s.T_eveil, nonClasseH: s.nonClasseH,
    planned: s.planned, completed: s.completed, Cet: s.Cet, partHorsFriction: s.partHorsFriction,
    frictionLimitH: FRICTION_MAX_H_PER_WEEK, alertFriction: s.alertFriction, alertCet: s.alertCet,
  };
}
