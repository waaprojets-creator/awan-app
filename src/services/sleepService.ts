import { ds } from '@/utils/date';
import { getStorage } from '@/data/storage/storageService';
import { migrateSleepEntry } from '@/data/schemas/sleep/sleepEntry';
import type { SleepEntryLatest } from '@/data/schemas/sleep/sleepEntry';

const SLEEP_PREFIX = 'sleep.entry';

// Clé : sleep.entry.{YYYY-MM-DD}.{ms}  (id = dateId)
function sleepKey(entry: SleepEntryLatest): string {
  return `${SLEEP_PREFIX}.${entry.id}`;
}

export const SleepService = {
  async getAll(): Promise<SleepEntryLatest[]> {
    const storage = await getStorage();
    const keys = await storage.list(SLEEP_PREFIX);
    const all = await Promise.all(keys.map(k => storage.get(k, migrateSleepEntry)));
    return all
      .filter((e): e is SleepEntryLatest => e !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  async getByDate(date: string): Promise<SleepEntryLatest[]> {
    const storage = await getStorage();
    const keys = await storage.list(`${SLEEP_PREFIX}.${date}`);
    const all = await Promise.all(keys.map(k => storage.get(k, migrateSleepEntry)));
    return all
      .filter((e): e is SleepEntryLatest => e !== null)
      .sort((a, b) => a.timestamp - b.timestamp);
  },

  async getLast7Days(): Promise<SleepEntryLatest[]> {
    const all = await SleepService.getAll();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = ds(cutoff);
    return all.filter(e => e.date >= cutoffStr);
  },

  async save(entry: SleepEntryLatest): Promise<void> {
    const storage = await getStorage();
    await storage.set(sleepKey(entry), entry);
  },

  async delete(id: string): Promise<void> {
    const storage = await getStorage();
    await storage.delete(`${SLEEP_PREFIX}.${id}`);
  },

  avgDurationH(entries: SleepEntryLatest[]): number {
    if (entries.length === 0) return 0;
    return entries.reduce((acc, e) => acc + e.durationH, 0) / entries.length;
  },
};
