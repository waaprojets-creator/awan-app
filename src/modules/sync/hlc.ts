/**
 * Horloge logique hybride (HLC) de la synchro (J9 phase 2, parade D2).
 * Format triable comme une chaîne : `mmmmmmmmmmmmm-cccc-appareil`
 * (millisecondes sur 13 chiffres, compteur base 36 sur 4, identifiant).
 * Une horloge système en retard ne fait pas reculer l'horloge : le temps
 * logique avance toujours, et il rattrape toute date reçue de l'autre appareil.
 */
export type Hlc = string;

/** Date de base : données présentes avant la synchro, identiques sur les deux appareils. */
export const BASE_HLC: Hlc = '0000000000000-0000-';

const MS_WIDTH = 13;
const C_WIDTH = 4;
const C_MAX = 36 ** C_WIDTH - 1;

export function formatHlc(ms: number, counter: number, device: string): Hlc {
  return `${String(ms).padStart(MS_WIDTH, '0')}-${counter.toString(36).padStart(C_WIDTH, '0')}-${device}`;
}

export function parseHlc(h: Hlc): { ms: number; counter: number; device: string } {
  const m = /^(\d{13})-([0-9a-z]{4})-(.*)$/.exec(h);
  if (!m) throw new Error(`HLC invalide : ${h}`);
  return { ms: Number(m[1]), counter: parseInt(m[2]!, 36), device: m[3]! };
}

/** -1, 0, 1 ; une date absente est la plus ancienne. */
export function compareHlc(a: Hlc | undefined, b: Hlc | undefined): number {
  const x = a ?? ''; const y = b ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
}

export class HlcClock {
  private ms = 0;
  private counter = 0;

  constructor(readonly device: string, private readonly now: () => number = Date.now) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(device)) throw new Error('identifiant d’appareil invalide');
  }

  /** Date d'une écriture locale, strictement croissante. */
  tick(): Hlc {
    const wall = this.now();
    if (wall > this.ms) { this.ms = wall; this.counter = 0; } else { this.bump(); }
    return formatHlc(this.ms, this.counter, this.device);
  }

  /** Rattrape une date vue (reçue ou relue au démarrage). */
  observe(h: Hlc): void {
    if (h === BASE_HLC || h === '') return;
    const { ms, counter } = parseHlc(h);
    if (ms > this.ms || (ms === this.ms && counter > this.counter)) { this.ms = ms; this.counter = counter; }
  }

  /** Dernière date émise ou observée (pour la reprise au démarrage). */
  last(): Hlc {
    return formatHlc(this.ms, this.counter, this.device);
  }

  private bump(): void {
    if (this.counter < C_MAX) { this.counter++; return; }
    this.ms++; this.counter = 0;
  }
}
