import { getStorage } from '@/data/storage/storageService';
import { Planner } from '@/modules/planning/api';
import { TaskDoneService } from './taskDoneService';

const MIN_PER_DAY = 1440;
const pad = (n: number) => String(n).padStart(2, '0');
const minToHHMM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const hhmmToMin = (h: string) => { const [a, b] = h.split(':').map(Number); return (a ?? 0) * 60 + (b ?? 0); };

/**
 * Actions sur une tâche planifiée, partagées par le swipe de la timeline et les
 * actions de notification (J3). Aucune dépendance à l'interface.
 */
export const TaskActionService = {
  /** Marque l'occurrence du jour comme faite (idempotent). Renvoie false si la tâche n'existe plus. */
  async complete(taskId: string, date: string): Promise<boolean> {
    const planner = new Planner(await getStorage());
    const t = await planner.getTask(taskId);
    if (!t) return false;
    if (t.rrule) {
      if (!(await TaskDoneService.getByDate(date)).has(taskId)) await TaskDoneService.toggle(date, taskId);
    } else if (t.status !== 'done') {
      await planner.saveTask({ ...t, status: 'done' });
    }
    return true;
  },

  /**
   * Reporte une tâche ponctuelle de `minutes` à partir de son créneau actuel,
   * puis relance le scheduler du jour (planning.optimized → notifications).
   * Refusé (false) pour une occurrence de série : décaler une seule occurrence
   * demanderait une exception de série, non gérée par le schéma V5.
   */
  async postpone(taskId: string, date: string, minutes: number): Promise<boolean> {
    const storage = await getStorage();
    const planner = new Planner(storage);
    const t = await planner.getTask(taskId);
    if (!t || t.rrule || t.status !== 'active') return false;
    const slot = (await planner.getSchedule(date))?.slots.find(s => s.taskId === taskId);
    const current = slot?.startMin ?? (t.timeHHMM ? hhmmToMin(t.timeHHMM) : null);
    if (current === null) return false;
    const next = current + minutes;
    if (next + t.durationMin > MIN_PER_DAY) return false;
    await planner.saveTask({ ...t, timeHHMM: minToHHMM(next) });
    await planner.optimize(date);
    return true;
  },
};
