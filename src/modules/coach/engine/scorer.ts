import type { Condition } from '@/data/schemas/coach/signal';
import type { Rule } from '@/data/schemas/coach/rule';
import type { RuleResult } from '@/data/schemas/coach/assessment';
import type { CoachContext } from '../types';
import { analyzeSignalDetailed } from './analyzer';

/**
 * Evaluates a rule's condition against its analyzed signal value.
 * Returns a RuleResult — `triggered: true` means the rule's condition matched
 * (e.g. "calories > 3000" evaluated to true).
 */
export async function scoreRule(rule: Rule, ctx: CoachContext): Promise<RuleResult> {
  if (!rule.enabled) {
    return { ruleId: rule.id, triggered: false, signalValue: 0, severity: rule.severity };
  }
  const checks = [{ signalIndex: rule.signalIndex, condition: rule.condition }, ...(rule.all ?? [])];
  let triggered = true;
  let primary = 0;
  for (const [i, check] of checks.entries()) {
    const signal = rule.signals[check.signalIndex];
    if (!signal) {
      throw new Error(`Rule ${rule.id}: signalIndex ${check.signalIndex} out of range`);
    }
    const { value, n } = await analyzeSignalDetailed(signal, ctx);
    if (i === 0) primary = value;
    if ((rule.requireData && n === 0) || !matchesCondition(value, check.condition)) {
      triggered = false;
      break; // ET logique : inutile d'évaluer la suite (valeur principale déjà lue)
    }
  }
  return { ruleId: rule.id, triggered, signalValue: primary, severity: rule.severity };
}

export function matchesCondition(value: number, c: Condition): boolean {
  switch (c.op) {
    case 'lt':  return value <  c.value;
    case 'lte': return value <= c.value;
    case 'gt':  return value >  c.value;
    case 'gte': return value >= c.value;
    case 'eq':  return value === c.value;
    case 'neq': return value !== c.value;
    case 'between': return value >= c.min && value <= c.max;
  }
}

export async function scoreRules(rules: Rule[], ctx: CoachContext): Promise<RuleResult[]> {
  return Promise.all(rules.map((r) => scoreRule(r, ctx)));
}
