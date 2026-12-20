import { describe, it, expect } from 'vitest';
import { migrateSleepEntry, SLEEP_ENTRY_LATEST_VERSION } from '@/data/schemas/sleep/sleepEntry';
import {
  computeRecoveryScore, pearson, buildNightDays, sleepPerformanceCorrelation, RECOVERY_WEIGHTS,
} from '@/modules/sleep/recovery';

describe('SleepEntry V3 (J5) : migration sans perte', () => {
  const v1 = { v: 1, id: 'a', date: '2026-12-10', timestamp: 5, durationH: 7.25, quality: 4, note: 'ok', bedtime: '23:00', wakeTime: '06:15' };

  it('V1 → V3 : tous les champs conservés, sleepScore calculé, champs J5 à null', () => {
    const m = migrateSleepEntry(v1);
    expect(SLEEP_ENTRY_LATEST_VERSION).toBe(3);
    expect(m).toMatchObject({ ...v1, v: 3, latencyMin: null, wakeCount: null, depthScore: null, recoveryScore: null });
    expect(m.sleepScore).toBe(Math.round(4 / 5 * 50 + (7.25 - 6) / 3 * 50));
  });

  it('V2 → V3 : sleepScore stocké conservé tel quel', () => {
    const m = migrateSleepEntry({ ...v1, v: 2, sleepScore: 61 });
    expect(m).toMatchObject({ ...v1, v: 3, sleepScore: 61, recoveryScore: null });
  });

  it('V3 valide relu à l\'identique ; valeurs hors bornes refusées', () => {
    const v3 = { ...v1, v: 3, sleepScore: 70, latencyMin: 15, wakeCount: 1, depthScore: 8, recoveryScore: 91 };
    expect(migrateSleepEntry(v3)).toEqual(v3);
    expect(() => migrateSleepEntry({ ...v3, depthScore: 11 })).toThrow();
    expect(() => migrateSleepEntry({ ...v3, recoveryScore: 101 })).toThrow();
  });
});

describe('computeRecoveryScore', () => {
  const good = { durationH: 8, latencyMin: 10, wakeCount: 0, depthScore: 10 };

  it('poids : 35 + 20 + 20 + 25 = 100', () => {
    const w = RECOVERY_WEIGHTS;
    expect(w.duration + w.latency + w.wakes + w.depth).toBe(100);
  });
  it('nuit idéale = 100 ; seuils NSF inclus (latence 30 min, 1 réveil, 7 h) = pleine note hors profondeur', () => {
    expect(computeRecoveryScore(good)).toBe(100);
    expect(computeRecoveryScore({ durationH: 7, latencyMin: 30, wakeCount: 1, depthScore: 0 })).toBe(75);
  });
  it('nuit mauvaise = 0 (4 h, 60 min, 4 réveils, profondeur 0)', () => {
    expect(computeRecoveryScore({ durationH: 4, latencyMin: 60, wakeCount: 4, depthScore: 0 })).toBe(0);
  });
  it('dégradation linéaire : latence 45 min → moitié des 20 points', () => {
    expect(computeRecoveryScore({ ...good, latencyMin: 45 })).toBe(90);
  });
  it('champ manquant → null (pas de score partiel)', () => {
    expect(computeRecoveryScore({ ...good, latencyMin: null })).toBeNull();
    expect(computeRecoveryScore({ ...good, wakeCount: null })).toBeNull();
    expect(computeRecoveryScore({ ...good, depthScore: null })).toBeNull();
  });
});

describe('Corrélation nuit N → lendemain', () => {
  it('pearson : parfaite, inverse, indéfinie', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(pearson([1, 2], [1, 2])).toBeNull();          // < 3 paires
    expect(pearson([1, 2, 3], [5, 5, 5])).toBeNull();    // variance nulle
  });

  it('lignes : nuits notées dans la période, tonnage du jour cumulé, C_et du jour', () => {
    const rows = buildNightDays(
      [
        { date: '2026-12-01', recoveryScore: 40 },
        { date: '2026-12-02', recoveryScore: null },   // non notée : exclue
        { date: '2026-12-03', recoveryScore: 80 },
        { date: '2026-11-01', recoveryScore: 90 },     // hors période
      ],
      [{ date: '2026-12-03', tonnage: 1000 }, { date: '2026-12-03', tonnage: 500 }],
      new Map([['2026-12-01', 0.5]]),
      '2026-11-20', '2026-12-10',
    );
    expect(rows).toEqual([
      { date: '2026-12-01', recoveryScore: 40, tonnage: null, cet: 0.5 },
      { date: '2026-12-03', recoveryScore: 80, tonnage: 1500, cet: null },
    ]);
  });

  it('corrélation : n compte seulement les jours où la mesure existe', () => {
    const c = sleepPerformanceCorrelation([
      { date: 'a', recoveryScore: 40, tonnage: 1000, cet: 0.4 },
      { date: 'b', recoveryScore: 60, tonnage: 2000, cet: null },
      { date: 'c', recoveryScore: 80, tonnage: 3000, cet: 0.8 },
      { date: 'd', recoveryScore: 90, tonnage: null, cet: 0.9 },
    ]);
    expect(c.tonnage).toEqual({ r: expect.closeTo(1), n: 3 });
    expect(c.cet.n).toBe(3);
    expect(c.cet.r).toBeCloseTo(pearson([40, 80, 90], [0.4, 0.8, 0.9])!);
  });
});
