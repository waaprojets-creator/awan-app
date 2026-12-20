import { describe, it, expect, vi, beforeEach } from 'vitest';

// Fausse base expo-sqlite : compte les écritures synchrones / asynchrones et les
// lectures de taille (PRAGMA), sur les deux API.
const state = { pageCount: 10, pragmaReads: 0, syncInserts: 0, asyncInserts: 0 };
const pragma = (sql: string) => {
  if (sql === 'PRAGMA page_count') { state.pragmaReads++; return { page_count: state.pageCount }; }
  if (sql === 'PRAGMA page_size') return { page_size: 4096 };
  return null;
};
const fakeDb = {
  execAsync: vi.fn(async () => {}),
  closeAsync: vi.fn(async () => {}),
  runSync: vi.fn((sql: string) => { if (sql.startsWith('INSERT')) state.syncInserts++; }),
  runAsync: vi.fn(async (sql: string) => { if (sql.startsWith('INSERT')) state.asyncInserts++; }),
  getFirstSync: vi.fn(pragma),
  getFirstAsync: vi.fn(async (sql: string) => pragma(sql)),
  withTransactionAsync: vi.fn(async (fn: () => Promise<void>) => { await fn(); }),
};
vi.mock('expo-sqlite', () => ({ openDatabaseAsync: vi.fn(async () => fakeDb) }));

import { SqliteStorage } from '@/data/storage/SqliteStorage';
import { DbFullError, MAX_DB_BYTES } from '@/data/storage/IStorage';

beforeEach(() => {
  Object.assign(state, { pageCount: 10, pragmaReads: 0, syncInserts: 0, asyncInserts: 0 });
});

async function openStorage() {
  const st = new SqliteStorage({ dbName: 'test' });
  await st.open();
  return st;
}

describe('SqliteStorage — écriture synchrone (critère J0 < 2 ms)', () => {
  it('set() écrit par l\'API synchrone, jamais par l\'asynchrone', async () => {
    const st = await openStorage();
    await st.set('k', { v: 1 });
    expect(state.syncInserts).toBe(1);
    expect(state.asyncInserts).toBe(0);
  });

  it('import en transaction : reste asynchrone (ne fige pas l\'interface)', async () => {
    const st = await openStorage();
    await st.transaction(async tx => { for (let i = 0; i < 5; i++) await tx.set(`k.${i}`, { i }); });
    expect(state.asyncInserts).toBe(5);
    expect(state.syncInserts).toBe(0);
  });
});

describe('SqliteStorage — cache de taille', () => {
  it('écritures successives : la taille est lue une seule fois, pas avant chaque écriture', async () => {
    const st = await openStorage();
    for (let i = 0; i < 20; i++) await st.set(`k.${i}`, { i });
    expect(state.syncInserts).toBe(20);
    expect(state.pragmaReads).toBe(1);
  });

  it('la taille en cache est majorée de chaque écriture (jamais sous-estimée)', async () => {
    const st = await openStorage();
    const base = await st.getSizeBytes();
    await st.set('k', { a: 'xxxx' });
    expect(await st.getSizeBytes()).toBe(base + JSON.stringify({ a: 'xxxx' }).length);
  });

  it('limite toujours appliquée : DbFullError au-delà de MAX_DB_BYTES, rien n\'est écrit', async () => {
    state.pageCount = Math.floor(MAX_DB_BYTES / 4096);
    const st = await openStorage();
    await expect(st.set('big', 'x'.repeat(8192))).rejects.toBeInstanceOf(DbFullError);
    expect(state.syncInserts).toBe(0);
  });

  it('limite aussi appliquée dans une transaction d\'import', async () => {
    state.pageCount = Math.floor(MAX_DB_BYTES / 4096);
    const st = await openStorage();
    await expect(st.transaction(tx => tx.set('big', 'x'.repeat(8192)))).rejects.toBeInstanceOf(DbFullError);
    expect(state.asyncInserts).toBe(0);
  });

  it('sous la limite : l\'écriture passe', async () => {
    const st = await openStorage();
    await expect(st.set('ok', { v: 1 })).resolves.toBeUndefined();
    expect(state.syncInserts).toBe(1);
  });

  it('disque plein signalé par SQLite : converti en DbFullError', async () => {
    const st = await openStorage();
    fakeDb.runSync.mockImplementationOnce(() => { throw new Error('database or disk is full'); });
    await expect(st.set('k', { v: 1 })).rejects.toBeInstanceOf(DbFullError);
  });

  it('une suppression relit la taille réelle à l\'écriture suivante', async () => {
    const st = await openStorage();
    await st.set('a', { v: 1 });
    await st.delete('a');
    await st.set('b', { v: 2 });
    expect(state.pragmaReads).toBe(2);
  });
});
