import { getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import { migrateTaskDoneDay, type TaskDoneDayLatest } from '@/data/schemas/planning/taskDone';

const PREFIX = 'planning.done';

// Clé : planning.done.{YYYY-MM-DD} — coches des occurrences de tâches récurrentes.
export const TaskDoneService = {
  async getByDate(date: string): Promise<Set<string>> {
    const storage = await getStorage();
    const rec = await storage.get(`${PREFIX}.${date}`, migrateTaskDoneDay);
    return new Set(rec?.taskIds ?? []);
  },

  /** Coches par jour sur [from, to] inclus. */
  async getRange(from: string, to: string): Promise<Map<string, Set<string>>> {
    const storage = await getStorage();
    const all = await storage.getAll(PREFIX, migrateTaskDoneDay);
    const out = new Map<string, Set<string>>();
    for (const r of all) if (r.date >= from && r.date <= to) out.set(r.date, new Set(r.taskIds));
    return out;
  },

  /** Coche ou décoche l'occurrence du jour `date` ; renvoie le nouvel état. */
  async toggle(date: string, taskId: string): Promise<boolean> {
    const storage = await getStorage();
    const ids = await TaskDoneService.getByDate(date);
    const done = !ids.has(taskId);
    if (done) ids.add(taskId); else ids.delete(taskId);
    const rec: TaskDoneDayLatest = { v: 1, date, taskIds: [...ids].sort() };
    await storage.set(`${PREFIX}.${date}`, rec);
    eventBus.emit('task.modified', { taskId });
    return done;
  },
};
