'use strict';
/**
 * Pont minimal entre la fenêtre et le processus principal (J9 phase 1).
 * Exposé : stockage, synchro Wi-Fi (J9 phase 2). Aucune API Node ni ipcRenderer brut.
 */
const { contextBridge, ipcRenderer } = require('electron');

const call = (op, db, ...params) => ipcRenderer.invoke('awan:kv', op, db, ...params);
const sync = (op, ...params) => ipcRenderer.invoke('awan:sync', op, ...params);

contextBridge.exposeInMainWorld('awanDesktop', Object.freeze({
  version: 1,
  kv: Object.freeze({
    get: (db, key) => call('get', db, key),
    set: (db, key, json) => call('set', db, key, json),
    delete: (db, key) => call('delete', db, key),
    keys: (db, prefix, limit, offset) => call('keys', db, prefix, limit, offset),
    entries: (db, prefix) => call('entries', db, prefix),
    apply: (db, ops) => call('apply', db, ops),
    clear: (db) => call('clear', db),
    size: (db) => call('size', db),
  }),
  sync: Object.freeze({
    start: () => sync('start'),
    stop: () => sync('stop'),
    send: (id, bytes) => sync('send', id, bytes),
    close: (id) => sync('close', id),
    secretSave: (b64) => sync('secretSave', b64),
    secretLoad: () => sync('secretLoad'),
    secretClear: () => sync('secretClear'),
    backup: (json) => sync('backup', json),
    /** Événements réseau ; seul l'objet événement est transmis, jamais l'objet IPC. */
    onEvent: (cb) => {
      const handler = (_e, event) => cb(event);
      ipcRenderer.on('awan:sync-event', handler);
      return () => ipcRenderer.removeListener('awan:sync-event', handler);
    },
  }),
}));
