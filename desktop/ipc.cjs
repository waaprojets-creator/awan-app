'use strict';
/**
 * Contrôle strict des appels de stockage venus de la fenêtre (J9 phase 1).
 * Toute donnée reçue par IPC est non fiable : type, base et opération sont
 * vérifiés avant d'atteindre SQLite.
 */
const DBS = ['user', 'app'];
const isStr = (v) => typeof v === 'string';
const isInt = (v) => Number.isInteger(v);

/** Opération autorisée → contrôle de ses paramètres. */
const OPS = {
  get: (p) => p.length === 1 && isStr(p[0]),
  set: (p) => p.length === 2 && isStr(p[0]) && isStr(p[1]),
  delete: (p) => p.length === 1 && isStr(p[0]),
  keys: (p) => p.length === 3 && isStr(p[0]) && isInt(p[1]) && isInt(p[2]) && p[1] >= -1 && p[2] >= 0,
  entries: (p) => p.length === 1 && isStr(p[0]),
  apply: (p) => p.length === 1 && Array.isArray(p[0])
    && p[0].every((o) => Array.isArray(o) && o.length === 2 && isStr(o[0]) && (o[1] === null || isStr(o[1]))),
  clear: (p) => p.length === 0,
  size: (p) => p.length === 0,
};

/** @returns {{ op: string, db: 'user' | 'app', params: unknown[] }} */
function validateKvCall(args) {
  const [op, db, ...params] = args;
  if (!isStr(op) || !Object.prototype.hasOwnProperty.call(OPS, op)) throw new Error('opération inconnue');
  if (!DBS.includes(db)) throw new Error('base inconnue');
  if (!OPS[op](params)) throw new Error(`paramètres invalides pour ${op}`);
  return { op, db, params };
}

const MAX_SYNC_SEND = 32 * 1024 * 1024 + 4;
const MAX_BACKUP = 32 * 1024 * 1024;
const isId = (v) => Number.isInteger(v) && v > 0;

/** Opérations de synchro, de coffre et de sauvegarde → contrôle des paramètres. */
const SYNC_OPS = {
  start: (p) => p.length === 0,
  stop: (p) => p.length === 0,
  send: (p) => p.length === 2 && isId(p[0]) && p[1] instanceof Uint8Array && p[1].length <= MAX_SYNC_SEND,
  close: (p) => p.length === 1 && isId(p[0]),
  secretSave: (p) => p.length === 1 && isStr(p[0]) && /^[A-Za-z0-9_-]{43}$/.test(p[0]),
  secretLoad: (p) => p.length === 0,
  secretClear: (p) => p.length === 0,
  backup: (p) => p.length === 1 && isStr(p[0]) && p[0].length <= MAX_BACKUP,
};

/** @returns {{ op: string, params: unknown[] }} */
function validateSyncCall(args) {
  const [op, ...params] = args;
  if (!isStr(op) || !Object.prototype.hasOwnProperty.call(SYNC_OPS, op)) throw new Error('opération inconnue');
  if (!SYNC_OPS[op](params)) throw new Error(`paramètres invalides pour ${op}`);
  return { op, params };
}

module.exports = { validateKvCall, validateSyncCall, KV_OPS: Object.keys(OPS), SYNC_OPS: Object.keys(SYNC_OPS) };
