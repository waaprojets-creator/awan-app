import { Coordinates, PrayerTimes, CalculationMethod } from 'adhan';
import type { PrayerName } from '../data/schemas/islam/prayerLog';

// Heures de prière enregistrées par le seed de démo (scripts/generate-seed.ts).
// Elles partent des mêmes heures théoriques que l'écran Islam (adhan, méthode
// Muslim World League, position de repli de SpiritualService : Lyon), plus un
// retard réaliste par prière : une prière n'est jamais cochée avant son heure.
export const SEED_PRAYER_COORDS = { lat: 45.7640, lon: 4.8357 } as const;

// Sunnah de l'aube : 10 min avant Sobh. Shaf'a & Witr : 30 min après Ichaa.
const FAJR_SUNNAH_BEFORE_SOBH_MIN = 10;
const WITR_AFTER_ISHA_MIN = 30;

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

/**
 * @param date   jour au format YYYY-MM-DD (heure locale)
 * @param delays retard en minutes après l'heure théorique, par prière (0 si absent)
 */
export function seedPrayerTimes(
  date: string,
  delays: Partial<Record<PrayerName, number>> = {},
): Record<PrayerName, string> {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = new Date(y, m - 1, d, 12);
  const t = new PrayerTimes(
    new Coordinates(SEED_PRAYER_COORDS.lat, SEED_PRAYER_COORDS.lon),
    day,
    CalculationMethod.MuslimWorldLeague(),
  );
  // En été, Ichaa (MWL) tombe vers minuit à Lyon : un retard ne doit pas faire
  // passer l'heure au lendemain, on plafonne à 23:59 le jour du journal.
  const at = (base: Date, name: PrayerName) => {
    const logged = plus(base, Math.max(0, delays[name] ?? 0));
    return logged.getDate() === day.getDate() ? hhmm(logged) : '23:59';
  };
  return {
    fajr_sunnah: at(plus(t.fajr, -FAJR_SUNNAH_BEFORE_SOBH_MIN), 'fajr_sunnah'),
    sobh:        at(t.fajr, 'sobh'),
    dhuhr:       at(t.dhuhr, 'dhuhr'),
    asr:         at(t.asr, 'asr'),
    maghrib:     at(t.maghrib, 'maghrib'),
    isha:        at(t.isha, 'isha'),
    witr:        at(plus(t.isha, WITR_AFTER_ISHA_MIN), 'witr'),
  };
}
