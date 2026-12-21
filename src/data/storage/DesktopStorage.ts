import { ds } from '@/utils/date';
import type { DesktopDb, DesktopKvBridge } from '@/platform/platform';
import { isLocalOnlyKey } from './localOnly';
import { DbFullError, MAX_DB_BYTES, type IStorage, type ITransaction, type ParseFn } from './IStorage';

/**
 * Stockage d'AWAN ordinateur (J9 phase 1) : SQLite dans le processus principal
 * Electron, atteint par le pont `awanDesktop` (desktop/preload.cjs). Mêmes
 * règles que les autres stockages : JSON par clé, plafond MAX_DB_BYTES,
 * données financières exclues de la sauvegarde (J6).
 */
export class DesktopStorage implements IStorage {
  constructor(private readonly kv: DesktopKvBridge, private readonly db: DesktopDb) {}

  async get<T>(key: string, parse: ParseFn<T>): Promise<T | null> {
    const json = await this.kv.get(this.db, key);
    return json === null ? null : parse(JSON.parse(json));
  }

  async set<T>(key: string, value: T): Promise<void> {
    const json = JSON.stringify(value);
    const current = await this.kv.size(this.db);
    if (current + utf8Bytes(json) > MAX_DB_BYTES) throw new DbFullError(current);
    await this.kv.set(this.db, key, json);
  }

  async delete(key: string): Promise<void> {
    await this.kv.delete(this.db, key);
  }

  async getAll<T>(prefix: string, parse: ParseFn<T>): Promise<T[]> {
    const out: T[] = [];
    for (const [, json] of await this.kv.entries(this.db, prefix)) {
      try { out.push(parse(JSON.parse(json))); } catch { /* enregistrement invalide ignoré */ }
    }
    return out;
  }

  async list(prefix: string): Promise<string[]> {
    return this.kv.keys(this.db, prefix, -1, 0);
  }

  async listByPrefix(prefix: string, limit?: number, offset?: number): Promise<string[]> {
    return this.kv.keys(this.db, prefix, limit ?? -1, offset ?? 0);
  }

  async listFiltered(prefix: string, where: Record<string, unknown>): Promise<string[]> {
    return (await this.objects(prefix)).filter(([, o]) => matches(o, where)).map(([k]) => k);
  }

  async aggregate(prefix: string, field: string, op: 'SUM' | 'AVG' | 'COUNT', where?: Record<string, unknown>): Promise<number> {
    let sum = 0; let count = 0;
    for (const [, o] of await this.objects(prefix)) {
      if (where && !matches(o, where)) continue;
      count++;
      const v = o[field];
      if (typeof v === 'number') sum += v;
    }
    if (op === 'COUNT') return count;
    if (op === 'AVG') return count > 0 ? sum / count : 0;
    return sum;
  }

  async query<T>(table: string, where: Partial<T>, parse: ParseFn<T>): Promise<T[]> {
    const out: T[] = [];
    for (const [, json] of await this.kv.entries(this.db, table)) {
      let item: T;
      try { item = parse(JSON.parse(json)); } catch { continue; }
      if (matches(item as Record<string, unknown>, where as Record<string, unknown>)) out.push(item);
    }
    return out;
  }

  /** Transaction réelle : écritures mises en attente, appliquées d'un bloc (tout ou rien). */
  async transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T> {
    const pending = new Map<string, string | null>();
    const tx: ITransaction = {
      get: async <V>(key: string, parse: ParseFn<V>) => {
        if (pending.has(key)) {
          const json = pending.get(key)!;
          return json === null ? null : parse(JSON.parse(json));
        }
        return this.get(key, parse);
      },
      set: async (key, value) => { pending.set(key, JSON.stringify(value)); },
      delete: async (key) => { pending.set(key, null); },
    };
    const result = await fn(tx);
    if (pending.size > 0) {
      const added = [...pending.values()].reduce((n, j) => n + (j === null ? 0 : utf8Bytes(j)), 0);
      const current = await this.kv.size(this.db);
      if (current + added > MAX_DB_BYTES) throw new DbFullError(current);
      await this.kv.apply(this.db, [...pending.entries()]);
    }
    return result;
  }

  async clear(): Promise<void> {
    await this.kv.clear(this.db);
  }

  async exportAll(): Promise<string> {
    const data: Record<string, unknown> = {};
    for (const [key, json] of await this.kv.entries(this.db, '')) {
      if (!isLocalOnlyKey(key)) data[key] = JSON.parse(json);
    }
    return JSON.stringify({ type: 'awan.backup', version: 1, exported: ds(), data });
  }

  async importAll(data: Record<string, unknown>): Promise<void> {
    const ops: [string, string][] = Object.entries(data)
      .filter(([key]) => !isLocalOnlyKey(key))
      .map(([key, value]) => [key, JSON.stringify(value)]);
    if (ops.length > 0) await this.kv.apply(this.db, ops);
  }

  async getSizeBytes(): Promise<number> {
    return this.kv.size(this.db);
  }

  private async objects(prefix: string): Promise<[string, Record<string, unknown>][]> {
    const out: [string, Record<string, unknown>][] = [];
    for (const [key, json] of await this.kv.entries(this.db, prefix)) {
      const v: unknown = JSON.parse(json);
      if (v !== null && typeof v === 'object') out.push([key, v as Record<string, unknown>]);
    }
    return out;
  }
}

function matches(obj: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => obj[k] === v);
}

function utf8Bytes(s: string): number {
  return new TextEncoder().encode(s).length;
}
