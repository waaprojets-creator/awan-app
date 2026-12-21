import { Platform } from 'react-native';

/**
 * Plateforme d'exécution (jalon J9, phase 0).
 * Natif = téléphone (Android, iOS). Sinon : moteur web, c'est-à-dire AWAN
 * ordinateur dans Electron (ou le navigateur de développement).
 */
export const IS_NATIVE: boolean = Platform.OS === 'android' || Platform.OS === 'ios';

/** Pont exposé par le logiciel Windows (desktop/preload.cjs). Valeurs en JSON texte. */
export interface DesktopKvBridge {
  get(db: DesktopDb, key: string): Promise<string | null>;
  set(db: DesktopDb, key: string, json: string): Promise<void>;
  delete(db: DesktopDb, key: string): Promise<void>;
  keys(db: DesktopDb, prefix: string, limit: number, offset: number): Promise<string[]>;
  entries(db: DesktopDb, prefix: string): Promise<[string, string][]>;
  /** Écritures atomiques ; json null = suppression. */
  apply(db: DesktopDb, ops: [string, string | null][]): Promise<void>;
  clear(db: DesktopDb): Promise<void>;
  size(db: DesktopDb): Promise<number>;
}
export type DesktopDb = 'user' | 'app';

/** Événement réseau de la synchro relayé par le processus principal. */
export interface DesktopSyncEvent { type: 'open' | 'data' | 'close'; id: number; data?: Uint8Array }

/** Pont de la synchro Wi-Fi du logiciel Windows (J9 phase 2). */
export interface DesktopSyncBridge {
  start(): Promise<{ port: number; hosts: string[] }>;
  stop(): Promise<void>;
  send(id: number, bytes: Uint8Array): Promise<void>;
  close(id: number): Promise<void>;
  /** Clé d'appairage (base64url) dans le coffre Windows. */
  secretSave(b64: string): Promise<void>;
  secretLoad(): Promise<string | null>;
  secretClear(): Promise<void>;
  /** Écrit une sauvegarde JSON ; retourne son chemin. */
  backup(json: string): Promise<string>;
  onEvent(cb: (event: DesktopSyncEvent) => void): () => void;
}

interface DesktopApi { version: number; kv: DesktopKvBridge; sync: DesktopSyncBridge }

function desktopApi(): DesktopApi | null {
  if (IS_NATIVE || typeof window === 'undefined') return null;
  const b = (window as unknown as { awanDesktop?: DesktopApi }).awanDesktop;
  return b && b.version === 1 ? b : null;
}

/** Pont de stockage du logiciel Windows, ou null hors de celui-ci. */
export function desktopBridge(): DesktopKvBridge | null {
  return desktopApi()?.kv ?? null;
}

/** Pont de synchro du logiciel Windows, ou null hors de celui-ci. */
export function desktopSyncBridge(): DesktopSyncBridge | null {
  return desktopApi()?.sync ?? null;
}

/** Vrai dans le logiciel Windows (Electron), faux sur téléphone et en navigateur. */
export const IS_DESKTOP: boolean = desktopBridge() !== null;

/**
 * Comportement sur ordinateur de chaque module Expo utilisé dans `src`.
 * Liste fermée : tout nouveau module doit y figurer (garde CI :
 * tests/unit/desktop-platform.test.ts).
 * - `web`        : implémentation web du module, utilisée telle quelle.
 * - `native-only`: jamais appelé hors téléphone ; chaque fichier qui l'importe
 *                  teste `IS_NATIVE` ou `Platform.OS` (vérifié par le test).
 */
export const DESKTOP_MODULE_POLICY = {
  'expo-crypto':             { mode: 'web',         note: 'randomUUID du navigateur' },
  'expo-status-bar':         { mode: 'web',         note: 'sans effet sur ordinateur' },
  'expo-location':           { mode: 'web',         note: 'refusée par le logiciel Windows (aucun service réseau) : position mémorisée ou Qibla par défaut' },
  'expo-sensors':            { mode: 'web',         note: 'capteurs absents sur PC : isAvailableAsync() avant usage' },
  'expo-sqlite':             { mode: 'native-only', note: 'PC : SQLite du processus principal Electron (DesktopStorage)' },
  'expo-notifications':      { mode: 'native-only', note: 'PC : pas de notifications planifiées (non prévu au plan J9)' },
  'expo-file-system':        { mode: 'native-only', note: 'PC : téléchargement du fichier' },
  'expo-sharing':            { mode: 'native-only', note: 'PC : téléchargement du fichier' },
  'expo-speech-recognition': { mode: 'native-only', note: 'masqué sur PC : le moteur web envoie la voix à un service en ligne' },
  'expo-secure-store':       { mode: 'native-only', note: 'PC : coffre Windows (DPAPI) via le processus principal' },
  'expo-camera':             { mode: 'native-only', note: 'PC : affiche le QR code, ne le lit pas' },
} as const satisfies Record<string, { mode: 'web' | 'native-only'; note: string }>;

export type ExpoModuleName = keyof typeof DESKTOP_MODULE_POLICY;
