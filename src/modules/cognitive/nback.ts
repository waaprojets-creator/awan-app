/**
 * N-Back visuel (J7, optionnel) : une case s'allume sur une grille 3×3 à
 * chaque essai ; l'utilisateur signale quand la position est la même que
 * n essais plus tôt. Tâche de mémoire de travail de Kirchner 1958
 * (https://doi.org/10.1037/h0043688). Logique pure, horloge et aléa injectés.
 */
export const GRID_CELLS = 9;

export interface NBackScore {
  hits: number;              // correspondance signalée
  misses: number;            // correspondance non signalée
  falseAlarms: number;       // signalée sans correspondance
  correctRejections: number; // ni correspondance ni signal
  /** Bonnes réponses / essais évaluables (ceux qui ont n prédécesseurs). */
  accuracy: number;
}

/** Vrai si l'essai i reprend la position de l'essai i − n. */
export function isTarget(seq: readonly number[], n: number, i: number): boolean {
  return i >= n && seq[i] === seq[i - n];
}

/**
 * Séquence de `length` positions dont environ `targetRate` des essais
 * évaluables sont des correspondances ; les autres n'en sont jamais.
 */
export function generateSequence(length: number, n: number, rng: () => number, targetRate = 0.3): number[] {
  const seq: number[] = [];
  for (let i = 0; i < length; i++) {
    if (i >= n && rng() < targetRate) {
      seq.push(seq[i - n]!);
    } else {
      let p = Math.floor(rng() * GRID_CELLS);
      if (i >= n && p === seq[i - n]) p = (p + 1 + Math.floor(rng() * (GRID_CELLS - 1))) % GRID_CELLS;
      seq.push(p);
    }
  }
  return seq;
}

/** `responses[i]` = l'utilisateur a signalé une correspondance à l'essai i. */
export function scoreRun(seq: readonly number[], n: number, responses: readonly boolean[]): NBackScore {
  let hits = 0, misses = 0, falseAlarms = 0, correctRejections = 0;
  for (let i = n; i < seq.length; i++) {
    const target = isTarget(seq, n, i);
    const said = responses[i] === true;
    if (target && said) hits++;
    else if (target) misses++;
    else if (said) falseAlarms++;
    else correctRejections++;
  }
  const evaluable = Math.max(0, seq.length - n);
  return { hits, misses, falseAlarms, correctRejections, accuracy: evaluable === 0 ? 0 : (hits + correctRejections) / evaluable };
}
