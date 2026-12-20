/**
 * Score de récupération d'une nuit (J5), 0–100.
 *
 * Indicateurs retenus par le consensus de la National Sleep Foundation
 * (Ohayon et al. 2017, Sleep Health, https://doi.org/10.1016/j.sleh.2016.11.006) :
 * latence d'endormissement et nombre de réveils > 5 min. Seuils de « bonne
 * qualité » repris du communiqué de la NSF (texte intégral non relu) :
 * latence ≤ 30 min, au plus 1 réveil. La durée suit le minimum de 7 h déjà
 * utilisé par AWAN ; la profondeur est l'estimation subjective de l'utilisateur.
 *
 * Pondération (choix AWAN, non publiée) : durée 35, latence 20, réveils 20,
 * profondeur 25. Chaque composante vaut 1 au seuil de bonne qualité et décroît
 * linéairement jusqu'à 0 :
 *   durée     : 4 h → 0, 7 h et plus → 1
 *   latence   : 30 min → 1, 60 min et plus → 0 (double du seuil)
 *   réveils   : 1 → 1, 4 et plus → 0
 *   profondeur: 0–10 → 0–1
 */
export interface NightInput {
  durationH: number;
  latencyMin: number | null;
  wakeCount: number | null;
  depthScore: number | null;
}

export const RECOVERY_WEIGHTS = { duration: 35, latency: 20, wakes: 20, depth: 25 } as const;
const DURATION_MIN_H = 4;
const DURATION_GOOD_H = 7;
const LATENCY_GOOD_MIN = 30;
const LATENCY_BAD_MIN = 60;
const WAKES_GOOD = 1;
const WAKES_BAD = 4;
const DEPTH_MAX = 10;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 1 à `good`, 0 à `bad`, linéaire entre les deux (bad > good). */
const decreasing = (v: number, good: number, bad: number) => clamp01((bad - v) / (bad - good));

/** null si une des composantes saisies manque : pas de score partiel. */
export function computeRecoveryScore(n: NightInput): number | null {
  if (n.latencyMin === null || n.wakeCount === null || n.depthScore === null) return null;
  const duration = clamp01((n.durationH - DURATION_MIN_H) / (DURATION_GOOD_H - DURATION_MIN_H));
  const latency = decreasing(n.latencyMin, LATENCY_GOOD_MIN, LATENCY_BAD_MIN);
  const wakes = decreasing(n.wakeCount, WAKES_GOOD, WAKES_BAD);
  const depth = clamp01(n.depthScore / DEPTH_MAX);
  const w = RECOVERY_WEIGHTS;
  return Math.round(duration * w.duration + latency * w.latency + wakes * w.wakes + depth * w.depth);
}

// ── Corrélation nuit N → journée suivante ────────────────────────────────────

/** Une nuit et la journée qui la suit (la nuit est datée du jour du réveil). */
export interface NightDay {
  date: string;
  recoveryScore: number;
  /** Tonnage des séances du jour ; null = pas de séance. */
  tonnage: number | null;
  /** C_et du jour (cochées / planifiées) ; null = rien de planifié. */
  cet: number | null;
}

export interface Correlation { r: number | null; n: number }

/** Coefficient de Pearson ; null sous 3 paires ou variance nulle. */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3 || ys.length !== n) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx, dy = ys[i]! - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

function correlate(rows: NightDay[], pick: (d: NightDay) => number | null): Correlation {
  const pairs = rows.flatMap((d) => { const y = pick(d); return y === null ? [] : [[d.recoveryScore, y] as const]; });
  return { r: pearson(pairs.map((p) => p[0]), pairs.map((p) => p[1])), n: pairs.length };
}

export function sleepPerformanceCorrelation(rows: NightDay[]): { tonnage: Correlation; cet: Correlation } {
  return { tonnage: correlate(rows, (d) => d.tonnage), cet: correlate(rows, (d) => d.cet) };
}

/**
 * Pure : une ligne par nuit notée (recoveryScore non null) entre `from` et `to`.
 * Tonnage = somme des séances du même jour ; C_et = celui du jour, fourni.
 */
export function buildNightDays(
  entries: ReadonlyArray<{ date: string; recoveryScore: number | null }>,
  sessions: ReadonlyArray<{ date: string; tonnage: number }>,
  cetByDate: ReadonlyMap<string, number | null>,
  from: string,
  to: string,
): NightDay[] {
  const tonnage = new Map<string, number>();
  for (const s of sessions) tonnage.set(s.date, (tonnage.get(s.date) ?? 0) + s.tonnage);
  return entries
    .filter((e): e is { date: string; recoveryScore: number } => e.recoveryScore !== null && e.date >= from && e.date <= to)
    .map((e) => ({ date: e.date, recoveryScore: e.recoveryScore, tonnage: tonnage.get(e.date) ?? null, cet: cetByDate.get(e.date) ?? null }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
