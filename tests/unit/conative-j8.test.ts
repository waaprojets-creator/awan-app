import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { _setStorageForTest, _resetStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { migrateScheduleTask } from '@/data/schemas/planning/scheduleTask';
import { cetByDomain, effortLatency, depletionScore, DEPLETION_ALERT } from '@/modules/conative/conative';
import { Planner } from '@/modules/planning/api';
import { ConativeService } from '@/services/conativeService';
import { TaskDoneService } from '@/services/taskDoneService';

const H = 3_600_000;
function task(id: string, o: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id, date: '2026-12-14', scheduledDate: '2026-12-14', title: id, durationMin: 30, priority: 2,
    domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: null, rrule: null, ...o,
  };
}

describe('C_et par domaine (J8)', () => {
  it('compte planifié / coché par domaine, récurrences comprises', () => {
    const tasks = [
      task('s', { domain: 'sport', rrule: 'FREQ=DAILY' }),
      task('n', { domain: 'nutrition', status: 'done' }),
      task('n2', { domain: 'nutrition' }),
    ];
    const done = new Map([['2026-12-15', new Set(['s'])], ['2026-12-16', new Set(['s'])]]);
    const r = cetByDomain(tasks, done, '2026-12-14', '2026-12-17');
    expect(r).toEqual([
      { domain: 'sport', planned: 4, completed: 2, cet: 0.5 },
      { domain: 'nutrition', planned: 2, completed: 1, cet: 0.5 },
    ]);
  });
  it('période sans tâche : vide', () => {
    expect(cetByDomain([task('a')], new Map(), '2026-12-01', '2026-12-05')).toEqual([]);
  });
});

describe('Latence à l\'effort (J8)', () => {
  it('médiane création → complétion des tâches ponctuelles horodatées', () => {
    const r = effortLatency([
      task('a', { createdAt: 0, completedAt: 2 * H, status: 'done' }),
      task('b', { createdAt: 0, completedAt: 10 * H, status: 'done' }),
      task('c', { createdAt: 0, completedAt: 4 * H, status: 'done' }),
    ], 0);
    expect(r).toEqual({ n: 3, medianH: 4 });
  });
  it('exclut : sans horodatage (tâche ancienne), récurrente, non terminée, hors fenêtre', () => {
    const r = effortLatency([
      task('old', { status: 'done', completedAt: 5 * H }),
      task('rec', { rrule: 'FREQ=DAILY', createdAt: 0, completedAt: H }),
      task('open', { createdAt: 0, completedAt: null }),
      task('before', { createdAt: 0, completedAt: H }),
    ], 2 * H);
    expect(r).toEqual({ n: 0, medianH: null });
  });
  it('Planner.saveTask horodate la complétion et l\'efface à la réouverture', async () => {
    const storage = new MemoryStorage();
    const p = new Planner(storage);
    await p.saveTask(task('a', { status: 'done' }), 1000);
    expect((await p.getAllTasks())[0]!.completedAt).toBe(1000);
    await p.saveTask({ ...(await p.getAllTasks())[0]!, status: 'done' }, 5000);
    expect((await p.getAllTasks())[0]!.completedAt).toBe(1000);
    await p.saveTask({ ...(await p.getAllTasks())[0]!, status: 'active' }, 6000);
    expect((await p.getAllTasks())[0]!.completedAt).toBeNull();
  });
  it('tâche V5 antérieure à J8 : reste valide sans horodatage', () => {
    const t = task('x');
    expect(migrateScheduleTask(t)).toEqual(t);
  });
});

describe('Fatigue décisionnelle (J8)', () => {
  it('score 0–100 et seuil d\'alerte', () => {
    expect(depletionScore({ drained: 1, focus: 1, resist: 1 })).toBe(0);
    expect(depletionScore({ drained: 5, focus: 5, resist: 5 })).toBe(100);
    expect(depletionScore({ drained: 4, focus: 4, resist: 4 })).toBe(DEPLETION_ALERT);
    expect(depletionScore({ drained: 3, focus: 4, resist: 4 }) >= DEPLETION_ALERT).toBe(false);
  });
});

describe('ConativeService (intégration)', () => {
  beforeEach(() => { eventBus.clear(); _setStorageForTest(new MemoryStorage()); });
  afterEach(() => { _resetStorage(); });

  it('résumé : domaines, latence, dernier relevé de la semaine', async () => {
    const storage = new MemoryStorage();
    _setStorageForTest(storage);
    const p = new Planner(storage);
    const created = new Date(2026, 11, 15, 8).getTime();
    await p.saveTask(task('a', { domain: 'sport', scheduledDate: '2026-12-15', createdAt: created, status: 'done' }), created + 3 * H);
    await p.saveTask(task('r', { domain: 'islam', scheduledDate: '2026-12-15', rrule: 'FREQ=DAILY' }));
    await TaskDoneService.toggle('2026-12-16', 'r');
    await ConativeService.saveCheckin({ drained: 5, focus: 4, resist: 3 }, new Date(2026, 11, 18, 21));
    const s = await ConativeService.summary('2026-12-20');
    expect(s.byDomain.map((d) => [d.domain, d.completed, d.planned])).toEqual([['islam', 1, 6], ['sport', 1, 1]]);
    expect(s.latency).toEqual({ n: 1, medianH: 3 });
    expect(s.lastCheckin?.score).toBe(75);
    expect((await ConativeService.summary('2026-12-30')).lastCheckin).toBeNull();
  });
});
