import type { Signal } from '@/data/schemas/coach/signal';
import type { RuleLatest } from '@/data/schemas/coach/rule';
import type { CoachContext } from './types';
import { analyzeSignalDetailed } from './engine/analyzer';
import { scoreRule } from './engine/scorer';
import { SYSTEM_WEEK_SOURCE, PRAYERS_MISSED_SOURCE } from './engine/virtualSources';

/**
 * Diagnostic synthétique du système (J4), affiché en tête de l'écran Coach.
 * Mêmes signaux et mêmes règles que le moteur : aucun chiffre ne diffère
 * entre la synthèse et les cartes de règles.
 */

/** Ordre = priorité de la cause retenue (la plus systémique d'abord). */
export const SYSTEM_RULE_IDS = [
  'cross.allostatic_load',
  'cross.sleep_performance_overload',
  'cross.recovery_deficit',
  'cross.sleep_intentions',
  'cross.prayers_missed',
] as const;
export type SystemRuleId = (typeof SYSTEM_RULE_IDS)[number];

const CAUSE: Record<SystemRuleId, string> = {
  'cross.allostatic_load': 'charge allostatique',
  'cross.sleep_performance_overload': 'surcharge (sommeil et entraînement)',
  'cross.recovery_deficit': 'déficit de récupération',
  'cross.sleep_intentions': 'sommeil insuffisant',
  'cross.prayers_missed': 'dérive axiologique',
};

const PROPOSAL: Record<SystemRuleId, string> = {
  'cross.allostatic_load': 'déléguer ou supprimer une tâche de friction',
  'cross.sleep_performance_overload': 'semaine de décharge',
  'cross.recovery_deficit': 'bloquer un créneau libre',
  'cross.sleep_intentions': 'planifier moins d\'intentions',
  'cross.prayers_missed': 'sanctuariser les prières dans le planning',
};

/** Cibles système AWAN (CLAUDE.md) ; sommeil minimal 7 h, comme sleep.short_avg. */
const FRICTION_TARGET_H = 15;
const SLEEP_MIN_H = 7;
const SLEEP_WINDOW_D = 7;

export interface SystemMetrics {
  /** Dernière semaine close ; null = pas de bilan. */
  frictionH: number | null;
  slackH: number | null;
  cet: number | null;
  /** Dette de sommeil sur 7 nuits par rapport à 7 h ; null = aucune nuit. */
  sleepDebtH: number | null;
  /** Variation de charge d'entraînement 7 j vs 28 j (−0,15 = −15 %) ; null = pas de séance. */
  loadChange: number | null;
  /** Prières obligatoires manquées sur 7 jours journalisés ; null = aucun journal. */
  prayersMissed: number | null;
}

export interface SystemDiagnosis {
  metrics: SystemMetrics;
  facts: string[];
  triggered: SystemRuleId[];
  cause: string | null;
  proposals: string[];
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const h1 = (x: number) => `${x.toFixed(1).replace('.', ',')} h`;

/** Pure : phrases de synthèse à partir des mesures et des règles déclenchées. */
export function buildDiagnosis(metrics: SystemMetrics, triggered: SystemRuleId[]): SystemDiagnosis {
  const facts: string[] = [];
  const m = metrics;
  if (m.frictionH !== null) {
    const over = m.frictionH - FRICTION_TARGET_H;
    facts.push(over > 0 ? `${h1(over)} de friction au-delà de la cible` : `friction ${h1(m.frictionH)}`);
  }
  if (m.cet !== null) facts.push(`intentions tenues ${pct(m.cet)}`);
  if (m.slackH !== null) facts.push(`temps libre ${h1(m.slackH)}`);
  if (m.loadChange !== null && m.loadChange !== 0) {
    facts.push(`charge d'entraînement ${m.loadChange > 0 ? '+' : '−'}${pct(Math.abs(m.loadChange))}`);
  }
  if (m.sleepDebtH !== null) facts.push(`dette de sommeil ${h1(m.sleepDebtH)}`);
  if (m.prayersMissed !== null) facts.push(`${m.prayersMissed} prière${m.prayersMissed > 1 ? 's' : ''} manquée${m.prayersMissed > 1 ? 's' : ''}`);

  const ordered = SYSTEM_RULE_IDS.filter((id) => triggered.includes(id));
  const first = ordered[0];
  return {
    metrics,
    facts,
    triggered: ordered,
    cause: first ? CAUSE[first] : null,
    proposals: ordered.map((id) => PROPOSAL[id]),
  };
}

const week = (field: string, extra: Record<string, boolean> = {}): Signal => ({
  type: 'latest', source: SYSTEM_WEEK_SOURCE, field, window: { days: 14 }, filter: { complete: true, ...extra },
});

/** Lit les mesures via le moteur et évalue les règles système présentes dans `rules`. */
export async function diagnoseSystem(rules: RuleLatest[], ctx: CoachContext): Promise<SystemDiagnosis> {
  const read = async (s: Signal) => {
    const r = await analyzeSignalDetailed(s, ctx);
    return r.n > 0 ? r.value : null;
  };
  const [frictionH, slackH, cet, sleepAvg, loadRatio, prayersMissed] = await Promise.all([
    read(week('T_friction', { timeKnown: true })),
    read(week('T_slack', { timeKnown: true })),
    read(week('Cet', { cetKnown: true })),
    read({ type: 'avg', source: 'sleep.entry', field: 'durationH', window: { days: SLEEP_WINDOW_D } }),
    read({ type: 'ratio', source: 'sport.session', field: 'tonnage', window: { days: 7 }, ratioWindow: { days: 28 } }),
    read({ type: 'sum', source: PRAYERS_MISSED_SOURCE, field: 'missed', window: { days: 8 } }),
  ]);
  const metrics: SystemMetrics = {
    frictionH, slackH, cet,
    sleepDebtH: sleepAvg === null ? null : Math.max(0, SLEEP_MIN_H - sleepAvg) * SLEEP_WINDOW_D,
    loadChange: loadRatio === null || loadRatio === 0 ? null : loadRatio - 1,
    prayersMissed,
  };
  const systemRules = rules.filter((r): r is RuleLatest & { id: SystemRuleId } =>
    (SYSTEM_RULE_IDS as readonly string[]).includes(r.id));
  const results = await Promise.all(systemRules.map((r) => scoreRule(r, ctx)));
  const triggered = results.filter((r) => r.triggered).map((r) => r.ruleId as SystemRuleId);
  return buildDiagnosis(metrics, triggered);
}
