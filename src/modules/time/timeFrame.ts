import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { plannedOn, isOccurrenceDone } from '@/modules/planning/occurrences';
import { isDeepWork } from '@/modules/planning/sanctuary';
import { addDaysIso } from '@/utils/date';

/** Cible CLAUDE.md : T_friction < 15 h par semaine (alerte au-delà). */
export const FRICTION_MAX_H_PER_WEEK = 15;
/** Cible CLAUDE.md : C_et > 86,6 % ; alerte sous 70 %. */
export const CET_TARGET = 0.866;
export const CET_ALERT = 0.70;

export interface TimeInputs {
  tasks: ScheduleTaskLatest[];
  /** Coches des occurrences récurrentes, par jour. */
  doneByDate: ReadonlyMap<string, ReadonlySet<string>>;
  /** Heures de sommeil par jour (nuit rattachée à sa date). */
  sleepByDate: ReadonlyMap<string, number>;
}

export interface TimeFrame {
  from: string;
  to: string;
  days: number;
  periodHours: number;
  sommeilH: number;
  T_production: number;
  /**
   * Heures de production des seules occurrences cochées (J6, base de la VHN).
   * null pour une vue reconstruite d'un bilan stocké (non persisté).
   */
  productionDoneH: number | null;
  /** Deep Work (J7) : nominal = heures planifiées, réel = heures cochées. */
  deepWorkPlannedH: number | null;
  deepWorkDoneH: number | null;
  T_friction: number;
  T_slack: number;
  T_somatique: number;
  T_eveil: number;
  nonClasseH: number;
  planned: number;
  completed: number;
  /** Occurrences cochées / planifiées ; null si rien de planifié. */
  Cet: number | null;
  /** 1 − T_friction / T_eveil ; null si T_eveil = 0. */
  partHorsFriction: number | null;
  /** Seuil de friction proportionné à la période (15 h pour 7 jours). */
  frictionLimitH: number;
  alertFriction: boolean;
  alertCet: boolean;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Bilan temporel du jour `from` au jour `to` inclus, à partir de données réelles. */
/** Ratio Deep Work réel / nominal (J7) ; null si rien de planifié ou inconnu. */
export function deepWorkRatio(doneH: number | null, plannedH: number | null): number | null {
  return doneH === null || plannedH === null || plannedH <= 0 ? null : doneH / plannedH;
}

export function computeTimeFrame(from: string, to: string, inputs: TimeInputs): TimeFrame {
  let days = 0;
  let sommeil = 0;
  const minutes = { production: 0, friction: 0, slack: 0, somatique: 0 };
  let planned = 0;
  let completed = 0;
  let productionDoneMin = 0;
  let deepPlannedMin = 0;
  let deepDoneMin = 0;

  for (let d = from; d <= to; d = addDaysIso(d, 1)) {
    days++;
    sommeil += inputs.sleepByDate.get(d) ?? 0;
    const done = inputs.doneByDate.get(d);
    for (const t of plannedOn(inputs.tasks, d)) {
      planned++;
      const isDone = isOccurrenceDone(t, done);
      if (isDone) completed++;
      if (t.timeCategory) minutes[t.timeCategory] += t.durationMin;
      if (isDone && t.timeCategory === 'production') productionDoneMin += t.durationMin;
      if (isDeepWork(t)) {
        deepPlannedMin += t.durationMin;
        if (isDone) deepDoneMin += t.durationMin;
      }
    }
  }

  const periodHours = days * 24;
  const sommeilH = Math.min(sommeil, periodHours);
  const T_eveil = periodHours - sommeilH;
  const prod = minutes.production / 60;
  const fric = minutes.friction / 60;
  const slack = minutes.slack / 60;
  const soma = minutes.somatique / 60;
  const frictionLimitH = FRICTION_MAX_H_PER_WEEK * days / 7;
  const Cet = planned > 0 ? completed / planned : null;

  return {
    from, to, days, periodHours,
    sommeilH: r1(sommeilH),
    T_production: r1(prod),
    productionDoneH: r1(productionDoneMin / 60),
    deepWorkPlannedH: r1(deepPlannedMin / 60),
    deepWorkDoneH: r1(deepDoneMin / 60),
    T_friction: r1(fric),
    T_slack: r1(slack),
    T_somatique: r1(sommeilH + soma),
    T_eveil: r1(T_eveil),
    nonClasseH: r1(Math.max(0, T_eveil - prod - fric - slack - soma)),
    planned,
    completed,
    Cet: Cet === null ? null : r3(Cet),
    partHorsFriction: T_eveil > 0 ? r3(Math.max(0, 1 - fric / T_eveil)) : null,
    frictionLimitH: r1(frictionLimitH),
    alertFriction: fric > frictionLimitH,
    alertCet: Cet !== null && Cet < CET_ALERT,
  };
}

/** Lundi de la semaine ISO contenant `date` (YYYY-MM-DD). */
export function isoWeekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay() || 7;
  return addDaysIso(date, 1 - dow);
}

export type Granularity = 'day' | 'week' | 'month' | 'year';

/** Bornes de la période (jour, semaine ISO, mois, année civile) contenant `date`. */
export function periodRange(g: Granularity, date: string): { from: string; to: string } {
  if (g === 'day') return { from: date, to: date };
  if (g === 'week') { const from = isoWeekStart(date); return { from, to: addDaysIso(from, 6) }; }
  const [y, m] = date.split('-');
  if (g === 'month') {
    const from = `${y}-${m}-01`;
    const next = addDaysIso(from, 31).slice(0, 8) + '01';
    return { from, to: addDaysIso(next, -1) };
  }
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** Décale `date` d'une période (±1) selon la granularité. */
export function shiftPeriod(g: Granularity, date: string, dir: 1 | -1): string {
  if (g === 'day') return addDaysIso(date, dir);
  if (g === 'week') return addDaysIso(isoWeekStart(date), 7 * dir);
  const { from, to } = periodRange(g, date);
  return dir === 1 ? addDaysIso(to, 1) : periodRange(g, addDaysIso(from, -1)).from;
}
