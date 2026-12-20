import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { Coach } from '@/modules/coach/api';
import { eventBus } from '@/data/events/bus';
import { migrateCoachDirty } from '@/data/schemas/coach/dirty';
import type { ParseFn } from '@/data/storage';

const resolver = (): ParseFn<unknown> => (raw) => z.record(z.unknown()).parse(raw);
const D = '2026-12-20';
const tick = () => new Promise((r) => setTimeout(r, 0));

let storage: MemoryStorage;
let coach: Coach;

beforeEach(() => {
  eventBus.clear();
  storage = new MemoryStorage();
  coach = new Coach({ storage, resolveSource: resolver });
});

async function runCount(fn: () => Promise<unknown>): Promise<number> {
  let n = 0;
  const off = eventBus.on('coach.assessment.ready', () => { n++; });
  await fn();
  off();
  return n;
}

describe('Coach — dirty flags (J1)', () => {
  it('au démarrage (abonnement seul) : aucune règle ne tourne', async () => {
    const n = await runCount(async () => { const off = coach.subscribe(); await tick(); off(); });
    expect(n).toBe(0);
    expect(await storage.get(`coach.dirty.${D}`, migrateCoachDirty)).toBeNull();
  });

  it('saisies : marquent leur domaine + cross, sans calcul', async () => {
    const off = coach.subscribe();
    const n = await runCount(async () => {
      eventBus.emit('meal.logged', { mealId: 'm', date: D });
      await tick();
      eventBus.emit('measurement.recorded', { measurementId: D, date: D });
      await tick();
    });
    off();
    expect(n).toBe(0);
    expect((await storage.get(`coach.dirty.${D}`, migrateCoachDirty))?.domains)
      .toEqual(['nutrition', 'anthropo', 'cross']);
  });

  it('day.ended : marque tous les domaines', async () => {
    const off = coach.subscribe();
    eventBus.emit('day.ended', { date: D });
    await tick();
    off();
    expect((await storage.get(`coach.dirty.${D}`, migrateCoachDirty))?.domains)
      .toEqual(['sport', 'nutrition', 'anthropo', 'sleep', 'cross']);
  });

  it('ouverture du Coach, premier passage du jour : calcule les 5 domaines puis lève le drapeau', async () => {
    const n = await runCount(() => coach.runDirty(D));
    expect(n).toBe(5);
    expect(await storage.get(`coach.dirty.${D}`, migrateCoachDirty)).toBeNull();
  });

  it('ouverture suivante sans saisie : rien à recalculer', async () => {
    await coach.runDirty(D);
    expect(await coach.dirtyDomains(D)).toEqual([]);
    expect(await runCount(() => coach.runDirty(D))).toBe(0);
  });

  it('après une saisie : seuls le domaine touché et cross sont recalculés', async () => {
    await coach.runDirty(D);
    await coach.markDirty(D, ['sport']);
    expect(await coach.dirtyDomains(D)).toEqual(['sport', 'cross']);
    expect(await runCount(() => coach.runDirty(D))).toBe(2);
  });

  it('le drapeau est propre à chaque jour', async () => {
    await coach.runDirty(D);
    await coach.markDirty('2026-12-19', ['sleep']);
    expect(await coach.dirtyDomains(D)).toEqual([]);
  });
});
