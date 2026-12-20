import type { PrayerName } from '../data/schemas/islam/prayerLog';
import { prayerTimesFor } from './prayerSchedule';

// Heures de prière enregistrées par le seed de démo (scripts/generate-seed.ts).
// Elles partent des heures théoriques (prayerTimesFor, position de repli de
// SpiritualService : Lyon), plus un retard réaliste par prière : une prière
// n'est jamais cochée avant son heure.
export const SEED_PRAYER_COORDS = { lat: 45.7640, lon: 4.8357 } as const;

/**
 * @param date   jour au format YYYY-MM-DD (heure locale)
 * @param delays retard en minutes après l'heure théorique, par prière (0 si absent)
 */
export function seedPrayerTimes(
  date: string,
  delays: Partial<Record<PrayerName, number>> = {},
): Record<PrayerName, string> {
  return prayerTimesFor(date, SEED_PRAYER_COORDS, delays);
}
