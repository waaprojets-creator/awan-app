import { IS_NATIVE, desktopBridge } from '@/platform/platform';
import type { IStorage } from './IStorage';

// Stub retained for API compat (LockScreen imports it); encryption handled by OS on expo-sqlite
export async function initStorageEncryption(): Promise<void> {}

const MIGRATION_FLAG = 'awan.migration.multidb';

let _appInstance: IStorage | null = null;
let _userInstance: IStorage | null = null;
let _userPromise: Promise<IStorage> | null = null;

function isNativePlatform(): boolean {
  return IS_NATIVE;
}

async function createStorage(role: 'app' | 'user'): Promise<IStorage> {
  if (isNativePlatform()) {
    const { SqliteStorage } = await import('./SqliteStorage');
    const sqlite = new SqliteStorage({
      dbName: role === 'app' ? 'awan-app' : 'awan-user',
      encrypted: false, // chiffrement activé en v6
    });
    await sqlite.open();
    return sqlite;
  }
  // Logiciel Windows : SQLite du processus principal Electron (J9 phase 1).
  const desktop = desktopBridge();
  if (desktop) {
    const { DesktopStorage } = await import('./DesktopStorage');
    return new DesktopStorage(desktop, role);
  }
  if (typeof indexedDB !== 'undefined') {
    const { IndexedDBStorage } = await import('./IndexedDBStorage');
    return new IndexedDBStorage(role === 'app' ? 'awan-app-kv' : 'awan-user-kv');
  }
  const { MemoryStorage } = await import('./MemoryStorage');
  return new MemoryStorage();
}

/**
 * One-shot migration from the legacy single 'awan' / 'awan-kv' DB to the
 * new 'awan-user-*' DB. Runs at most once, marked by safeStorage flag.
 */
async function migrateLegacyData(userStorage: IStorage): Promise<void> {
  // Flag persisté dans le user DB (pas safeStorage) → durable sur natif, ne re-migre pas à chaque boot.
  const flag = await userStorage.get<string>(MIGRATION_FLAG, (raw) => String(raw));
  if (flag === '1') return;
  try {
    let legacyKeys: string[] = [];
    let legacyGet: ((key: string) => Promise<unknown>) | null = null;

    if (isNativePlatform()) {
      const { SqliteStorage } = await import('./SqliteStorage');
      const legacy = new SqliteStorage({ dbName: 'awan', encrypted: false });
      await legacy.open();
      legacyKeys = await legacy.list('');
      legacyGet = (k: string) => legacy.get(k, (raw) => raw);
      for (const key of legacyKeys) {
        const value = await legacyGet(key);
        if (value !== null) await userStorage.set(key, value);
      }
      await legacy.close();
    } else if (!desktopBridge() && typeof indexedDB !== 'undefined') {
      const { IndexedDBStorage, deleteIndexedDB } = await import('./IndexedDBStorage');
      const legacy = new IndexedDBStorage('awan-kv');
      legacyKeys = await legacy.list('');
      for (const key of legacyKeys) {
        const value = await legacy.get(key, (raw) => raw);
        if (value !== null) await userStorage.set(key, value);
      }
      await deleteIndexedDB('awan-kv').catch(() => undefined);
    }
    await userStorage.set(MIGRATION_FLAG, '1');
  } catch {
    /* migration silent — données legacy probablement absentes */
  }
}

/** Storage utilisateur (données perso, chiffré sur natif). Alias par défaut. */
export async function getUserStorage(): Promise<IStorage> {
  if (_userInstance) return _userInstance;
  if (!_userPromise) {
    _userPromise = (async () => {
      const raw = await createStorage('user');
      await migrateLegacyData(raw);
      // Suivi des modifications pour la synchro téléphone ↔ PC (J9 phase 2).
      const { TrackedStorage } = await import('./TrackedStorage');
      const { uuid } = await import('@/utils/id');
      return TrackedStorage.open(raw, uuid);
    })();
  }
  _userInstance = await _userPromise;
  return _userInstance;
}

/** Storage applicatif (catalogues read-only, non chiffré). */
export async function getAppStorage(): Promise<IStorage> {
  if (_appInstance) return _appInstance;
  _appInstance = await createStorage('app');
  return _appInstance;
}

/** Alias de compatibilité — tous les services existants pointent vers getUserStorage(). */
export async function getStorage(): Promise<IStorage> {
  return getUserStorage();
}

export function _setStorageForTest(storage: IStorage): void {
  _userInstance = storage;
  _appInstance = storage;
}

export function _resetStorage(): void {
  _userInstance = null;
  _appInstance = null;
  _userPromise = null;
}
