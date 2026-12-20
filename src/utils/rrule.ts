import { RRule } from 'rrule';
import { utcDateString } from '@/utils/date';

/**
 * Récurrences RFC 5545 (RRULE) sur des jours civils AWAN (`YYYY-MM-DD`).
 *
 * rrule calcule en UTC. AWAN raisonne en jours civils locaux : chaque jour est
 * encodé comme minuit UTC (« date flottante »), si bien qu'aucun changement
 * d'heure ni fuseau ne décale une occurrence d'un jour. Une heure éventuelle
 * (BYHOUR / BYMINUTE) se lit donc directement en heures UTC de l'occurrence.
 */

const DAY_MS = 86_400_000;

function toFloating(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

function fromFloating(dt: Date): string {
  return utcDateString(dt);
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * Règle acceptée : une seule ligne RRULE (sans préfixe `RRULE:` ni DTSTART,
 * le début de série vient de la tâche), avec une fréquence reconnue.
 */
export function isValidRRule(rule: string): boolean {
  if (rule.trim() === '' || /[\r\n]/.test(rule) || /DTSTART|RRULE:/i.test(rule)) return false;
  try {
    const opts = RRule.parseString(rule);
    if (opts.freq === undefined || opts.freq === null) return false;
    new RRule(opts).after(new Date(0), true);
    return true;
  } catch {
    return false;
  }
}

// Une instance par (règle, début) : rrule met en cache ses itérations par instance,
// et la reconstruction à chaque appel dominerait le coût du planning.
const cache = new Map<string, RRule | null>();
const CACHE_MAX = 500;

function ruleFor(rule: string, dtstart: string): RRule | null {
  const key = `${dtstart}|${rule}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let built: RRule | null = null;
  if (isValidRRule(rule)) {
    built = new RRule({ ...RRule.parseString(rule), dtstart: toFloating(dtstart) });
  }
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(key, built);
  return built;
}

/** Première occurrence le jour `date`, ou null. Règle invalide : null. */
function occurrenceOn(rule: string, dtstart: string, date: string): Date | null {
  const r = ruleFor(rule, dtstart);
  if (!r) return null;
  const start = toFloating(date);
  const hits = r.between(start, new Date(start.getTime() + DAY_MS - 1), true);
  return hits[0] ?? null;
}

/** La série démarrant le jour `dtstart` a-t-elle une occurrence le jour `date` ? */
export function occursOn(rule: string, dtstart: string, date: string): boolean {
  return occurrenceOn(rule, dtstart, date) !== null;
}

/**
 * Heure `HH:MM` de l'occurrence du jour, uniquement si la règle fixe une heure
 * (BYHOUR) ; sinon null (l'heure vient alors de la tâche ou du placement).
 */
export function occurrenceTimeOn(rule: string, dtstart: string, date: string): string | null {
  const r = ruleFor(rule, dtstart);
  if (!r || r.origOptions.byhour === undefined) return null;
  const hit = occurrenceOn(rule, dtstart, date);
  return hit ? `${pad2(hit.getUTCHours())}:${pad2(hit.getUTCMinutes())}` : null;
}

/** Jours d'occurrence entre `from` et `to` inclus, dans l'ordre. */
export function occurrencesBetween(rule: string, dtstart: string, from: string, to: string): string[] {
  const r = ruleFor(rule, dtstart);
  if (!r) return [];
  const end = new Date(toFloating(to).getTime() + DAY_MS - 1);
  const days = r.between(toFloating(from), end, true).map(fromFloating);
  return [...new Set(days)];
}
