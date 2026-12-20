import { getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import { migrateDepletionCheckin, type DepletionCheckinLatest } from '@/data/schemas/conative/depletionCheckin';
import { Planner } from '@/modules/planning/api';
import { TaskDoneService } from '@/services/taskDoneService';
import {
  cetByDomain, effortLatency, depletionScore, type DomainCet, type EffortLatency, type DepletionKey,
} from '@/modules/conative/conative';
import { addDaysIso } from '@/utils/date';
import { ds } from '@/utils/storage';

const PREFIX = 'conative.checkin';
/** Fenêtre d'analyse conative : 4 semaines glissantes, comme le graphe C_et. */
export const CONATIVE_WINDOW_DAYS = 28;

export interface ConativeSummary {
  byDomain: DomainCet[];
  latency: EffortLatency;
  /** Dernier relevé de fatigue décisionnelle (7 derniers jours). */
  lastCheckin: DepletionCheckinLatest | null;
}

export const ConativeService = {
  async saveCheckin(answers: Record<DepletionKey, number>, now: Date = new Date()): Promise<DepletionCheckinLatest> {
    const date = ds(now);
    const rec: DepletionCheckinLatest = { v: 1, date, timestamp: now.getTime(), ...answers, score: depletionScore(answers) };
    await (await getStorage()).set(`${PREFIX}.${date}`, rec);
    eventBus.emit('conative.checkin', { date });
    return rec;
  },

  async getCheckin(date: string): Promise<DepletionCheckinLatest | null> {
    return (await getStorage()).get(`${PREFIX}.${date}`, migrateDepletionCheckin);
  },

  async summary(today: string = ds()): Promise<ConativeSummary> {
    const from = addDaysIso(today, -(CONATIVE_WINDOW_DAYS - 1));
    const storage = await getStorage();
    const tasks = await new Planner(storage).getAllTasks();
    const done = await TaskDoneService.getRange(from, today);
    const [y, m, d] = from.split('-').map(Number);
    const sinceMs = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getTime();
    const checkins = (await storage.getAll(`${PREFIX}.`, migrateDepletionCheckin))
      .filter((c) => c.date > addDaysIso(today, -7) && c.date <= today)
      .sort((a, b) => b.date.localeCompare(a.date));
    return {
      byDomain: cetByDomain(tasks, done, from, today),
      latency: effortLatency(tasks, sinceMs),
      lastCheckin: checkins[0] ?? null,
    };
  },
};
