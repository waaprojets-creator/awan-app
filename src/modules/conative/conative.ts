import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { plannedOn, isOccurrenceDone } from '@/modules/planning/occurrences';
import { addDaysIso } from '@/utils/date';

/**
 * Dimension conative (J8) : écart entre vouloir et faire.
 * Fonctions pures, testées dans tests/unit/conative-j8.test.ts.
 */

export interface DomainCet {
  domain: string;
  planned: number;
  completed: number;
  /** completed / planned (planned > 0 par construction). */
  cet: number;
}

/** C_et (occurrences cochées / planifiées) par domaine de tâche sur [from, to]. */
export function cetByDomain(
  tasks: readonly ScheduleTaskLatest[],
  doneByDate: ReadonlyMap<string, ReadonlySet<string>>,
  from: string,
  to: string,
): DomainCet[] {
  const acc = new Map<string, { planned: number; completed: number }>();
  for (let d = from; d <= to; d = addDaysIso(d, 1)) {
    const done = doneByDate.get(d);
    for (const t of plannedOn(tasks as ScheduleTaskLatest[], d)) {
      const a = acc.get(t.domain) ?? { planned: 0, completed: 0 };
      a.planned++;
      if (isOccurrenceDone(t, done as Set<string> | undefined)) a.completed++;
      acc.set(t.domain, a);
    }
  }
  return [...acc.entries()]
    .map(([domain, a]) => ({ domain, ...a, cet: a.completed / a.planned }))
    .sort((x, y) => y.planned - x.planned || x.domain.localeCompare(y.domain));
}

export interface EffortLatency {
  /** Tâches mesurées (ponctuelles, créées et terminées horodatées, terminées depuis `sinceMs`). */
  n: number;
  /** Médiane création → complétion, en heures ; null si n = 0. */
  medianH: number | null;
}

/**
 * Latence à l'effort : délai entre la création d'une tâche ponctuelle et sa
 * complétion. L'application n'enregistre pas le début d'exécution : la
 * complétion en est l'approximation (borne haute de la latence). Médiane,
 * robuste aux tâches oubliées des semaines.
 */
export function effortLatency(tasks: readonly ScheduleTaskLatest[], sinceMs: number): EffortLatency {
  const hours = tasks
    .filter((t) => t.rrule === null && t.createdAt !== undefined && t.completedAt != null && t.completedAt >= sinceMs)
    .map((t) => Math.max(0, (t.completedAt! - t.createdAt!) / 3_600_000))
    .sort((a, b) => a - b);
  if (hours.length === 0) return { n: 0, medianH: null };
  const mid = Math.floor(hours.length / 2);
  const medianH = hours.length % 2 === 1 ? hours[mid]! : (hours[mid - 1]! + hours[mid]!) / 2;
  return { n: hours.length, medianH };
}

/** Items du relevé de fatigue décisionnelle (1 = pas du tout, 5 = tout à fait). */
export const DEPLETION_ITEMS = [
  { key: 'drained', label: 'Je me sens mentalement épuisé' },
  { key: 'focus', label: "J'ai du mal à me concentrer" },
  { key: 'resist', label: "J'ai du mal à résister aux tentations" },
] as const;

export type DepletionKey = (typeof DEPLETION_ITEMS)[number]['key'];

/**
 * Score de fatigue décisionnelle 0–100 (100 = épuisement maximal) : moyenne des
 * 3 items ramenée de [1, 5] à [0, 100]. Items adaptés de la SMS-5 (Lindner,
 * Lindner & Retelsdorf 2019, doi 10.1026/0012-1924/a000230), version courte de
 * la State Self-Control Capacity Scale ; la version à 3 items n'est pas validée.
 */
export function depletionScore(answers: Record<DepletionKey, number>): number {
  const vals = DEPLETION_ITEMS.map((i) => answers[i.key]);
  const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
  return Math.round(((mean - 1) / 4) * 100);
}

/** Seuil d'alerte : moyenne ≥ 4/5 (score ≥ 75), « plutôt d'accord » sur l'épuisement. */
export const DEPLETION_ALERT = 75;
