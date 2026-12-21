/**
 * Données strictement locales (J6) : jamais exportées par la sauvegarde
 * (`exportAll`) ni réimportées (`importAll`). Les données financières ne
 * quittent pas l'appareil ; après restauration d'une sauvegarde, le profil
 * financier est à ressaisir. `~sync.` : état de la synchro (dates, appairage),
 * propre à chaque appareil (J9).
 */
export const LOCAL_ONLY_PREFIXES = ['finance.', '~sync.'] as const;

export function isLocalOnlyKey(key: string): boolean {
  return LOCAL_ONLY_PREFIXES.some((p) => key.startsWith(p));
}
