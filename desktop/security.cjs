'use strict';
/**
 * Réglages de sécurité Electron d'AWAN ordinateur, regroupés pour être testés
 * (tests/unit/desktop-electron.test.ts). Source : tutoriel sécurité Electron,
 * https://www.electronjs.org/docs/latest/tutorial/security
 */

/** Schéma privé qui sert l'export web local. Aucune URL distante n'est chargée. */
const APP_SCHEME = 'app';
const APP_ORIGIN = `${APP_SCHEME}://awan`;

/** webPreferences de la fenêtre : isolation, bac à sable, pas d'accès Node. */
const WEB_PREFERENCES = Object.freeze({
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  webSecurity: true,
  allowRunningInsecureContent: false,
  experimentalFeatures: false,
  enableBlinkFeatures: '',
  webviewTag: false,
  spellcheck: false,
});

/**
 * Politique de contenu : tout vient de l'application elle-même.
 * 'unsafe-inline' pour les styles : react-native-web injecte ses styles en ligne.
 * Aucune connexion réseau autorisée (connect-src 'self').
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** Seules les autorisations listées sont accordées (aucune pour l'instant). */
const ALLOWED_PERMISSIONS = Object.freeze([]);

/** Vrai si l'URL appartient à l'application (navigation et appels IPC). */
function isAppUrl(url) {
  try { return new URL(url).origin === APP_ORIGIN || String(url).startsWith(`${APP_ORIGIN}/`); }
  catch { return false; }
}

module.exports = { APP_SCHEME, APP_ORIGIN, WEB_PREFERENCES, CSP, ALLOWED_PERMISSIONS, isAppUrl };
