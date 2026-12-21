import { BASE_HLC, compareHlc, HlcClock, type Hlc } from '@/modules/sync/hlc';
import { CLOCK_KEY, DEVICE_KEY, META_PREFIX, isSyncedKey } from '@/modules/sync/scope';
import type { IStorage, ITransaction, ParseFn } from './IStorage';

/** Date et état d'une clé suivie : `d` vrai = supprimée (pierre tombale). */
export interface SyncMeta { h: Hlc; d: boolean }
export type SyncDigest = Map<string, SyncMeta>;

const asString = (raw: unknown) => String(raw);
const encodeMeta = (m: SyncMeta) => (m.d ? `${m.h}|d` : m.h);
function decodeMeta(raw: string): SyncMeta {
  return raw.endsWith('|d') ? { h: raw.slice(0, -2), d: true } : { h: raw, d: false };
}

/**
 * Stockage utilisateur avec suivi des modifications (J9 phase 2).
 * Chaque écriture ou suppression d'une clé synchronisée enregistre sa date HLC
 * (`~sync.m.<clé>`) ; une suppression laisse une pierre tombale (parade D3).
 * Les données présentes avant la synchro n'ont pas de date : elles valent
 * BASE_HLC, identique sur tous les appareils.
 */
export class TrackedStorage implements IStorage {
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  private constructor(readonly inner: IStorage, readonly clock: HlcClock) {}

  /** Ouvre le suivi : identifiant d'appareil (créé au besoin) et reprise de l'horloge. */
  static async open(inner: IStorage, newDeviceId: () => string, now?: () => number): Promise<TrackedStorage> {
    let device = await inner.get(DEVICE_KEY, asString);
    if (!device) {
      device = newDeviceId().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
      await inner.set(DEVICE_KEY, device);
    }
    const clock = new HlcClock(device, now);
    const last = await inner.get(CLOCK_KEY, asString);
    if (last) clock.observe(last);
    return new TrackedStorage(inner, clock);
  }

  get device(): string { return this.clock.device; }

  // ── Lectures : inchangées ────────────────────────────────────────────────
  get<T>(key: string, parse: ParseFn<T>) { return this.inner.get(key, parse); }
  getAll<T>(prefix: string, parse: ParseFn<T>) { return this.inner.getAll(prefix, parse); }
  list(prefix: string) { return this.inner.list(prefix); }
  listFiltered(prefix: string, where: Record<string, unknown>) { return this.inner.listFiltered(prefix, where); }
  listByPrefix(prefix: string, limit?: number, offset?: number) { return this.inner.listByPrefix(prefix, limit, offset); }
  aggregate(prefix: string, field: string, op: 'SUM' | 'AVG' | 'COUNT', where?: Record<string, unknown>) {
    return this.inner.aggregate(prefix, field, op, where);
  }
  query<T>(table: string, where: Partial<T>, parse: ParseFn<T>) { return this.inner.query(table, where, parse); }
  exportAll() { return this.inner.exportAll(); }
  getSizeBytes() { return this.inner.getSizeBytes(); }

  // ── Écritures : datées ───────────────────────────────────────────────────
  async set<T>(key: string, value: T): Promise<void> {
    await this.inner.set(key, value);
    if (isSyncedKey(key)) await this.inner.set(META_PREFIX + key, encodeMeta({ h: this.tick(), d: false }));
  }

  async delete(key: string): Promise<void> {
    await this.inner.delete(key);
    if (isSyncedKey(key)) await this.inner.set(META_PREFIX + key, encodeMeta({ h: this.tick(), d: true }));
  }

  transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T> {
    return this.inner.transaction((tx) => fn({
      get: (k, p) => tx.get(k, p),
      set: async (k, v) => {
        await tx.set(k, v);
        if (isSyncedKey(k)) await tx.set(META_PREFIX + k, encodeMeta({ h: this.tick(), d: false }));
      },
      delete: async (k) => {
        await tx.delete(k);
        if (isSyncedKey(k)) await tx.set(META_PREFIX + k, encodeMeta({ h: this.tick(), d: true }));
      },
    }));
  }

  async importAll(data: Record<string, unknown>): Promise<void> {
    await this.inner.importAll(data);
    const keys = Object.keys(data).filter(isSyncedKey);
    if (keys.length === 0) return;
    await this.inner.transaction(async (tx) => {
      for (const k of keys) await tx.set(META_PREFIX + k, encodeMeta({ h: this.tick(), d: false }));
    });
  }

  /** Efface tout, mais garde l'identité, l'horloge et une pierre tombale par clé (sinon la synchro les ferait revenir). */
  async clear(): Promise<void> {
    const keys = (await this.inner.list('')).filter(isSyncedKey);
    const device = this.device;
    await this.inner.clear();
    await this.inner.transaction(async (tx) => {
      await tx.set(DEVICE_KEY, device);
      for (const k of keys) await tx.set(META_PREFIX + k, encodeMeta({ h: this.tick(), d: true }));
      await tx.set(CLOCK_KEY, this.clock.last());
    });
  }

  // ── Synchro ──────────────────────────────────────────────────────────────
  /**
   * Premier appairage côté PC : efface données et dates, sans pierres tombales,
   * pour adopter l'état du téléphone. L'identité et l'horloge sont conservées.
   */
  async resetForAdopt(): Promise<void> {
    const device = this.device;
    await this.inner.clear();
    await this.inner.transaction(async (tx) => {
      await tx.set(DEVICE_KEY, device);
      await tx.set(CLOCK_KEY, this.clock.last());
    });
  }

  /** État daté de toutes les clés synchronisées (données sans date : BASE_HLC). */
  async digest(): Promise<SyncDigest> {
    const out: SyncDigest = new Map();
    for (const k of await this.inner.list(META_PREFIX)) {
      const raw = await this.inner.get(k, asString);
      if (raw !== null) out.set(k.slice(META_PREFIX.length), decodeMeta(raw));
    }
    for (const k of await this.inner.list('')) {
      if (isSyncedKey(k) && !out.has(k)) out.set(k, { h: BASE_HLC, d: false });
    }
    return out;
  }

  /** Valeur JSON d'une clé (null si absente), pour l'envoi. */
  async readValue(key: string): Promise<unknown> {
    return this.inner.get(key, (raw) => raw);
  }

  /**
   * Applique une modification reçue si elle est plus récente que l'état local
   * (la plus récente l'emporte, clé par clé). Retourne vrai si appliquée.
   */
  async applyRemote(key: string, meta: SyncMeta, value: unknown): Promise<boolean> {
    if (!isSyncedKey(key)) return false;
    const localRaw = await this.inner.get(META_PREFIX + key, asString);
    const local = localRaw !== null ? decodeMeta(localRaw)
      : (await this.inner.get(key, (r) => r)) !== null ? { h: BASE_HLC, d: false } : undefined;
    if (local && compareHlc(meta.h, local.h) <= 0) return false;
    await this.inner.transaction(async (tx) => {
      if (meta.d) await tx.delete(key); else await tx.set(key, value);
      await tx.set(META_PREFIX + key, encodeMeta(meta));
    });
    this.clock.observe(meta.h);
    this.schedulePersist();
    return true;
  }

  /** Enregistre l'horloge tout de suite (fin de synchro, tests). */
  async flushClock(): Promise<void> {
    if (this.persistTimer) { clearTimeout(this.persistTimer); this.persistTimer = null; }
    await this.inner.set(CLOCK_KEY, this.clock.last());
  }

  private tick(): Hlc {
    const h = this.clock.tick();
    this.schedulePersist();
    return h;
  }

  // Horloge enregistrée avec un court délai : une écriture de plus par rafale, pas par donnée.
  private schedulePersist(): void {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.inner.set(CLOCK_KEY, this.clock.last()).catch(() => { /* reprise au prochain tick */ });
    }, 500);
  }
}
