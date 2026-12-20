import { describe, it, expect, vi } from 'vitest';

vi.mock('@/utils/safeStorage', () => ({ safeStorage: { get: () => null } }));

import { SpiritualService } from '@/utils/spiritualService';

const LYON = { lat: 45.7640, lon: 4.8357 };

describe('SpiritualService.getPrayerTimes — prochaine prière', () => {
  it('après Ichaa : prochaine = Fajr de demain, compte à rebours positif', () => {
    const now = new Date(2026, 11, 20, 23, 30);
    const r = SpiritualService.getPrayerTimes(LYON.lat, LYON.lon, now);
    expect(r.next).toBe('fajr');
    expect(r.timeForNext.getTime()).toBeGreaterThan(now.getTime());
    expect(r.timeForNext.getDate()).toBe(21);
  });

  it('en journée : prochaine prière le jour même, dans le futur', () => {
    const now = new Date(2026, 11, 20, 13, 0);
    const r = SpiritualService.getPrayerTimes(LYON.lat, LYON.lon, now);
    expect(r.next).toBe('asr');
    expect(r.timeForNext.getTime()).toBeGreaterThan(now.getTime());
    expect(r.timeForNext.getDate()).toBe(20);
  });

  it('avant le Fajr : prochaine = Fajr du jour même', () => {
    const now = new Date(2026, 11, 20, 3, 0);
    const r = SpiritualService.getPrayerTimes(LYON.lat, LYON.lon, now);
    expect(r.next).toBe('fajr');
    expect(r.timeForNext.getDate()).toBe(20);
    expect(r.timeForNext.getTime()).toBeGreaterThan(now.getTime());
  });
});
