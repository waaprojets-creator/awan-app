import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';

/**
 * Économétrie AWAN (J6), calculs purs.
 * VHN (valeur horaire nette) = revenu net mensuel / heures de production du mois.
 * Runway = épargne liquide / dépenses mensuelles (mois d'autonomie).
 * Règle d'arbitrage (CLAUDE.md) : VHN / coût de délégation > 1 → déléguer.
 */

/** Jours moyens d'un mois (365,25 / 12) : ramène une période observée au mois. */
export const DAYS_PER_MONTH = 365.25 / 12;

/** null si revenu non saisi ou aucune heure de production observée. */
export function computeVhn(monthlyNetIncome: number | null, productionH: number, observedDays: number): number | null {
  if (monthlyNetIncome === null || observedDays <= 0) return null;
  const monthlyProductionH = productionH * (DAYS_PER_MONTH / observedDays);
  return monthlyProductionH > 0 ? monthlyNetIncome / monthlyProductionH : null;
}

/** Mois d'autonomie ; null si non saisi ou dépenses nulles. */
export function computeRunway(liquidSavings: number | null, monthlyExpenses: number | null): number | null {
  if (liquidSavings === null || monthlyExpenses === null || monthlyExpenses <= 0) return null;
  return liquidSavings / monthlyExpenses;
}

type DelegationTask = Pick<ScheduleTaskLatest, 'timeCategory' | 'delegationCostPerHour' | 'status'>;

/** Tâche de friction active dont l'heure coûte moins cher déléguée que la VHN. */
export function shouldDelegate(task: DelegationTask, vhn: number | null): boolean {
  const cost = task.delegationCostPerHour ?? null;
  return vhn !== null && cost !== null && cost > 0
    && task.status === 'active' && task.timeCategory === 'friction' && vhn > cost;
}

export interface DelegationCandidate {
  task: ScheduleTaskLatest;
  /** Gain net par occurrence : (VHN − coût horaire) × durée. */
  gainPerOccurrence: number;
}

/** Tâches à déléguer, du gain le plus élevé au plus faible. */
export function delegationCandidates(tasks: ScheduleTaskLatest[], vhn: number | null): DelegationCandidate[] {
  if (vhn === null) return [];
  return tasks
    .filter((t) => shouldDelegate(t, vhn))
    .map((t) => ({ task: t, gainPerOccurrence: (vhn - (t.delegationCostPerHour ?? 0)) * (t.durationMin / 60) }))
    .sort((a, b) => b.gainPerOccurrence - a.gainPerOccurrence);
}
