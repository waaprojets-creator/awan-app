'use strict';
/**
 * Pont minimal entre la fenêtre et le processus principal (J9 phase 1).
 * Seul le stockage est exposé ; aucune API Node ni ipcRenderer brut.
 */
const { contextBridge, ipcRenderer } = require('electron');

const call = (op, db, ...params) => ipcRenderer.invoke('awan:kv', op, db, ...params);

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
}));
