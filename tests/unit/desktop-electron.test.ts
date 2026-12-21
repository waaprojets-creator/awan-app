import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { DesktopStorage } from '@/data/storage/DesktopStorage';
import { DbFullError, MAX_DB_BYTES } from '@/data/storage/IStorage';
import type { DesktopKvBridge } from '@/platform/platform';

const require = createRequire(import.meta.url);
const { KvStore } = require('../../desktop/kvStore.cjs');
const { validateKvCall, KV_OPS } = require('../../desktop/ipc.cjs');
const sec = require('../../desktop/security.cjs');

/** Pont factice branché sur une vraie base SQLite en mémoire (même code que le logiciel). */
function memoryBridge(): DesktopKvBridge {
  const stores = { user: new KvStore(':memory:'), app: new KvStore(':memory:') };
  const call = (op: string, db: 'user' | 'app', ...params: unknown[]) => {
    const { op: o, db: d, params: p } = validateKvCall([op, db, ...params]);
    return Promise.resolve(stores[d as 'user' | 'app'][o](...p));
  };
  return {
    get: (db, k) => call('get', db, k),
    set: (db, k, j) => call('set', db, k, j),
    delete: (db, k) => call('delete', db, k),
    keys: (db, p, l, o) => call('keys', db, p, l, o),
    entries: (db, p) => call('entries', db, p),
    apply: (db, ops) => call('apply', db, ops),
    clear: (db) => call('clear', db),
    size: (db) => call('size', db),
  } as DesktopKvBridge;
}

const anyParse = (raw: unknown) => raw;

describe('AWAN ordinateur — base SQLite (desktop/kvStore.cjs)', () => {
  it('écrit, relit, remplace et supprime', () => {
    const kv = new KvStore(':memory:');
    expect(kv.get('a')).toBeNull();
    kv.set('a', '1'); kv.set('a', '2');
    expect(kv.get('a')).toBe('2');
    kv.delete('a');
    expect(kv.get('a')).toBeNull();
  });

  it('liste par préfixe, triée, paginée, sans confondre les préfixes', () => {
    const kv = new KvStore(':memory:');
    for (const k of ['x.3', 'x.1', 'x.2', 'xy.1', 'y.1']) kv.set(k, '0');
    expect(kv.keys('x.', -1, 0)).toEqual(['x.1', 'x.2', 'x.3']);
    expect(kv.keys('x.', 1, 1)).toEqual(['x.2']);
    expect(kv.keys('x%', -1, 0)).toEqual([]); // pas de joker LIKE
    expect(kv.entries('y.')).toEqual([['y.1', '0']]);
  });

  it('apply est atomique : une erreur annule tout', () => {
    const kv = new KvStore(':memory:');
    kv.set('keep', '1');
    expect(() => kv.apply([['a', '1'], ['b', {} as unknown as string]])).toThrow();
    expect(kv.get('a')).toBeNull();
    kv.apply([['a', '1'], ['keep', null]]);
    expect(kv.get('a')).toBe('1');
    expect(kv.get('keep')).toBeNull();
  });

  it('mesure la taille en octets UTF-8', () => {
    const kv = new KvStore(':memory:');
    kv.set('a', '"é"');
    expect(kv.size()).toBe(4);
  });
});

describe('AWAN ordinateur — contrôle des appels (desktop/ipc.cjs)', () => {
  it('accepte un appel valide', () => {
    expect(validateKvCall(['keys', 'user', 'p.', -1, 0])).toEqual({ op: 'keys', db: 'user', params: ['p.', -1, 0] });
  });

  it.each([
    [['exec', 'user', 'DROP TABLE kv']],
    [['constructor', 'user']],
    [['get', 'finance', 'k']],
    [['get', 'user', 42]],
    [['set', 'user', 'k', { a: 1 }]],
    [['keys', 'user', 'p', 1.5, 0]],
    [['apply', 'user', [['k', 1]]]],
    [['clear', 'user', 'extra']],
  ])('refuse %j', (args) => {
    expect(() => validateKvCall(args)).toThrow();
  });

  it('les opérations exposées sont exactement celles du pont', () => {
    const preload = readFileSync('desktop/preload.cjs', 'utf-8');
    for (const op of KV_OPS) expect(preload).toContain(`call('${op}'`);
  });
});

describe('AWAN ordinateur — sécurité Electron (desktop/security.cjs, main.cjs)', () => {
  const main = readFileSync('desktop/main.cjs', 'utf-8');
  const preload = readFileSync('desktop/preload.cjs', 'utf-8');

  it('fenêtre isolée, en bac à sable, sans Node', () => {
    expect(sec.WEB_PREFERENCES).toMatchObject({
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
    });
    expect(main).toMatch(/webPreferences: \{ \.\.\.WEB_PREFERENCES, preload:/);
  });

  it('aucune source réseau dans la politique de contenu', () => {
    expect(sec.CSP).toContain("connect-src 'self'");
    expect(sec.CSP).toContain("script-src 'self'");
    expect(sec.CSP).not.toMatch(/https?:|\*|unsafe-eval/);
    expect(main).toContain("'Content-Security-Policy': CSP");
  });

  it('navigation, nouvelles fenêtres, webview et autorisations bloquées', () => {
    expect(main).toMatch(/will-navigate[^\n]*preventDefault/);
    expect(main).toMatch(/setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/);
    expect(main).toMatch(/will-attach-webview[^\n]*preventDefault/);
    expect(main).toContain('setPermissionRequestHandler');
    expect(sec.ALLOWED_PERMISSIONS).toEqual([]);
  });

  it('seul le contenu local est chargé, et seuls ses appels sont servis', () => {
    expect(main).not.toMatch(/loadURL\(\s*['"`]https?:/);
    expect(main).toContain('loadURL(`${APP_ORIGIN}/`)');
    expect(main).toMatch(/isAppUrl\(event\.senderFrame\.url\)/);
    expect(sec.isAppUrl('app://awan/index.html')).toBe(true);
    expect(sec.isAppUrl('app://awan.evil/x')).toBe(false);
    expect(sec.isAppUrl('https://awan/')).toBe(false);
  });

  it('le pont n’expose pas ipcRenderer brut', () => {
    expect(preload).not.toMatch(/exposeInMainWorld\([^)]*ipcRenderer\b(?!\.invoke)/);
    expect(preload).not.toMatch(/ipcRenderer[,}]/);
  });

  it('une seule instance écrit dans la base', () => {
    expect(main).toContain('requestSingleInstanceLock()');
  });

  it('version installée : port de débogage refusé', () => {
    expect(main).toMatch(/app\.isPackaged && process\.argv\.some\(\(a\) => \/\^--\(remote-debugging\|inspect\)\/\.test\(a\)\)\) app\.exit\(1\)/);
  });

  it('empaquetage : fuses de sécurité et fichiers limités', () => {
    const forge = readFileSync('desktop/forge.config.js', 'utf-8');
    for (const fuse of ['RunAsNode]: false', 'EnableNodeOptionsEnvironmentVariable]: false', 'EnableNodeCliInspectArguments]: false',
      'EnableEmbeddedAsarIntegrityValidation]: true', 'OnlyLoadAppFromAsar]: true', 'GrantFileProtocolExtraPrivileges]: false']) {
      expect(forge).toContain(fuse);
    }
    expect(forge).toContain('asar: true');
    const keep = new RegExp(forge.match(/const KEEP = \/(.+)\/;/)![1]!);
    for (const f of ['/main.cjs', '/preload.cjs', '/syncServer.cjs', '/web/index.html']) expect(keep.test(f), f).toBe(true);
    for (const f of ['/forge.config.js', '/build-web.cjs', '/node_modules/electron/index.js', '/out/x']) expect(keep.test(f), f).toBe(false);
  });
});

describe('AWAN ordinateur — DesktopStorage', () => {
  it('écrit et relit des objets JSON', async () => {
    const s = new DesktopStorage(memoryBridge(), 'user');
    await s.set('t.1', { a: 1, d: 'x' });
    await s.set('t.2', { a: 3, d: 'y' });
    expect(await s.get('t.1', anyParse)).toEqual({ a: 1, d: 'x' });
    expect(await s.get('absent', anyParse)).toBeNull();
    expect(await s.list('t.')).toEqual(['t.1', 't.2']);
    expect(await s.listFiltered('t.', { d: 'y' })).toEqual(['t.2']);
    expect(await s.aggregate('t.', 'a', 'SUM')).toBe(4);
    expect(await s.aggregate('t.', 'a', 'AVG', { d: 'x' })).toBe(1);
    expect(await s.getAll('t.', anyParse)).toHaveLength(2);
  });

  it('refuse d’écrire au-delà du plafond, et accepte en dessous', async () => {
    const s = new DesktopStorage(memoryBridge(), 'user');
    await expect(s.set('big', 'x'.repeat(MAX_DB_BYTES))).rejects.toBeInstanceOf(DbFullError);
    await expect(s.set('small', 'x')).resolves.toBeUndefined();
  });

  it('transaction : lit ses propres écritures, n’écrit rien en cas d’erreur', async () => {
    const s = new DesktopStorage(memoryBridge(), 'user');
    await s.set('k', 1);
    await expect(s.transaction(async (tx) => {
      await tx.set('k', 2);
      expect(await tx.get('k', anyParse)).toBe(2);
      throw new Error('échec');
    })).rejects.toThrow('échec');
    expect(await s.get('k', anyParse)).toBe(1);
    await s.transaction(async (tx) => { await tx.set('k', 3); await tx.delete('z'); });
    expect(await s.get('k', anyParse)).toBe(3);
  });

  it('sauvegarde et restauration excluent les données financières (J6)', async () => {
    const s = new DesktopStorage(memoryBridge(), 'user');
    await s.set('finance.profile', { income: 1 });
    await s.set('sleep.1', { h: 7 });
    const backup = JSON.parse(await s.exportAll()) as { type: string; data: Record<string, unknown> };
    expect(backup.type).toBe('awan.backup');
    expect(Object.keys(backup.data)).toEqual(['sleep.1']);
    const t = new DesktopStorage(memoryBridge(), 'user');
    await t.importAll({ 'finance.x': 1, 'sleep.2': { h: 8 } });
    expect(await t.list('')).toEqual(['sleep.2']);
  });

  it('les bases user et app sont séparées', async () => {
    const b = memoryBridge();
    await new DesktopStorage(b, 'user').set('k', 1);
    expect(await new DesktopStorage(b, 'app').get('k', anyParse)).toBeNull();
  });
});
