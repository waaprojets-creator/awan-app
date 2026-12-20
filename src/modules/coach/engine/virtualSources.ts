import type { IStorage } from '@/data/storage';
import { migrateWeekTimeSummary } from '@/data/schemas/time/weekTime';
import { migratePrayerLog } from '@/data/schemas/islam/prayerLog';

/**
 * Sources dérivées pour les règles système (J4). Le moteur ne lit que des
 * champs numériques datés (`date`) : ces sources projettent des données
 * stockées sous une autre forme (bilan hebdo, journal de prières) en
 * enregistrements datés à champs numériques. Lecture seule, sans calcul différé.
 */
export const SYSTEM_WEEK_SOURCE = 'system.week';
export const PRAYERS_MISSED_SOURCE = 'islam.prayer.missed';

/** Prières obligatoires (fard) comptées comme manquées si non cochées. */
const FARD = ['sobh', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

type Loader = (storage: IStorage, date: string) => Promise<Record<string, unknown>[]>;

const LOADERS: Record<string, Loader> = {
  /**
   * Une fiche par bilan hebdo persisté, datée du lundi. `complete` : semaine
   * close avant `date` (les cumuls d'une semaine en cours sont partiels).
   * `cetKnown` : C_et défini (au moins une intention planifiée).
   * `timeKnown` : au moins une heure classée (production, friction, slack) ;
   * sinon les heures valent 0 faute de données, pas parce qu'elles sont nulles.
   */
  [SYSTEM_WEEK_SOURCE]: async (storage, date) => {
    const weeks = await storage.getAll('time.week.', migrateWeekTimeSummary);
    return weeks.map((w) => ({
      date: w.weekStart,
      complete: w.weekEnd < date,
      T_friction: w.T_friction,
      T_slack: w.T_slack,
      Cet: w.Cet ?? 0,
      cetKnown: w.Cet !== null,
      timeKnown: w.T_production + w.T_friction + w.T_slack > 0,
    }));
  },

  /**
   * Une fiche par journal de prières, jour courant exclu (ses prières à venir
   * ne sont pas manquées). Les jours sans journal ne comptent pas : inconnu.
   */
  [PRAYERS_MISSED_SOURCE]: async (storage, date) => {
    const logs = await storage.getAll('islam.prayer.', migratePrayerLog);
    return logs
      .filter((l) => l.date < date)
      .map((l) => ({ date: l.date, missed: FARD.filter((p) => l.prayers[p] !== true).length }));
  },
};

export function isVirtualSource(source: string): boolean {
  return source in LOADERS;
}

export function loadVirtualSource(source: string, storage: IStorage, date: string): Promise<Record<string, unknown>[]> {
  const loader = LOADERS[source];
  if (!loader) throw new Error(`Unknown virtual source: ${source}`);
  return loader(storage, date);
}
