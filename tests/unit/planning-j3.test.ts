import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { eventBus } from '@/data/events/bus';
import type { ParseFn } from '@/data/storage';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { buildSchedule } from '@/modules/planning/engine/greedy';
import { isSanctuarized, isDeepWorkTag } from '@/modules/planning/sanctuary';
import { mapPrayers, mapWater, mapTask, assembleTimeline } from '@/modules/planning/timeline';
import { prayerTimesFor } from '@/utils/prayerSchedule';
import { seedPrayerTimes, SEED_PRAYER_COORDS } from '@/utils/seedPrayerTimes';
import { Coach } from '@/modules/coach/api';
import { migrateCoachDirty } from '@/data/schemas/coach/dirty';

const D = '2026-12-21';
function task(id: string, over: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id, date: D, scheduledDate: D, title: id, durationMin: 60, priority: 2,
    domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: null, rrule: null, ...over,
  };
}

describe('Blocs sanctuarisés (J3)', () => {
  it('sport, islam et étiquette Deep Work : sanctuarisés ; le reste non', () => {
    expect(isSanctuarized(task('a', { domain: 'sport' }))).toBe(true);
    expect(isSanctuarized(task('a', { domain: 'islam' }))).toBe(true);
    expect(isSanctuarized(task('a', { tags: ['Deep-Work'] }))).toBe(true);
    expect(isSanctuarized(task('a', { tags: ['travail'] }))).toBe(false);
    expect(isDeepWorkTag('deep work')).toBe(true);
    expect(isDeepWorkTag('deepness')).toBe(false);
  });

  it('un bloc sanctuarisé à heure fixe garde son heure, même en priorité 3', () => {
    const s = buildSchedule(D, [task('sport', { domain: 'sport', priority: 3, timeHHMM: '18:30', durationMin: 90 })]);
    expect(s.slots).toEqual([{ taskId: 'sport', startMin: 1110, endMin: 1200, locked: true }]);
  });

  it('conflit : l\'ancre ordinaire cède, le bloc sanctuarisé reste', () => {
    const s = buildSchedule(D, [
      task('reunion', { priority: 1, timeHHMM: '18:00', durationMin: 60 }),
      task('sport', { domain: 'sport', priority: 2, timeHHMM: '18:30', durationMin: 60 }),
    ]);
    expect(s.slots.map(x => x.taskId)).toEqual(['sport']);
    expect(s.unscheduled).toEqual(['reunion']);
  });

  it('une tâche ordinaire en priorité 2 avec heure reste flexible (non verrouillée)', () => {
    const s = buildSchedule(D, [task('t', { timeHHMM: '15:00' })]);
    expect(s.slots[0]!.locked).toBeUndefined();
    expect(s.slots[0]!.startMin).toBe(360);
  });
});

describe('Timeline unifiée (J3)', () => {
  const times = prayerTimesFor(D, SEED_PRAYER_COORDS);

  it('prayerTimesFor = seedPrayerTimes sans retard (même calcul)', () => {
    expect(times).toEqual(seedPrayerTimes(D));
  });

  it('prières non faites : à venir à l\'heure théorique ; faites : journal', () => {
    const log = { v: 2, id: 'x', date: D, prayers: { sobh: true }, prayerTimes: { sobh: '07:40' } } as never;
    const items = mapPrayers(log, times, D);
    const sobh = items.find(i => i.title === 'Sobh')!;
    const dhuhr = items.find(i => i.title === 'Dhuhr')!;
    expect(items).toHaveLength(7);
    expect([sobh.origin, sobh.done, sobh.startMin]).toEqual(['logged', true, 7 * 60 + 40]);
    expect([dhuhr.origin, dhuhr.done]).toEqual(['planned', false]);
    expect(items.every(i => i.locked)).toBe(true);
  });

  it('sans horaires théoriques : seules les prières faites (comportement antérieur)', () => {
    const log = { v: 2, id: 'x', date: D, prayers: { sobh: true } } as never;
    expect(mapPrayers(log)).toHaveLength(1);
  });

  it('eau : une ligne par prise, à son heure', () => {
    const items = mapWater({ v: 1, id: 'w', date: D, totalMl: 750, entries: [{ timeHHMM: '08:00', ml: 250 }, { timeHHMM: '12:30', ml: 500 }], updatedAt: 0 });
    expect(items.map(i => [i.startMin, i.title])).toEqual([[480, 'Eau · 250 ml'], [750, 'Eau · 500 ml']]);
  });

  it('tâche récurrente : faite si cochée ce jour ; verrouillage repris du créneau', () => {
    const r = task('r', { rrule: 'FREQ=DAILY' });
    expect(mapTask(r, null, true).done).toBe(true);
    expect(mapTask(r, null, false).done).toBe(false);
    expect(mapTask(task('t'), { taskId: 't', startMin: 0, endMin: 60, locked: true }).locked).toBe(true);
  });

  it('même vue : tâches + repas + prières + sport', () => {
    const items = assembleTimeline({
      sessions: [{ id: 's', name: 'Push', startTime: new Date(2026, 11, 21, 18).getTime(), durationMin: 60 } as never],
      meals: [{ id: 'm', date: D, timestamp: new Date(2026, 11, 21, 13).getTime(), name: 'Déjeuner', kcal: 600 } as never],
      prayerLog: null, quran: [], sleep: [], measurement: null, weight: null, journal: [], habits: [],
      tasks: [task('t', { timeHHMM: '10:00' })], schedule: null, date: D, prayerTimes: times,
    });
    const kinds = new Set(items.map(i => i.type));
    for (const k of ['tache', 'nutrition', 'islam', 'sport']) expect(kinds.has(k as never)).toBe(true);
  });
});

describe('Réaction planning.optimized → Coach (J3)', () => {
  const resolver = (): ParseFn<unknown> => (raw) => z.record(z.unknown()).parse(raw);
  let storage: MemoryStorage;
  let coach: Coach;
  beforeEach(() => {
    eventBus.clear();
    storage = new MemoryStorage();
    coach = new Coach({ storage, resolveSource: resolver });
  });

  it('séance sport placée ce jour : sport marqué à recalculer', async () => {
    const t = task(`${D}.1`, { domain: 'sport', timeHHMM: '18:00' });
    await storage.set(`planning.task.${t.id}`, t);
    await storage.set(`planning.schedule.${D}`, buildSchedule(D, [t]));
    const off = coach.subscribe();
    eventBus.emit('planning.optimized', { date: D });
    await new Promise(r => setTimeout(r, 0));
    off();
    expect((await storage.get(`coach.dirty.${D}`, migrateCoachDirty))?.domains).toEqual(['sport', 'cross']);
  });

  it('pas de séance ce jour : rien n\'est marqué', async () => {
    const t = task(`${D}.1`, { timeHHMM: '10:00' });
    await storage.set(`planning.task.${t.id}`, t);
    await storage.set(`planning.schedule.${D}`, buildSchedule(D, [t]));
    expect(await coach.onPlanningOptimized(D)).toBe(false);
    expect(await storage.get(`coach.dirty.${D}`, migrateCoachDirty)).toBeNull();
  });

  it('séance déjà enregistrée ce jour : marqué', async () => {
    await storage.set(`sport.session.${D}.1`, { date: D });
    expect(await coach.onPlanningOptimized(D)).toBe(true);
  });
});

// ── Actions de tâche (swipe + notification) ────────────────────────────────
import { _setStorageForTest, _resetStorage } from '@/data/storage/storageService';
import { Planner } from '@/modules/planning/api';
import { TaskActionService } from '@/services/taskActionService';
import { TaskDoneService } from '@/services/taskDoneService';
import {
  TaskNotificationService, _setNotificationsPortForTest, TASK_CATEGORY,
  type NotificationsPort, type TaskNotificationResponse,
} from '@/services/taskNotificationService';
import { afterEach, vi } from 'vitest';

function fakePort() {
  const scheduled: Array<{ identifier: string; content: { data?: Record<string, unknown> | null }; at: Date }> = [];
  const port: NotificationsPort & { scheduled: typeof scheduled; dismissed: string[] } = {
    scheduled, dismissed: [],
    setNotificationCategoryAsync: vi.fn(async () => null),
    getAllScheduledNotificationsAsync: async () => scheduled.map(s => ({ identifier: s.identifier, content: s.content })),
    cancelScheduledNotificationAsync: async (id) => { const i = scheduled.findIndex(s => s.identifier === id); if (i >= 0) scheduled.splice(i, 1); },
    scheduleNotificationAsync: async (req) => { const id = `n${scheduled.length + 1}`; scheduled.push({ identifier: id, content: { data: req.content.data as never }, at: req.trigger.date }); return id; },
    dismissNotificationAsync: async (id) => { port.dismissed.push(id); },
    addNotificationResponseReceivedListener: () => ({ remove: () => {} }),
  };
  return port;
}
const resp = (actionIdentifier: string, taskId: string, date = D): TaskNotificationResponse =>
  ({ actionIdentifier, notification: { request: { identifier: 'n1', content: { data: { kind: TASK_CATEGORY, taskId, date } } } } });

describe('Actions de tâche : Fait / Reporter (J3)', () => {
  let storage: MemoryStorage;
  let planner: Planner;
  beforeEach(() => {
    eventBus.clear();
    storage = new MemoryStorage();
    _setStorageForTest(storage);
    planner = new Planner(storage);
  });
  afterEach(() => { _resetStorage(); _setNotificationsPortForTest(null); });

  it('Fait : tâche ponctuelle → status done ; occurrence récurrente → coche du jour, série active', async () => {
    await planner.saveTask(task('p', { timeHHMM: '10:00' }));
    await planner.saveTask(task('r', { rrule: 'FREQ=DAILY', timeHHMM: '07:00' }));
    expect(await TaskActionService.complete('p', D)).toBe(true);
    expect(await TaskActionService.complete('r', D)).toBe(true);
    expect(await TaskActionService.complete('r', D)).toBe(true); // idempotent
    expect((await planner.getTask('p'))?.status).toBe('done');
    expect((await planner.getTask('r'))?.status).toBe('active');
    expect((await TaskDoneService.getByDate(D)).has('r')).toBe(true);
  });

  it('Fait : tâche absente → false', async () => {
    expect(await TaskActionService.complete('absente', D)).toBe(false);
  });

  it('Reporter +15 : nouvelle heure, scheduler relancé (planning.optimized)', async () => {
    await planner.saveTask(task('p', { priority: 1, timeHHMM: '10:00', durationMin: 30 }));
    await planner.optimize(D);
    const seen: string[] = [];
    eventBus.on('planning.optimized', ({ date }) => { seen.push(date); });
    expect(await TaskActionService.postpone('p', D, 15)).toBe(true);
    expect((await planner.getTask('p'))?.timeHHMM).toBe('10:15');
    expect((await planner.getSchedule(D))?.slots[0]).toMatchObject({ startMin: 615, endMin: 645 });
    expect(seen).toEqual([D]);
  });

  it('Reporter refusé : occurrence récurrente, dépassement de minuit, tâche sans heure ni créneau', async () => {
    await planner.saveTask(task('r', { rrule: 'FREQ=DAILY', timeHHMM: '07:00' }));
    await planner.saveTask(task('tard', { timeHHMM: '23:50', durationMin: 10 }));
    await planner.saveTask(task('libre'));
    expect(await TaskActionService.postpone('r', D, 15)).toBe(false);
    expect(await TaskActionService.postpone('tard', D, 15)).toBe(false);
    expect(await TaskActionService.postpone('libre', D, 15)).toBe(false);
  });

  it('réponse de notification « done » : écrit en base et retire la notification', async () => {
    const port = fakePort();
    _setNotificationsPortForTest(port);
    await planner.saveTask(task('p', { timeHHMM: '10:00' }));
    expect(await TaskNotificationService.handleResponse(resp('done', 'p'))).toBe('done');
    expect((await planner.getTask('p'))?.status).toBe('done');
    expect(port.dismissed).toEqual(['n1']);
  });

  it('réponse étrangère (autre notification, ouverture simple) : ignorée', async () => {
    const port = fakePort();
    _setNotificationsPortForTest(port);
    await planner.saveTask(task('p', { timeHHMM: '10:00' }));
    const other = { actionIdentifier: 'done', notification: { request: { identifier: 'x', content: { data: { foo: 1 } } } } };
    expect(await TaskNotificationService.handleResponse(other)).toBeNull();
    expect(await TaskNotificationService.handleResponse(resp('expo.modules.notifications.actions.DEFAULT', 'p'))).toBeNull();
    expect((await planner.getTask('p'))?.status).toBe('active');
    expect(port.dismissed).toEqual([]);
  });

  it('rappels : un par créneau futur non fait, remplacés à chaque replanification', async () => {
    const port = fakePort();
    _setNotificationsPortForTest(port);
    await planner.saveTask(task('a', { priority: 1, timeHHMM: '08:00', durationMin: 30 }));
    await planner.saveTask(task('b', { priority: 1, timeHHMM: '14:00', durationMin: 30 }));
    await planner.saveTask(task('c', { priority: 1, timeHHMM: '16:00', durationMin: 30, status: 'done' }));
    await planner.optimize(D);
    const now = new Date(2026, 11, 21, 12, 0);
    expect(await TaskNotificationService.rescheduleForDate(D, now)).toBe(1);
    expect(await TaskNotificationService.rescheduleForDate(D, now)).toBe(1);
    expect(port.scheduled).toHaveLength(1);
    expect(port.scheduled[0]!.at).toEqual(new Date(2026, 11, 21, 14, 0));
    expect(port.scheduled[0]!.content.data).toMatchObject({ taskId: 'b', date: D });
  });
});
