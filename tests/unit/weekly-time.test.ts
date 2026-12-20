import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { _setStorageForTest, getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import {
  computeTimeFrame, isoWeekStart, periodRange, shiftPeriod, type TimeInputs,
} from '@/modules/time/timeFrame';
import { WeeklyTimeService } from '@/services/weeklyTimeService';
import { TaskDoneService } from '@/services/taskDoneService';
import { assembleInventory } from '@/modules/tasks/inventory';

const MON = '2026-12-14';
const SUN = '2026-12-20';

function task(id: string, over: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id, date: MON, scheduledDate: MON, title: id, durationMin: 60, priority: 2,
    domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: null, rrule: null, ...over,
  };
}
const inputs = (tasks: ScheduleTaskLatest[], extra: Partial<TimeInputs> = {}): TimeInputs =>
  ({ tasks, doneByDate: new Map(), sleepByDate: new Map(), ...extra });

describe('Semaines et périodes', () => {
  it('isoWeekStart : lundi de la semaine, dimanche compris', () => {
    expect(isoWeekStart('2026-12-20')).toBe(MON);
    expect(isoWeekStart(MON)).toBe(MON);
    expect(isoWeekStart('2027-01-01')).toBe('2026-12-28');
  });
  it('periodRange : mois de février bissextile et année', () => {
    expect(periodRange('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodRange('year', '2026-06-01')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });
  it('shiftPeriod : mois précédent et suivant', () => {
    expect(shiftPeriod('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftPeriod('month', '2026-01-15', 1)).toBe('2026-02-01');
    expect(shiftPeriod('week', '2026-12-17', 1)).toBe('2026-12-21');
  });
});

describe('computeTimeFrame (J2)', () => {
  it('ne compte que les tâches planifiées dans la période', () => {
    const f = computeTimeFrame(MON, SUN, inputs([
      task('a', { timeCategory: 'production', durationMin: 120 }),
      task('hors', { timeCategory: 'production', scheduledDate: '2026-12-21' }),
    ]));
    expect(f.T_production).toBe(2);
    expect(f.planned).toBe(1);
  });

  it('occurrences RRULE : chaque jour compte, cochées par jour', () => {
    const t = task('r', { rrule: 'FREQ=DAILY', timeCategory: 'friction', durationMin: 30 });
    const f = computeTimeFrame(MON, SUN, inputs([t], {
      doneByDate: new Map([[MON, new Set(['r'])], ['2026-12-15', new Set(['r'])]]),
    }));
    expect(f.planned).toBe(7);
    expect(f.completed).toBe(2);
    expect(f.T_friction).toBe(3.5);
  });

  it('C_et = cochées / planifiées ; annulées exclues ; null si rien de planifié', () => {
    const f = computeTimeFrame(MON, SUN, inputs([
      task('a', { status: 'done' }), task('b'), task('c', { status: 'cancelled' }),
    ]));
    expect(f.planned).toBe(2);
    expect(f.Cet).toBe(0.5);
    expect(computeTimeFrame(MON, SUN, inputs([])).Cet).toBeNull();
  });

  it('alerte C_et : vraie sous 70 %, fausse à 70 % et plus', () => {
    const tasks = (done: number, total: number) =>
      Array.from({ length: total }, (_, i) => task(`t${i}`, { status: i < done ? 'done' : 'active' }));
    expect(computeTimeFrame(MON, SUN, inputs(tasks(6, 10))).alertCet).toBe(true);
    expect(computeTimeFrame(MON, SUN, inputs(tasks(7, 10))).alertCet).toBe(false);
    expect(computeTimeFrame(MON, SUN, inputs([])).alertCet).toBe(false);
  });

  it('alerte friction : vraie au-delà de 15 h/semaine, fausse à 15 h', () => {
    const fric = (min: number) => inputs([task('f', { timeCategory: 'friction', durationMin: min })]);
    expect(computeTimeFrame(MON, SUN, fric(15 * 60 + 1)).alertFriction).toBe(true);
    expect(computeTimeFrame(MON, SUN, fric(15 * 60)).alertFriction).toBe(false);
  });

  it('seuil de friction proportionné : 15/7 h pour un jour', () => {
    const f = computeTimeFrame(MON, MON, inputs([task('f', { timeCategory: 'friction', durationMin: 180 })]));
    expect(f.frictionLimitH).toBe(2.1);
    expect(f.alertFriction).toBe(true);
  });

  it('équation : éveil = 168 − sommeil ; somatique = sommeil + tâches ; reste non classé', () => {
    const sleep = new Map([[MON, 8], ['2026-12-15', 7]]);
    const f = computeTimeFrame(MON, SUN, inputs([
      task('p', { timeCategory: 'production', durationMin: 600 }),
      task('s', { timeCategory: 'somatique', durationMin: 120 }),
    ], { sleepByDate: sleep }));
    expect(f.sommeilH).toBe(15);
    expect(f.T_eveil).toBe(153);
    expect(f.T_somatique).toBe(17);
    expect(f.nonClasseH).toBe(141);
    expect(f.partHorsFriction).toBe(1);
  });
});

describe('WeeklyTimeService — persistance (J2)', () => {
  let storage: MemoryStorage;
  beforeEach(async () => {
    eventBus.clear();
    storage = new MemoryStorage();
    _setStorageForTest(storage);
    await storage.set(`planning.task.${MON}.1`, task(`${MON}.1`, { timeCategory: 'production' }));
  });

  it('summarize : persiste en time.week.{lundi} et émet week.summarized', async () => {
    let emitted: string | null = null;
    eventBus.on('week.summarized', ({ weekStart }) => { emitted = weekStart; });
    const s = await WeeklyTimeService.summarize('2026-12-17');
    expect(s.weekStart).toBe(MON);
    expect(emitted).toBe(MON);
    expect(await storage.get(`time.week.${MON}`, (r) => r)).not.toBeNull();
  });

  it('getWeek : bilan stocké servi sans recalcul', async () => {
    await WeeklyTimeService.summarize(MON);
    await storage.set(`planning.task.${MON}.2`, task(`${MON}.2`, { timeCategory: 'production' }));
    let recomputed = false;
    eventBus.on('week.summarized', () => { recomputed = true; });
    const w = await WeeklyTimeService.getWeek(MON);
    expect(recomputed).toBe(false);
    expect(w.T_production).toBe(1);
  });

  it('task.modified invalide les bilans ; le suivant est recalculé', async () => {
    const off = WeeklyTimeService.subscribe();
    await WeeklyTimeService.summarize(MON);
    await storage.set(`planning.task.${MON}.2`, task(`${MON}.2`, { timeCategory: 'production' }));
    eventBus.emit('task.modified', { taskId: `${MON}.2` });
    await new Promise((r) => setTimeout(r, 0));
    expect(await storage.list('time.week.')).toEqual([]);
    expect((await WeeklyTimeService.getWeek(MON)).T_production).toBe(2);
    off();
  });

  it('day.ended invalide la seule semaine concernée', async () => {
    const off = WeeklyTimeService.subscribe();
    await WeeklyTimeService.summarize(MON);
    await WeeklyTimeService.summarize('2026-12-07');
    eventBus.emit('day.ended', { date: '2026-12-16' });
    await new Promise((r) => setTimeout(r, 0));
    expect(await storage.list('time.week.')).toEqual(['time.week.2026-12-07']);
    off();
  });

  it('getWeeks : 4 semaines glissantes, de la plus ancienne à la plus récente', async () => {
    const ws = await WeeklyTimeService.getWeeks(SUN, 4);
    expect(ws.map(w => w.weekStart)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', MON]);
  });
});

describe('Coches d\'occurrences récurrentes (J2)', () => {
  beforeEach(() => { eventBus.clear(); _setStorageForTest(new MemoryStorage()); });

  it('toggle coche puis décoche, et émet task.modified', async () => {
    let n = 0;
    eventBus.on('task.modified', () => { n++; });
    expect(await TaskDoneService.toggle(MON, 'r')).toBe(true);
    expect((await TaskDoneService.getByDate(MON)).has('r')).toBe(true);
    expect(await TaskDoneService.toggle(MON, 'r')).toBe(false);
    expect((await TaskDoneService.getByDate(MON)).has('r')).toBe(false);
    expect(n).toBe(2);
  });

  it('inventaire : récurrente faite si cochée aujourd\'hui, la série restant active', async () => {
    const r = task('r', { rrule: 'FREQ=DAILY' });
    expect(assembleInventory([r], [], new Set(), new Set(['r']))[0]!.done).toBe(true);
    expect(assembleInventory([r], [], new Set(), new Set())[0]!.done).toBe(false);
    expect(assembleInventory([task('p', { status: 'done' })], [], new Set(), new Set())[0]!.done).toBe(true);
  });

  it('getRange : coches limitées à la période', async () => {
    await TaskDoneService.toggle(MON, 'r');
    await TaskDoneService.toggle('2026-12-25', 'r');
    const m = await TaskDoneService.getRange(MON, SUN);
    expect([...m.keys()]).toEqual([MON]);
    void getStorage;
  });
});
