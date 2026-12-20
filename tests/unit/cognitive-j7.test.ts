import { describe, it, expect } from 'vitest';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { buildSchedule } from '@/modules/planning/engine/greedy';
import { isDeepWork } from '@/modules/planning/sanctuary';
import { computeTimeFrame, deepWorkRatio } from '@/modules/time/timeFrame';
import { migrateWeekTimeSummary } from '@/data/schemas/time/weekTime';
import { generateSequence, scoreRun, isTarget, GRID_CELLS } from '@/modules/cognitive/nback';
import { useAppStore, DEEP_WORK_MIN_DEFAULT } from '@/data/store/appStore';

const D = '2026-12-21';
function task(id: string, o: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id, date: D, scheduledDate: D, title: id, durationMin: 60, priority: 2,
    domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: null, rrule: null, ...o,
  };
}
const deep = (id: string, o: Partial<ScheduleTaskLatest> = {}) => task(id, { tags: ['deep work'], timeCategory: 'production', durationMin: 90, ...o });
const overlaps = (a: { startMin: number; endMin: number }, b: { startMin: number; endMin: number }) => a.startMin < b.endMin && b.startMin < a.endMin;

describe('Blocs Deep Work inviolables (J7)', () => {
  it('Deep Work sans heure : placé avant les tâches de friction, même prioritaires, et verrouillé', () => {
    const s = buildSchedule(D, [
      task('f1', { timeCategory: 'friction', priority: 1, durationMin: 120 }),
      deep('dw', { priority: 3 }),
    ]);
    const dw = s.slots.find((x) => x.taskId === 'dw')!;
    expect(dw.locked).toBe(true);
    expect(s.slots.indexOf(dw)).toBe(0);
  });

  it('aucune friction ne chevauche un bloc Deep Work, ancre comprise', () => {
    const s = buildSchedule(D, [
      deep('dw', { timeHHMM: '09:00', priority: 3 }),
      task('anchor', { timeCategory: 'friction', priority: 1, timeHHMM: '09:30' }),
      ...Array.from({ length: 12 }, (_, i) => task(`f${i}`, { timeCategory: 'friction', durationMin: 45 })),
    ]);
    const dw = s.slots.find((x) => x.taskId === 'dw')!;
    expect(dw).toMatchObject({ startMin: 540, endMin: 630, locked: true });
    expect(s.unscheduled).toContain('anchor');
    for (const sl of s.slots) if (sl.taskId !== 'dw') expect(overlaps(sl, dw), sl.taskId).toBe(false);
  });

  it('tâche ordinaire : non verrouillée, ordre par priorité inchangé', () => {
    const s = buildSchedule(D, [task('a', { priority: 2 }), task('b', { priority: 1 })]);
    expect(s.slots.map((x) => [x.taskId, x.locked])).toEqual([['b', undefined], ['a', undefined]]);
    expect(isDeepWork(task('x'))).toBe(false);
  });
});

describe('Deep Work réel / nominal (J7)', () => {
  it('nominal = planifié, réel = coché ; ratio', () => {
    const f = computeTimeFrame(D, D, {
      tasks: [deep('a', { status: 'done' }), deep('b'), task('c', { timeCategory: 'production', status: 'done' })],
      doneByDate: new Map(), sleepByDate: new Map(),
    });
    expect([f.deepWorkPlannedH, f.deepWorkDoneH]).toEqual([3, 1.5]);
    expect(deepWorkRatio(f.deepWorkDoneH, f.deepWorkPlannedH)).toBe(0.5);
  });
  it('ratio indéfini sans planification ou bilan ancien', () => {
    expect(deepWorkRatio(0, 0)).toBeNull();
    expect(deepWorkRatio(null, null)).toBeNull();
  });
  it('bilan hebdo V1 → V2 : Deep Work inconnu (null), rien d\'autre ne change', () => {
    const v1 = {
      v: 1, weekStart: '2026-12-14', weekEnd: '2026-12-20', computedAt: 1, sommeilH: 50, T_production: 10,
      T_friction: 5, T_slack: 20, T_somatique: 50, T_eveil: 118, nonClasseH: 0, planned: 4, completed: 3,
      Cet: 0.75, partHorsFriction: 0.9, alertFriction: false, alertCet: false,
    };
    expect(migrateWeekTimeSummary(v1)).toEqual({ ...v1, v: 2, deepWorkPlannedH: null, deepWorkDoneH: null });
  });
});

describe('N-Back (J7)', () => {
  const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  it('séquence : positions valides, cibles seulement quand voulu', () => {
    const seq = generateSequence(200, 2, seeded(7));
    expect(seq.every((p) => p >= 0 && p < GRID_CELLS)).toBe(true);
    const targets = seq.filter((_, i) => isTarget(seq, 2, i)).length;
    expect(targets / 198).toBeGreaterThan(0.2);
    expect(targets / 198).toBeLessThan(0.4);
    expect(generateSequence(50, 2, () => 0.99).some((_, i, s) => isTarget(s, 2, i))).toBe(false);
  });

  it('score : réussites, oublis, fausses alertes, rejets corrects', () => {
    const seq = [1, 2, 1, 5, 1, 3];            // cibles aux essais 2 et 4
    const resp = [false, false, true, true, false, false];
    expect(scoreRun(seq, 2, resp)).toEqual({ hits: 1, misses: 1, falseAlarms: 1, correctRejections: 1, accuracy: 0.5 });
    expect(scoreRun(seq, 2, [false, false, true, false, true, false]).accuracy).toBe(1);
  });

  it('désactivé par défaut ; activable', () => {
    expect(useAppStore.getState().nBackEnabled).toBe(false);
    useAppStore.getState().toggleNBack();
    expect(useAppStore.getState().nBackEnabled).toBe(true);
    useAppStore.getState().toggleNBack();
    expect(useAppStore.getState().deepWorkMinMin).toBe(DEEP_WORK_MIN_DEFAULT);
  });
});
