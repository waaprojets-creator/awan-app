import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import type { ParseFn } from '@/data/storage';
import type { CoachContext } from '@/modules/coach/types';
import { loadDefaultRules } from '@/modules/coach/rulesLoader';
import { scoreRule } from '@/modules/coach/engine/scorer';
import { buildDiagnosis, diagnoseSystem, SYSTEM_RULE_IDS } from '@/modules/coach/systemDiagnosis';
import type { RuleLatest } from '@/data/schemas/coach/rule';

// Jeudi 2026-12-17 ; semaine close précédente : lundi 2026-12-07 → dimanche 2026-12-13.
const TODAY = '2026-12-17';
const passthrough: ParseFn<unknown> = (raw) => z.record(z.unknown()).parse(raw);
const RULES = loadDefaultRules();
const rule = (id: string): RuleLatest => {
  const r = RULES.find((x) => x.id === id);
  if (!r) throw new Error(`règle absente : ${id}`);
  return r;
};

let storage: MemoryStorage;
const ctx = (): CoachContext => ({ storage, date: TODAY, resolveSource: () => passthrough, sourceCache: new Map() });
const fire = async (id: string) => (await scoreRule(rule(id), ctx())).triggered;

async function week(weekStart: string, weekEnd: string, o: { friction?: number; slack?: number; cet?: number | null } = {}) {
  await storage.set(`time.week.${weekStart}`, {
    v: 1, weekStart, weekEnd, computedAt: 1, sommeilH: 50, T_production: 40,
    T_friction: o.friction ?? 5, T_slack: o.slack ?? 25, T_somatique: 10, T_eveil: 118, nonClasseH: 0,
    planned: 10, completed: 9, Cet: o.cet === undefined ? 0.9 : o.cet, partHorsFriction: 0.9,
    alertFriction: false, alertCet: false,
  });
}
const lastWeek = (o: Parameters<typeof week>[2]) => week('2026-12-07', '2026-12-13', o);
const curWeek = (o: Parameters<typeof week>[2]) => week('2026-12-14', '2026-12-20', o);

async function sleep7(h: number) {
  for (let i = 0; i < 7; i++) {
    const d = `2026-12-${String(17 - i).padStart(2, '0')}`;
    await storage.set(`sleep.entry.${d}`, { v: 1, id: `s${i}`, date: d, timestamp: 1, durationH: h, quality: 3 });
  }
}
/** Séances : `recent` kg dans les 7 derniers jours, `old` kg chacune pour 3 séances antérieures (28 j). */
async function sessions(recent: number, old: number) {
  await storage.set('sport.session.2026-12-15.a', { date: '2026-12-15', tonnage: recent });
  for (const d of ['2026-11-25', '2026-12-01', '2026-12-08']) await storage.set(`sport.session.${d}.a`, { date: d, tonnage: old });
}
async function prayers(date: string, missed: number) {
  const fard = ['sobh', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const p: Record<string, boolean> = {};
  fard.forEach((f, i) => { p[f] = i >= missed; });
  await storage.set(`islam.prayer.${date}`, { v: 2, date, timezone: 'UTC', prayers: p, savedAt: 1 });
}

beforeEach(() => { storage = new MemoryStorage(); });

describe('Règles système (J4) : chargement et sources', () => {
  it('5 règles cross, chacune avec une source DOI', async () => {
    const { readFileSync } = await import('node:fs');
    for (const id of SYSTEM_RULE_IDS) {
      const raw = JSON.parse(readFileSync(`src/modules/coach/rules/${id}.json`, 'utf-8'));
      expect(raw.domain).toBe('cross');
      expect(raw.source).toMatch(/^https:\/\/doi\.org\/10\./);
      expect(rule(id).requireData).toBe(true);
    }
  });
});

describe('cross.allostatic_load : friction > 15 h ET C_et < 70 % (semaine close)', () => {
  it('déclenchée', async () => { await lastWeek({ friction: 18, cet: 0.5 }); expect(await fire('cross.allostatic_load')).toBe(true); });
  it('non : friction sous la cible', async () => { await lastWeek({ friction: 12, cet: 0.5 }); expect(await fire('cross.allostatic_load')).toBe(false); });
  it('non : C_et correct', async () => { await lastWeek({ friction: 18, cet: 0.8 }); expect(await fire('cross.allostatic_load')).toBe(false); });
  it('non : C_et inconnu (aucune intention planifiée)', async () => { await lastWeek({ friction: 18, cet: null }); expect(await fire('cross.allostatic_load')).toBe(false); });
  it('non : seule la semaine en cours (partielle) dépasse', async () => {
    await lastWeek({ friction: 5, cet: 0.9 }); await curWeek({ friction: 30, cet: 0.1 });
    expect(await fire('cross.allostatic_load')).toBe(false);
  });
  it('non : aucun bilan', async () => { expect(await fire('cross.allostatic_load')).toBe(false); });
});

describe('cross.sleep_performance_overload : sommeil < 6,14 h ET charge −15 %', () => {
  it('déclenchée', async () => { await sleep7(5.5); await sessions(1000, 3000); expect(await fire('cross.sleep_performance_overload')).toBe(true); });
  it('non : bon sommeil', async () => { await sleep7(7.5); await sessions(1000, 3000); expect(await fire('cross.sleep_performance_overload')).toBe(false); });
  it('non : charge stable', async () => { await sleep7(5.5); await sessions(3000, 3000); expect(await fire('cross.sleep_performance_overload')).toBe(false); });
  it('non : aucune séance cette semaine (pas une baisse mesurée)', async () => {
    await sleep7(5.5);
    for (const d of ['2026-11-25', '2026-12-01', '2026-12-08']) await storage.set(`sport.session.${d}.a`, { date: d, tonnage: 3000 });
    expect(await fire('cross.sleep_performance_overload')).toBe(false);
  });
});

describe('cross.recovery_deficit : T_slack < 10 h ET sommeil < 7 h', () => {
  it('déclenchée', async () => { await lastWeek({ slack: 6 }); await sleep7(6.5); expect(await fire('cross.recovery_deficit')).toBe(true); });
  it('non : temps libre suffisant', async () => { await lastWeek({ slack: 22 }); await sleep7(6.5); expect(await fire('cross.recovery_deficit')).toBe(false); });
  it('non : sommeil suffisant', async () => { await lastWeek({ slack: 6 }); await sleep7(7.5); expect(await fire('cross.recovery_deficit')).toBe(false); });
  it('non : aucune nuit enregistrée', async () => { await lastWeek({ slack: 6 }); expect(await fire('cross.recovery_deficit')).toBe(false); });
});

describe('cross.prayers_missed : > 2 prières obligatoires manquées sur 7 jours', () => {
  it('déclenchée (3 manquées)', async () => {
    await prayers('2026-12-12', 2); await prayers('2026-12-15', 1);
    expect(await fire('cross.prayers_missed')).toBe(true);
  });
  it('non : 2 manquées', async () => { await prayers('2026-12-15', 2); expect(await fire('cross.prayers_missed')).toBe(false); });
  it('non : le jour courant (prières à venir) ne compte pas', async () => {
    await prayers(TODAY, 5);
    expect(await fire('cross.prayers_missed')).toBe(false);
  });
  it('non : manquées hors fenêtre de 7 jours', async () => { await prayers('2026-12-08', 5); expect(await fire('cross.prayers_missed')).toBe(false); });
  it('non : aucun journal', async () => { expect(await fire('cross.prayers_missed')).toBe(false); });
});

describe('Heures inconnues (aucune tâche classée) : pas de faux positif', () => {
  it('recovery_deficit non déclenchée si production, friction et slack valent 0', async () => {
    await storage.set('time.week.2026-12-07', {
      v: 1, weekStart: '2026-12-07', weekEnd: '2026-12-13', computedAt: 1, sommeilH: 50, T_production: 0,
      T_friction: 0, T_slack: 0, T_somatique: 50, T_eveil: 118, nonClasseH: 0, planned: 0, completed: 0,
      Cet: null, partHorsFriction: 1, alertFriction: false, alertCet: false,
    });
    await sleep7(6.5);
    expect(await fire('cross.recovery_deficit')).toBe(false);
    const d = await diagnoseSystem(RULES, ctx());
    expect([d.metrics.frictionH, d.metrics.slackH, d.metrics.cet]).toEqual([null, null, null]);
  });
});

describe('cross.sleep_intentions : sommeil < 6 h ET C_et < 70 %', () => {
  it('déclenchée', async () => { await sleep7(5.5); await lastWeek({ cet: 0.5 }); expect(await fire('cross.sleep_intentions')).toBe(true); });
  it('non : sommeil ≥ 6 h', async () => { await sleep7(6.5); await lastWeek({ cet: 0.5 }); expect(await fire('cross.sleep_intentions')).toBe(false); });
  it('non : C_et correct', async () => { await sleep7(5.5); await lastWeek({ cet: 0.9 }); expect(await fire('cross.sleep_intentions')).toBe(false); });
});

describe('Diagnostic synthétique (J4)', () => {
  it('cause = règle la plus prioritaire, propositions de toutes les règles déclenchées', async () => {
    await lastWeek({ friction: 19, slack: 6, cet: 0.5 });
    await sleep7(5.5);
    await sessions(1000, 3000);
    await prayers('2026-12-15', 3);
    const d = await diagnoseSystem(RULES, ctx());
    expect(d.triggered).toEqual([...SYSTEM_RULE_IDS]);
    expect(d.cause).toBe('charge allostatique');
    expect(d.proposals[0]).toBe('déléguer ou supprimer une tâche de friction');
    expect(d.proposals).toContain('semaine de décharge');
    expect(d.metrics).toMatchObject({ frictionH: 19, slackH: 6, cet: 0.5, prayersMissed: 3 });
    expect(d.metrics.sleepDebtH).toBeCloseTo(10.5);
    expect(d.metrics.loadChange).toBeCloseTo(1000 / 7 / (10000 / 28) - 1);
    expect(d.facts).toEqual(expect.arrayContaining(['4,0 h de friction au-delà de la cible', 'intentions tenues 50 %', 'dette de sommeil 10,5 h', '3 prières manquées']));
  });

  it('système sain : aucune cause, aucune proposition', async () => {
    await lastWeek({ friction: 8, slack: 25, cet: 0.95 });
    await sleep7(7.5);
    const d = await diagnoseSystem(RULES, ctx());
    expect(d.triggered).toEqual([]);
    expect(d.cause).toBeNull();
    expect(d.proposals).toEqual([]);
    expect(d.metrics.sleepDebtH).toBe(0);
    expect(d.facts).toContain('friction 8,0 h');
  });

  it('aucune donnée : mesures nulles, pas de phrase inventée', () => {
    const d = buildDiagnosis({ frictionH: null, slackH: null, cet: null, sleepDebtH: null, loadChange: null, prayersMissed: null }, []);
    expect(d.facts).toEqual([]);
    expect(d.cause).toBeNull();
  });
});
