'use strict';
/**
 * Prépare l'affichage d'AWAN ordinateur : export web d'Expo dans desktop/web.
 * Un seul fichier JS (EXPO_NO_BUNDLE_SPLITTING) : avec le découpage, les
 * imports dynamiques échouaient en production (« Requiring unknown module »,
 * constaté le 21.12.2026, Expo SDK 52). En local, le découpage n'apporte rien.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'desktop/web', '--clear'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, EXPO_NO_BUNDLE_SPLITTING: '1' },
});
process.exit(r.status ?? 1);
