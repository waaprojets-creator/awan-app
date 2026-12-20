import { getStorage } from '@/data/storage/storageService';
import { Planner } from '@/modules/planning/api';
import { computeTimeFrame } from '@/modules/time/timeFrame';
import { buildNightDays, sleepPerformanceCorrelation, type NightDay, type Correlation } from '@/modules/sleep/recovery';
import { addDaysIso, ds } from '@/utils/date';
import { SleepService } from './sleepService';
import { TaskDoneService } from './taskDoneService';
import { WorkoutService } from './workoutService';

export interface SleepPerformance {
  rows: NightDay[];
  tonnage: Correlation;
  cet: Correlation;
}

/**
 * Corrélation nuit N → journée suivante (J5) : score de récupération de la
 * nuit (datée du jour du réveil) contre le tonnage et le C_et de ce jour.
 */
export const SleepPerformanceService = {
  async compute(days = 60, today: string = ds(new Date())): Promise<SleepPerformance> {
    const from = addDaysIso(today, -(days - 1));
    const [entries, sessions, tasks, doneByDate] = await Promise.all([
      SleepService.getAll(),
      WorkoutService.getAllSessions(),
      new Planner(await getStorage()).getAllTasks(),
      TaskDoneService.getRange(from, today),
    ]);
    const cetByDate = new Map<string, number | null>();
    const inputs = { tasks, doneByDate, sleepByDate: new Map<string, number>() };
    for (const e of entries) {
      if (e.recoveryScore === null || e.date < from || e.date > today) continue;
      cetByDate.set(e.date, computeTimeFrame(e.date, e.date, inputs).Cet);
    }
    const rows = buildNightDays(entries, sessions, cetByDate, from, today);
    return { rows, ...sleepPerformanceCorrelation(rows) };
  },
};
