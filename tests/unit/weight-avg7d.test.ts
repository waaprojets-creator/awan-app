import { describe, it, expect, vi } from 'vitest';

vi.mock('@/data/storage/storageService', () => ({ getStorage: vi.fn() }));

import { WeightService } from '@/services/weightService';
import type { WeightEntryLatest } from '@/data/schemas/body/weightEntry';

const entry = (date: string, weight: number) => ({ date, weight }) as unknown as WeightEntryLatest;
const ref = new Date(2026, 11, 20, 12);

describe('WeightService.getAvg7d', () => {
  it('aucune pesée : null (et non 0, affiché « 0.0 kg »)', () => {
    expect(WeightService.getAvg7d([], ref)).toBeNull();
  });

  it('pesées toutes anciennes (> 7 j) : null', () => {
    expect(WeightService.getAvg7d([entry('2026-06-13', 80)], ref)).toBeNull();
  });

  it('pesées récentes : moyenne', () => {
    const avg = WeightService.getAvg7d([entry('2026-12-18', 80), entry('2026-12-20', 82), entry('2026-06-01', 50)], ref);
    expect(avg).toBe(81);
  });
});
