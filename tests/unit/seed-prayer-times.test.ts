import { describe, it, expect } from 'vitest';
import { Coordinates, PrayerTimes, CalculationMethod } from 'adhan';
import { seedPrayerTimes, SEED_PRAYER_COORDS } from '@/utils/seedPrayerTimes';

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

function theo(date: string) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new PrayerTimes(
    new Coordinates(SEED_PRAYER_COORDS.lat, SEED_PRAYER_COORDS.lon),
    new Date(y, m - 1, d, 12),
    CalculationMethod.MuslimWorldLeague(),
  );
  const f = (x: Date) => x.getHours() * 60 + x.getMinutes();
  return { sobh: f(t.fajr), dhuhr: f(t.dhuhr), asr: f(t.asr), maghrib: f(t.maghrib), isha: f(t.isha) };
}

describe('seedPrayerTimes', () => {
  it('hiver : Sobh après 6 h, Maghrib avant 17 h 30 (plus d\'inversion été/hiver)', () => {
    const t = seedPrayerTimes('2026-12-20');
    expect(toMin(t.sobh)).toBeGreaterThanOrEqual(6 * 60);
    expect(toMin(t.maghrib)).toBeLessThan(17 * 60 + 30);
  });

  it('été : Sobh avant 4 h 30, Maghrib après 21 h', () => {
    const t = seedPrayerTimes('2026-06-21');
    expect(toMin(t.sobh)).toBeLessThan(4 * 60 + 30);
    expect(toMin(t.maghrib)).toBeGreaterThan(21 * 60);
  });

  it('sans retard : heures égales aux heures théoriques de l\'écran Islam', () => {
    const t = seedPrayerTimes('2026-12-20');
    const th = theo('2026-12-20');
    expect(toMin(t.sobh)).toBe(th.sobh);
    expect(toMin(t.dhuhr)).toBe(th.dhuhr);
    expect(toMin(t.asr)).toBe(th.asr);
    expect(toMin(t.maghrib)).toBe(th.maghrib);
    expect(toMin(t.isha)).toBe(th.isha);
  });

  it('avec retard : jamais avant l\'heure théorique', () => {
    const t = seedPrayerTimes('2026-12-20', { sobh: 12, dhuhr: 30, asr: 5, maghrib: 3, isha: 40 });
    const th = theo('2026-12-20');
    expect(toMin(t.sobh)).toBe(th.sobh + 12);
    expect(toMin(t.dhuhr)).toBe(th.dhuhr + 30);
    expect(toMin(t.maghrib)).toBe(th.maghrib + 3);
  });

  it('un retard négatif est ignoré (pas de prière cochée avant l\'heure)', () => {
    const t = seedPrayerTimes('2026-12-20', { sobh: -30 });
    expect(toMin(t.sobh)).toBe(theo('2026-12-20').sobh);
  });

  it('été : un retard ne fait jamais passer Ichaa ou Witr au lendemain', () => {
    const t = seedPrayerTimes('2026-06-21', { isha: 45, witr: 60 });
    expect(toMin(t.isha)).toBeGreaterThan(20 * 60);
    expect(toMin(t.witr)).toBeGreaterThan(20 * 60);
    expect(toMin(t.witr)).toBeLessThanOrEqual(23 * 60 + 59);
  });

  it('ordre : sunnah de l\'aube avant Sobh, Witr après Ichaa', () => {
    const t = seedPrayerTimes('2026-12-20');
    expect(toMin(t.fajr_sunnah)).toBeLessThan(toMin(t.sobh));
    expect(toMin(t.witr)).toBeGreaterThan(toMin(t.isha));
  });
});
