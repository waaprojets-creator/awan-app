'use strict';
/**
 * Stockage clé-valeur d'AWAN ordinateur (J9 phase 1).
 * SQLite intégré à Node (node:sqlite), dans le processus principal Electron :
 * aucun module natif à recompiler. Une base par rôle (user, app), comme sur
 * le téléphone. Les valeurs sont stockées en JSON texte.
 */
const { DatabaseSync } = require('node:sqlite');

class KvStore {
  /** @param {string} file chemin du fichier .db, ou ':memory:' */
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
    this.qGet = this.db.prepare('SELECT value FROM kv WHERE key = ?');
    this.qSet = this.db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    this.qDel = this.db.prepare('DELETE FROM kv WHERE key = ?');
    this.qKeys = this.db.prepare("SELECT key FROM kv WHERE substr(key, 1, length(?)) = ? ORDER BY key LIMIT ? OFFSET ?");
    this.qEntries = this.db.prepare("SELECT key, value FROM kv WHERE substr(key, 1, length(?)) = ? ORDER BY key");
    this.qSize = this.db.prepare('SELECT COALESCE(SUM(length(CAST(value AS BLOB))), 0) AS n FROM kv');
  }

  /** @returns {string | null} */
  get(key) {
    const row = this.qGet.get(key);
    return row ? String(row.value) : null;
  }

  set(key, json) { this.qSet.run(key, json); }

  delete(key) { this.qDel.run(key); }

  /** Clés commençant par prefix, triées (pagination facultative). */
  keys(prefix, limit = -1, offset = 0) {
    return this.qKeys.all(prefix, prefix, limit, offset).map((r) => String(r.key));
  }

  /** Paires [clé, json] commençant par prefix, triées par clé. */
  entries(prefix) {
    return this.qEntries.all(prefix, prefix).map((r) => [String(r.key), String(r.value)]);
  }

  /** Écritures et suppressions atomiques : tout ou rien. value null = suppression. */
  apply(ops) {
    this.db.exec('BEGIN');
    try {
      for (const [key, json] of ops) {
        if (json === null) this.qDel.run(key); else this.qSet.run(key, json);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  clear() { this.db.exec('DELETE FROM kv'); }

  /** Somme des tailles des valeurs, en octets (même mesure qu'IndexedDB). */
  size() { return Number(this.qSize.get().n); }

  close() { this.db.close(); }
}

module.exports = { KvStore };
