import { getStorage } from '@/data/storage/storageService';
import { migrateNBackResult, type NBackResultLatest } from '@/data/schemas/cognitive/nbackResult';
import type { NBackScore } from '@/modules/cognitive/nback';
import { dateId, ds } from '@/utils/storage';

const PREFIX = 'cognitive.nback';

/** Parties de N-Back (J7), stockées localement. */
export const NBackService = {
  async save(n: number, trials: number, score: NBackScore, now: Date = new Date()): Promise<NBackResultLatest> {
    const date = ds(now);
    const result: NBackResultLatest = { v: 1, id: dateId(date), date, timestamp: now.getTime(), n, trials, ...score };
    await (await getStorage()).set(`${PREFIX}.${result.id}`, result);
    return result;
  },

  /** Plus récentes d'abord. */
  async getAll(): Promise<NBackResultLatest[]> {
    const all = await (await getStorage()).getAll(`${PREFIX}.`, migrateNBackResult);
    return all.sort((a, b) => b.timestamp - a.timestamp);
  },
};
