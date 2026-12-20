/** Returns YYYY-MM-DD string for a given date (or today) in LOCAL timezone.
 *  Using local components (not .toISOString which is UTC) so that "today"
 *  matches the user's clock, not the UTC calendar. */
export const toDateString = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** Alias shorter form used throughout the codebase. */
export const ds = toDateString;

/** YYYY-MM-DD d'une Date construite en UTC à partir d'une chaîne (ex. `new Date(iso + 'T00:00:00Z')`).
 *  Réservé à l'arithmétique de dates-chaînes faite en UTC (setUTCDate). Pour « maintenant »
 *  ou une Date locale, utiliser ds() : toISOString décale d'un jour autour de minuit local. */
export const utcDateString = (d: Date): string => d.toISOString().slice(0, 10);

/** Décale une date YYYY-MM-DD de n jours. Calcul en UTC sur la chaîne : indépendant du
 *  fuseau et de l'heure d'été (new Date(iso) + setDate local décale d'un jour au passage DST). */
export function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return utcDateString(d);
}
