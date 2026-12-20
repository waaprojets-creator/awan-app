import { Coordinates, PrayerTimes, CalculationMethod } from 'adhan';
import type { PrayerName } from '../data/schemas/islam/prayerLog';

// Horaires théoriques des 7 prières AWAN pour un jour (adhan, méthode Muslim
// World League, comme l'écran Islam). Nomenclature malékite : Sobh = fajr adhan,
// Sunna de l'aube 10 min avant Sobh, Shaf'a & Witr 30 min après Ichaa.
const FAJR_SUNNAH_BEFORE_SOBH_MIN = 10;
const WITR_AFTER_ISHA_MIN = 30;

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

/**
 * @param date   jour au format YYYY-MM-DD (heure locale)
 * @param coords position (latitude, longitude)
 * @param delays retard en minutes après l'heure théorique, par prière (0 si absent)
 */
export function prayerTimesFor(
  date: string,
  coords: { lat: number; lon: number },
  delays: Partial<Record<PrayerName, number>> = {},
): Record<PrayerName, string> {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = new Date(y, m - 1, d, 12);
  const t = new PrayerTimes(new Coordinates(coords.lat, coords.lon), day, CalculationMethod.MuslimWorldLeague());
  // En été, Ichaa (MWL) tombe vers minuit à Lyon : une heure ne doit pas passer
  // au lendemain, on plafonne à 23:59 le jour considéré.
  const at = (base: Date, name: PrayerName) => {
    const shifted = plus(base, Math.max(0, delays[name] ?? 0));
    return shifted.getDate() === day.getDate() ? hhmm(shifted) : '23:59';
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
