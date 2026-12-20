import { describe, it, expect, vi, beforeEach } from 'vitest';

// Fausse base expo-sqlite : compte les PRAGMA de taille lus avant les écritures.
const state = { pageCount: 10, pragmaReads: 0, inserts: 0 };
const fakeDb = {
  execAsync: vi.fn(async () => {}),
  closeAsync: vi.fn(async () => {}),
  runAsync: vi.fn(async (sql: string) => { if (sql.startsWith('INSERT')) state.inserts++; }),
  getFirstAsync: vi.fn(async (sql: string) => {
    if (sql === 'PRAGMA page_count') { state.pragmaReads++; return { page_count: state.pageCount }; }
    if (sql === 'PRAGMA page_size') return { page_size: 4096 };
    return null;
  }),
};
vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn(async () => fakeDb) }));

import { SqliteStorage } from '@/data/storage/SqliteStorage';
import { DbFullError, MAX_DB_BYTES } from '@/data/storage/IStorage';

beforeEach(() => {
  state.pageCount = 10; state.pragmaReads = 0; state.inserts = 0;
});

async function openStorage() {
  const st = new SqliteStorage({ dbName: 'test' });
  await st.open();
  return st;
}

describe('SqliteStorage — cache de taille (critère J0 écriture < 2 ms)', () => {
  it('écritures successives : la taille est lue une seule fois, pas avant chaque écriture', async () => {
    const st = await openStorage();
    for (let i = 0; i < 20; i++) await st.set(`k.${i}`, { i });
    expect(state.inserts).toBe(20);
    expect(state.pragmaReads).toBe(1);
  });

  it('la taille en cache est majorée de chaque écriture (jamais sous-estimée)', async () => {
    const st = await openStorage();
    const base = await st.getSizeBytes();
    await st.set('k', { a: 'xxxx' });
    expect(await st.getSizeBytes()).toBe(base + JSON.stringify({ a: 'xxxx' }).length);
  });

  it('limite toujours appliquée : DbFullError quand la taille dépasse MAX_DB_BYTES', async () => {
    state.pageCount = Math.floor(MAX_DB_BYTES / 4096);
    const st = await openStorage();
    await expect(st.set('big', 'x'.repeat(8192))).rejects.toBeInstanceOf(DbFullError);
    expect(state.inserts).toBe(0);
  });

  it('sous la limite : l\'écriture passe', async () => {
    const st = await openStorage();
    await expect(st.set('ok', { v: 1 })).resolves.toBeUndefined();
    expect(state.inserts).toBe(1);
  });

  it('une suppression relit la taille réelle à l\'écriture suivante', async () => {
    const st = await openStorage();
    await st.set('a', { v: 1 });
    await st.delete('a');
    await st.set('b', { v: 2 });
    expect(state.pragmaReads).toBe(2);
  });
});
