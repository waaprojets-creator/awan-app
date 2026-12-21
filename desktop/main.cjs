'use strict';
/**
 * AWAN ordinateur — processus principal Electron (J9 phase 1).
 * Affiche l'export web d'AWAN (dossier web/, servi par le schéma privé app://)
 * et tient les bases SQLite. Aucune URL distante n'est chargée.
 */
const path = require('node:path');
const fs = require('node:fs/promises');
const { app, BrowserWindow, Menu, ipcMain, protocol, safeStorage, session } = require('electron');
const { KvStore } = require('./kvStore.cjs');
const { validateKvCall, validateSyncCall } = require('./ipc.cjs');
const { SyncServer } = require('./syncServer.cjs');
const { APP_SCHEME, APP_ORIGIN, WEB_PREFERENCES, CSP, ALLOWED_PERMISSIONS, isAppUrl } = require('./security.cjs');

const WEB_ROOT = path.join(__dirname, 'web');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.map': 'application/json',
};

protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Version installée : pas de port de débogage (il donnerait accès à la page et au pont).
if (app.isPackaged && process.argv.some((a) => /^--(remote-debugging|inspect)/.test(a))) app.exit(1);

// Une seule instance : deux processus n'écrivent jamais dans la même base.
if (!app.requestSingleInstanceLock()) app.quit();

/** @type {{ user: KvStore, app: KvStore } | null} */
let stores = null;
/** @type {BrowserWindow | null} */
let win = null;
/** @type {SyncServer | null} */
let syncServer = null;

async function serve(request) {
  const { pathname } = new URL(request.url);
  const rel = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  let file = path.join(WEB_ROOT, rel);
  // Pas de sortie du dossier web/ (chemins « .. »).
  if (file !== WEB_ROOT && !file.startsWith(WEB_ROOT + path.sep)) return new Response('', { status: 403 });
  let body;
  try {
    if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
    body = await fs.readFile(file);
  } catch {
    file = path.join(WEB_ROOT, 'index.html');
    body = await fs.readFile(file);
  }
  return new Response(body, {
    headers: {
      'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 420,
    minHeight: 640,
    show: false,
    backgroundColor: '#000000',
    title: 'AWAN',
    autoHideMenuBar: true,
    webPreferences: { ...WEB_PREFERENCES, preload: path.join(__dirname, 'preload.cjs') },
  });
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  win.loadURL(`${APP_ORIGIN}/`);
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (event, url) => { if (!isAppUrl(url)) event.preventDefault(); });
  contents.on('will-redirect', (event, url) => { if (!isAppUrl(url)) event.preventDefault(); });
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(ALLOWED_PERMISSIONS.includes(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.includes(permission));
  protocol.handle(APP_SCHEME, serve);

  const dir = app.getPath('userData');
  stores = {
    user: new KvStore(path.join(dir, 'awan-user.db')),
    app: new KvStore(path.join(dir, 'awan-app.db')),
  };

  ipcMain.handle('awan:kv', (event, ...args) => {
    if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error('appel refusé : origine inconnue');
    const { op, db, params } = validateKvCall(args);
    return stores[db][op](...params);
  });

  // Synchro Wi-Fi (J9 phase 2) : serveur réseau, clé d'appairage dans le coffre Windows, sauvegarde.
  syncServer = new SyncServer((event) => win?.webContents.send('awan:sync-event', event));
  const secretFile = path.join(dir, 'sync-secret.bin');
  const syncOps = {
    start: () => syncServer.start(),
    stop: () => syncServer.stop(),
    send: (id, bytes) => syncServer.send(id, bytes),
    close: (id) => syncServer.close(id),
    secretSave: async (b64) => {
      // Coffre Windows (DPAPI) : la clé n'est jamais écrite en clair.
      if (!safeStorage.isEncryptionAvailable()) throw new Error('coffre Windows indisponible');
      await fs.writeFile(secretFile, safeStorage.encryptString(b64));
    },
    secretLoad: async () => {
      try { return safeStorage.decryptString(await fs.readFile(secretFile)); } catch { return null; }
    },
    secretClear: () => fs.rm(secretFile, { force: true }),
    backup: async (json) => {
      const backups = path.join(dir, 'sauvegardes');
      await fs.mkdir(backups, { recursive: true });
      const file = path.join(backups, `awan-avant-appairage-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      await fs.writeFile(file, json, 'utf-8');
      return file;
    },
  };
  ipcMain.handle('awan:sync', (event, ...args) => {
    if (!event.senderFrame || !isAppUrl(event.senderFrame.url)) throw new Error('appel refusé : origine inconnue');
    const { op, params } = validateSyncCall(args);
    return syncOps[op](...params);
  });

  createWindow();
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => {
  syncServer?.stop();
  stores?.user.close();
  stores?.app.close();
  stores = null;
});
