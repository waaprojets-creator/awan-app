import { Coordinates, PrayerTimes, CalculationMethod, Qibla } from 'adhan';
import { safeStorage } from './safeStorage';

export type PrayerTimesResult = {
  next: string;
  timeForNext: Date;
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

// Nomenclature malékite tunisienne :
// fajr_sunnah = 2 rakats sunnah avant Sobh
// sobh        = Fard obligatoire du matin (= horaire 'fajr' adhan)
// witr        = Shaf'a & Witr (sunnah nocturne, après Isha)
const PRAYER_FR: Record<string, string> = {
  fajr_sunnah: 'FAJR SUNNAH',
  fajr:        'FAJR',
  sobh:        'SOBH',
  sunrise:     'CHOUROUK',
  dhuhr:       'DHOHR',
  asr:         'ASR',
  maghrib:     'MAGHRIB',
  isha:        'ICHAA',
  witr:        "SHAF'A & WITR",
  none:        'FAJR',
};

function fallbackTimes(): PrayerTimesResult {
  const d = new Date();
  const at = (h: number, m: number) => { const r = new Date(d); r.setHours(h, m, 0, 0); return r; };
  return {
    next: 'dhuhr', timeForNext: at(12, 30),
    fajr: at(5, 15), sunrise: at(6, 45), dhuhr: at(12, 30),
    asr: at(15, 45), maghrib: at(19, 0), isha: at(20, 30),
  };
}

export const SpiritualService = {
  getCachedLocation(): { lat: number; lon: number } {
    try {
      const s = safeStorage.get('awan.user.location');
      if (s) return JSON.parse(s);
    } catch { /* ignore */ }
    return { lat: 45.7640, lon: 4.8357 }; // Lyon (fallback si GPS absent)
  },

  getPrayerTimes(lat?: number, lon?: number, now: Date = new Date()): PrayerTimesResult {
    try {
      const loc = lat != null && lon != null ? { lat, lon } : this.getCachedLocation();
      const coords = new Coordinates(loc.lat, loc.lon);
      const params = CalculationMethod.MuslimWorldLeague();
      const t = new PrayerTimes(coords, now, params);
      const next = t.nextPrayer(now);
      // Après Ichaa, adhan renvoie 'none' : la prochaine prière est le Fajr de DEMAIN.
      // (Se rabattre sur t.fajr, celui d'aujourd'hui, donnait un compte à rebours négatif.)
      const nextDate = next !== 'none'
        ? (t.timeForPrayer(next) ?? t.fajr)
        : new PrayerTimes(coords, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12), params).fajr;
      return {
        next: next === 'none' ? 'fajr' : next,
        timeForNext: nextDate,
        fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr,
        asr: t.asr, maghrib: t.maghrib, isha: t.isha,
      };
    } catch {
      return fallbackTimes();
    }
  },

  translatePrayer(p: string): string {
    return PRAYER_FR[p] ?? p.toUpperCase();
  },

  getQiblaAngle(lat?: number, lon?: number): number {
    try {
      const loc = lat != null && lon != null ? { lat, lon } : this.getCachedLocation();
      const coords = new Coordinates(loc.lat, loc.lon);
      return Qibla(coords);
    } catch {
      return 119; // Paris fallback bearing toward Mecca
    }
  },
};
