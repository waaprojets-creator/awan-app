import { isLocalOnlyKey } from '@/data/storage/localOnly';

/** Préfixe des métadonnées de synchro (une par clé suivie), local à l'appareil. */
export const META_PREFIX = '~sync.m.';
/** Dernière date HLC émise, pour la reprise au démarrage. */
export const CLOCK_KEY = '~sync.clock';
/** Identifiant de l'appareil (aléatoire, créé une fois). */
export const DEVICE_KEY = '~sync.device';

/**
 * Clés propres à un appareil, jamais synchronisées :
 * - données locales (J6 : finances ; état de synchro `~sync.`) ;
 * - marqueurs techniques d'installation (migration, données de démo chargées).
 */
const DEVICE_ONLY_PREFIXES = ['awan.migration.', 'awan.seed.'] as const;

/** Vrai si la clé fait partie des données synchronisées entre téléphone et PC. */
export function isSyncedKey(key: string): boolean {
  return !isLocalOnlyKey(key) && !DEVICE_ONLY_PREFIXES.some((p) => key.startsWith(p));
}

/**
 * Version de chaque schéma de données (fichier → version la plus haute), parade D12 :
 * téléphone et PC ne se synchronisent que si ces versions sont identiques.
 * Garde CI (tests/unit/sync-core.test.ts) : toute migration de schéma doit être
 * reportée ici, sinon le test échoue.
 */
export const SCHEMA_VERSIONS: Readonly<Record<string, number>> = {
  'activity/activityRecord.ts': 1,
  'activity/dailySummary.ts': 1,
  'anthropo/anthropoGoals.ts': 1,
  'anthropo/measurement.ts': 3,
  'coach/assessment.ts': 2,
  'coach/dirty.ts': 1,
  'coach/forecast.ts': 1,
  'coach/knowledge.ts': 1,
  'coach/rule.ts': 1,
  'cognitive/nbackResult.ts': 1,
  'conative/depletionCheckin.ts': 1,
  'finance/financeProfile.ts': 1,
  'islam/prayerLog.ts': 2,
  'islam/quranProgress.ts': 1,
  'islam/quranSession.ts': 1,
  'journal/journalEntry.ts': 1,
  'nutrition/customRecipe.ts': 1,
  'nutrition/dailyNutritionLog.ts': 1,
  'nutrition/foodItem.ts': 1,
  'nutrition/mealEntry.ts': 2,
  'nutrition/nutritionProfile.ts': 1,
  'nutrition/nutritionTargets.ts': 1,
  'nutrition/waterIntake.ts': 1,
  'planning/daySchedule.ts': 1,
  'planning/dayState.ts': 1,
  'planning/scheduleTask.ts': 5,
  'planning/taskDone.ts': 1,
  'sleep/sleepEntry.ts': 3,
  'sport/exerciseSet.ts': 2,
  'sport/oneRepMax.ts': 1,
  'sport/periodization.ts': 1,
  'sport/routine.ts': 3,
  'sport/workoutLog.ts': 2,
  'time/weekTime.ts': 2,
};
