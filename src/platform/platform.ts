import { Platform } from 'react-native';

/**
 * Plateforme d'exécution (jalon J9, phase 0).
 * Natif = téléphone (Android, iOS). Sinon : moteur web, c'est-à-dire AWAN
 * ordinateur dans Electron (ou le navigateur de développement).
 */
export const IS_NATIVE: boolean = Platform.OS === 'android' || Platform.OS === 'ios';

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
  'expo-location':           { mode: 'web',         note: 'géolocalisation du navigateur ; à défaut, position mémorisée ou Qibla par défaut' },
  'expo-sensors':            { mode: 'web',         note: 'capteurs absents sur PC : isAvailableAsync() avant usage' },
  'expo-sqlite':             { mode: 'native-only', note: 'PC : IndexedDB en phase 0, SQLite Electron en phase 1' },
  'expo-notifications':      { mode: 'native-only', note: 'PC : notifications Electron en phase 1' },
  'expo-file-system':        { mode: 'native-only', note: 'PC : téléchargement du fichier' },
  'expo-sharing':            { mode: 'native-only', note: 'PC : téléchargement du fichier' },
  'expo-speech-recognition': { mode: 'native-only', note: 'masqué sur PC : le moteur web envoie la voix à un service en ligne' },
} as const satisfies Record<string, { mode: 'web' | 'native-only'; note: string }>;

export type ExpoModuleName = keyof typeof DESKTOP_MODULE_POLICY;
