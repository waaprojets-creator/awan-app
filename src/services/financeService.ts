import { getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import {
  FINANCE_PROFILE_KEY, migrateFinanceProfile, type FinanceProfileLatest,
} from '@/data/schemas/finance/financeProfile';
import { computeVhn, computeRunway } from '@/modules/finance/econometrics';
import { addDaysIso, ds } from '@/utils/date';
import { WeeklyTimeService } from './weeklyTimeService';

/** Fenêtre d'observation des heures de production pour la VHN. */
export const VHN_WINDOW_DAYS = 30;

export interface Econometrics {
  profile: FinanceProfileLatest | null;
  /** Heures de production réellement faites (occurrences cochées) sur la fenêtre. */
  productionH: number;
  vhn: number | null;
  runwayMonths: number | null;
}

/** Profil financier, VHN et runway. Lecture et écriture locales uniquement. */
export const FinanceService = {
  async getProfile(): Promise<FinanceProfileLatest | null> {
    return (await getStorage()).get(FINANCE_PROFILE_KEY, migrateFinanceProfile);
  },

  async saveProfile(p: Omit<FinanceProfileLatest, 'v' | 'updatedAt'>): Promise<FinanceProfileLatest> {
    const profile: FinanceProfileLatest = { v: 1, ...p, updatedAt: Date.now() };
    await (await getStorage()).set(FINANCE_PROFILE_KEY, profile);
    eventBus.emit('finance.updated', {});
    return profile;
  },

  async econometrics(today: string = ds(new Date())): Promise<Econometrics> {
    const from = addDaysIso(today, -(VHN_WINDOW_DAYS - 1));
    const [profile, frame] = await Promise.all([
      FinanceService.getProfile(),
      WeeklyTimeService.period(from, today),
    ]);
    return {
      profile,
      productionH: frame.productionDoneH ?? 0,
      vhn: computeVhn(profile?.monthlyNetIncome ?? null, frame.productionDoneH ?? 0, frame.days),
      runwayMonths: computeRunway(profile?.liquidSavings ?? null, profile?.monthlyExpenses ?? null),
    };
  },
};
