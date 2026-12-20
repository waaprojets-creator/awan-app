import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { _setStorageForTest, _resetStorage } from '@/data/storage/storageService';
import { isLocalOnlyKey } from '@/data/storage/localOnly';
import { FINANCE_PROFILE_KEY } from '@/data/schemas/finance/financeProfile';
import { eventBus } from '@/data/events/bus';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import {
  computeVhn, computeRunway, shouldDelegate, delegationCandidates, DAYS_PER_MONTH,
} from '@/modules/finance/econometrics';
import { computeTimeFrame } from '@/modules/time/timeFrame';
import { mapTask } from '@/modules/planning/timeline';
import { FinanceService } from '@/services/financeService';
import { Planner } from '@/modules/planning/api';
import { TaskDoneService } from '@/services/taskDoneService';

function task(id: string, o: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id, date: '2026-12-10', scheduledDate: '2026-12-10', title: id, durationMin: 60, priority: 2,
    domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: 'friction', rrule: null,
    delegationCostPerHour: 20, ...o,
  };
}

describe('VHN et runway', () => {
  it('VHN = revenu / heures de production ramenées au mois', () => {
    expect(computeVhn(3000, 100, DAYS_PER_MONTH)).toBeCloseTo(30);
    expect(computeVhn(3000, 50, 15)).toBeCloseTo(3000 / (50 * DAYS_PER_MONTH / 15));
  });
  it('VHN indéfinie : revenu non saisi, aucune heure, période vide', () => {
    expect(computeVhn(null, 100, 30)).toBeNull();
    expect(computeVhn(3000, 0, 30)).toBeNull();
    expect(computeVhn(3000, 10, 0)).toBeNull();
  });
  it('runway = épargne / dépenses ; indéfini si non saisi ou dépenses nulles', () => {
    expect(computeRunway(12000, 2000)).toBe(6);
    expect(computeRunway(null, 2000)).toBeNull();
    expect(computeRunway(12000, 0)).toBeNull();
  });
  it('production réelle = occurrences cochées seulement', () => {
    const f = computeTimeFrame('2026-12-10', '2026-12-10', {
      tasks: [task('a', { timeCategory: 'production', status: 'done' }), task('b', { timeCategory: 'production' })],
      doneByDate: new Map(), sleepByDate: new Map(),
    });
    expect([f.T_production, f.productionDoneH]).toEqual([2, 1]);
  });
});

describe('Délégation : VHN / coût > 1', () => {
  it('déclenchée : friction active, coût < VHN', () => {
    expect(shouldDelegate(task('a'), 30)).toBe(true);
  });
  it('non : coût ≥ VHN, pas friction, terminée, coût absent, VHN inconnue', () => {
    expect(shouldDelegate(task('a', { delegationCostPerHour: 30 }), 30)).toBe(false);
    expect(shouldDelegate(task('a', { timeCategory: 'production' }), 30)).toBe(false);
    expect(shouldDelegate(task('a', { status: 'done' }), 30)).toBe(false);
    expect(shouldDelegate(task('a', { delegationCostPerHour: null }), 30)).toBe(false);
    expect(shouldDelegate(task('a', { delegationCostPerHour: undefined }), 30)).toBe(false);
    expect(shouldDelegate(task('a'), null)).toBe(false);
  });
  it('candidats triés par gain par occurrence', () => {
    const c = delegationCandidates([task('court', { durationMin: 30 }), task('long', { durationMin: 120 }), task('cher', { delegationCostPerHour: 40 })], 30);
    expect(c.map((x) => [x.task.id, x.gainPerOccurrence])).toEqual([['long', 20], ['court', 5]]);
  });
  it('timeline : badge « À déléguer » porté par la tâche', () => {
    expect(mapTask(task('a'), null, false, 30).delegate).toBe(true);
    expect(mapTask(task('a'), null, false, 10).delegate).toBe(false);
    expect(mapTask(task('a'), null).delegate).toBe(false);
  });
});

describe('FinanceService (intégration)', () => {
  let storage: MemoryStorage;
  beforeEach(() => { eventBus.clear(); storage = new MemoryStorage(); _setStorageForTest(storage); });
  afterEach(() => { _resetStorage(); });

  it('VHN depuis le profil et les tâches de production cochées des 30 derniers jours', async () => {
    const planner = new Planner(storage);
    await planner.saveTask(task('p', { timeCategory: 'production', durationMin: 600, scheduledDate: '2026-12-10', status: 'done' }));
    await planner.saveTask(task('r', { timeCategory: 'production', durationMin: 60, rrule: 'FREQ=DAILY', scheduledDate: '2026-12-10', status: 'active' }));
    await TaskDoneService.toggle('2026-12-11', 'r');
    await FinanceService.saveProfile({ monthlyNetIncome: 3000, liquidSavings: 9000, monthlyExpenses: 1500 });
    const e = await FinanceService.econometrics('2026-12-20');
    expect(e.productionH).toBe(11);
    expect(e.vhn).toBeCloseTo(3000 / (11 * DAYS_PER_MONTH / 30));
    expect(e.runwayMonths).toBe(6);
  });
});

describe('Audit local-only (J6) : aucune donnée financière ne quitte l\'appareil', () => {
  it('la clé du profil est locale', () => {
    expect(isLocalOnlyKey(FINANCE_PROFILE_KEY)).toBe(true);
    expect(isLocalOnlyKey('planning.task.x')).toBe(false);
  });

  it('sauvegarde (exportAll) sans données financières ; restauration (importAll) les ignore', async () => {
    const s = new MemoryStorage();
    await s.set(FINANCE_PROFILE_KEY, { v: 1, monthlyNetIncome: 1, liquidSavings: 1, monthlyExpenses: 1, updatedAt: 1 });
    await s.set('planning.task.a', { id: 'a' });
    const backup = JSON.parse(await s.exportAll());
    expect(Object.keys(backup.data)).toEqual(['planning.task.a']);
    const t = new MemoryStorage();
    await t.importAll({ [FINANCE_PROFILE_KEY]: { v: 1 }, 'x.y': 1 });
    expect(await t.list('finance.')).toEqual([]);
  });

  it('les 4 implémentations de stockage filtrent export et import', () => {
    for (const f of ['src/data/storage/MemoryStorage.ts', 'src/data/storage/IndexedDBStorage.ts', 'src/data/storage/SqliteStorage.ts', 'src/modules/coach/localStorageAdapter.ts']) {
      const src = readFileSync(f, 'utf-8');
      const exportBody = src.slice(src.indexOf('async exportAll'), src.indexOf('async importAll'));
      const importBody = src.slice(src.indexOf('async importAll'));
      expect(exportBody, f).toMatch(/isLocalOnlyKey\(/);
      expect(importBody.slice(0, 400), f).toMatch(/isLocalOnlyKey\(/);
    }
  });

  it('aucun appel réseau dans le code financier', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const e of readdirSync(d)) { const p = join(d, e); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
    walk('src/modules/finance');
    walk('src/data/schemas/finance');
    files.push('src/services/financeService.ts', 'src/screens/EconometrieScreen.tsx', 'src/data/storage/localOnly.ts');
    for (const f of files) {
      expect(readFileSync(f, 'utf-8'), f).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|axios|expo-sharing|Sharing\.|navigator\.sendBeacon/);
    }
  });

  it('la clé financière n\'apparaît que dans son schéma, le registre et la liste locale (l\'événement finance.updated ne porte aucune donnée)', () => {
    const hits: string[] = [];
    const walk = (d: string) => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(p) && /'finance\.(?!updated')/.test(readFileSync(p, 'utf-8'))) hits.push(p.replace(/\\/g, '/')); } };
    walk('src');
    expect(hits.sort()).toEqual(['src/data/migrations/registry.ts', 'src/data/schemas/finance/financeProfile.ts', 'src/data/storage/localOnly.ts']);
  });
});
