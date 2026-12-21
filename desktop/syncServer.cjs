'use strict';
/**
 * Serveur réseau de la synchro d'AWAN ordinateur (J9 phase 2).
 * Écoute le réseau local ; relaie les octets bruts à la fenêtre, qui déchiffre
 * et applique (src/modules/sync). Une seule connexion à la fois, adresses
 * privées uniquement, délai d'inactivité, volume plafonné.
 */
const net = require('node:net');
const os = require('node:os');

const SYNC_PORT = 47321;
const IDLE_MS = 60_000;
const MAX_BYTES_PER_CONNECTION = 64 * 1024 * 1024;

/** Adresse IPv4 privée (RFC 1918), éventuellement au format IPv6 mappé. */
function isPrivateIPv4(addr) {
  const a = String(addr || '').replace(/^::ffff:/, '');
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a);
  if (!m) return false;
  const [x, y] = [Number(m[1]), Number(m[2])];
  return x === 10 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168);
}

/** Adresses du PC sur le réseau local (pour le QR code). */
function localHosts() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal && isPrivateIPv4(i.address)) out.push(i.address);
  }
  return out.slice(0, 4);
}

class SyncServer {
  /**
   * @param {(event: { type: 'open' | 'data' | 'close', id: number, data?: Uint8Array }) => void} emit
   * @param {{ port?: number, host?: string, acceptAddress?: (addr: string) => boolean }} [opts] réglages de test
   */
  constructor(emit, opts = {}) {
    this.emit = emit;
    this.port = opts.port ?? SYNC_PORT;
    this.host = opts.host ?? '0.0.0.0';
    this.acceptAddress = opts.acceptAddress ?? isPrivateIPv4;
    this.server = null;
    this.current = null;
    this.nextId = 1;
  }

  start() {
    if (this.server) return Promise.resolve({ port: this.server.address().port, hosts: localHosts() });
    return new Promise((resolve, reject) => {
      const server = net.createServer((socket) => this.accept(socket));
      server.once('error', reject);
      server.listen(this.port, this.host, () => {
        server.off('error', reject);
        server.on('error', () => undefined);
        this.server = server;
        resolve({ port: server.address().port, hosts: localHosts() });
      });
    });
  }

  stop() {
    this.current?.socket.destroy();
    this.current = null;
    const s = this.server;
    this.server = null;
    return new Promise((resolve) => (s ? s.close(() => resolve()) : resolve()));
  }

  accept(socket) {
    if (!this.acceptAddress(socket.remoteAddress) || this.current) { socket.destroy(); return; }
    const id = this.nextId++;
    let received = 0;
    this.current = { id, socket };
    socket.setNoDelay(true);
    socket.setTimeout(IDLE_MS, () => socket.destroy());
    socket.on('data', (chunk) => {
      received += chunk.length;
      if (received > MAX_BYTES_PER_CONNECTION) { socket.destroy(); return; }
      this.emit({ type: 'data', id, data: new Uint8Array(chunk) });
    });
    socket.on('error', () => undefined);
    socket.on('close', () => {
      if (this.current?.id === id) this.current = null;
      this.emit({ type: 'close', id });
    });
    this.emit({ type: 'open', id });
  }

  send(id, bytes) {
    if (this.current?.id === id) this.current.socket.write(Buffer.from(bytes));
  }

  close(id) {
    if (this.current?.id === id) this.current.socket.end();
  }
}

module.exports = { SyncServer, SYNC_PORT, isPrivateIPv4, localHosts, MAX_BYTES_PER_CONNECTION };
