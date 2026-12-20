import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { Coach } from '@/modules/coach/api';
import type { ParseFn } from '@/data/storage';

// Sur téléphone, chaque appel au stockage est un aller-retour SQLite (plusieurs ms).
// Une passe du Coach lisait les repas un par un (930 get) et relisait les séances
// à chaque règle évaluée en parallèle : ~28 s sur émulateur (J1). Garde : chaque
// source n'est lue qu'une fois par passe, et jamais fiche par fiche.

const resolver = (): ParseFn<unknown> => (raw) => z.record(z.unknown()).parse(raw);
const D = '2026-12-20';

async function seeded(): Promise<MemoryStorage> {
  const s = new MemoryStorage();
  for (let i = 0; i < 10; i++) {
    const date = `2026-12-${String(10 + i).padStart(2, '0')}`;
    await s.set(`nutrition.meal.${date}.${i}`, { date, kcal: 1800, p: 120, c: 200, f: 60 });
    await s.set(`sleep.entry.${date}`, { date, durationH: 6 });
    await s.set(`sport.workoutLog.${date}`, { date, rpe: 8, volume: 1000 });
    await s.set(`sport.session.${date}.${i}`, { date, exercises: [] });
    await s.set(`anthropo.measurement.${date}`, { date, waistCm: 85 });
  }
  return s;
}

function counting(storage: MemoryStorage) {
  const calls: Array<[string, string]> = [];
  const proxy = new Proxy(storage, {
    get(t, prop, r) {
      const v = Reflect.get(t, prop, r);
      if (typeof v !== 'function') return v;
      return (...args: unknown[]) => { calls.push([String(prop), String(args[0])]); return v.apply(t, args); };
    },
  });
  return { proxy, calls };
}

describe('Coach — lectures du stockage par passe', () => {
  it('runAll : une seule lecture groupée par source, aucun get() de fiche', async () => {
    const { proxy, calls } = counting(await seeded());
    await new Coach({ storage: proxy, resolveSource: resolver }).runAll(D);

    const perSource = new Map<string, number>();
    for (const [m, k] of calls) if (m === 'getAll') perSource.set(k, (perSource.get(k) ?? 0) + 1);
    expect(perSource.size).toBeGreaterThan(0);
    for (const [source, n] of perSource) expect([source, n]).toEqual([source, 1]);

    const dataGets = calls.filter(([m, k]) => (m === 'get' || m === 'list') && !k.startsWith('coach.'));
    expect(dataGets).toEqual([]);
  });

  it('passes distinctes : la source est relue (pas de cache périmé entre deux passes)', async () => {
    const { proxy, calls } = counting(await seeded());
    const coach = new Coach({ storage: proxy, resolveSource: resolver });
    await coach.run('nutrition', D);
    await coach.run('nutrition', D);
    expect(calls.filter(([m, k]) => m === 'getAll' && k === 'nutrition.meal')).toHaveLength(2);
  });
});
