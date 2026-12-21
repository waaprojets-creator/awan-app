import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { TrackedStorage } from '@/data/storage/TrackedStorage';
import { createStreamLink } from '@/modules/sync/link';
import { runClient, runServer, type ServerPairing } from '@/modules/sync/session';

const require = createRequire(import.meta.url);
const { SyncServer, isPrivateIPv4 } = require('../../desktop/syncServer.cjs');
const { validateSyncCall, SYNC_OPS } = require('../../desktop/ipc.cjs');

const rnd = (n: number) => new Uint8Array(randomBytes(n));
const any = (r: unknown) => r;
let n = 0;
const store = () => TrackedStorage.open(new MemoryStorage(), () => `t${++n}`);

describe('Synchro — serveur réseau du PC (desktop/syncServer.cjs)', () => {
  it('n’accepte que les adresses privées du réseau local', () => {
    for (const a of ['192.168.1.20', '10.0.0.2', '172.16.5.1', '::ffff:192.168.0.9']) expect(isPrivateIPv4(a), a).toBe(true);
    for (const a of ['8.8.8.8', '172.32.0.1', '127.0.0.1', '::1', '', undefined]) expect(isPrivateIPv4(a), String(a)).toBe(false);
  });

  it('contrôle les appels de synchro venus de la fenêtre', () => {
    expect(validateSyncCall(['send', 1, new Uint8Array(3)]).op).toBe('send');
    for (const bad of [['send', 0, new Uint8Array(1)], ['send', 1, 'texte'], ['secretSave', 'trop-court'], ['exec', 'x'], ['backup', 42]]) {
      expect(() => validateSyncCall(bad), JSON.stringify(bad)).toThrow();
    }
    const preload = readFileSync('desktop/preload.cjs', 'utf-8');
    for (const op of SYNC_OPS) expect(preload).toContain(`sync('${op}'`);
  });

  it('dialogue complet sur une vraie connexion TCP, coupée en morceaux', async () => {
    const phone = await store();
    const pc = await store();
    await phone.set('sleep.1', { h: 7 });
    await phone.set('finance.secret', 1);
    const pairing: ServerPairing = { pairId: 'pair-tcp-01', key: rnd(32), adopted: false };

    let serverDone!: Promise<unknown>;
    let feedServer: ((c: Uint8Array) => void) | null = null;
    let endServer: (() => void) | null = null;
    const server = new SyncServer((ev: { type: string; id: number; data?: Uint8Array }) => {
      if (ev.type === 'open') {
        const { link, feed, ended } = createStreamLink({ write: (b) => server.send(ev.id, b), end: () => server.close(ev.id) });
        feedServer = feed; endServer = ended;
        serverDone = runServer(link, pc, pairing, rnd, {
          beforeAdopt: async () => undefined, onAdopted: async () => { pairing.adopted = true; },
        });
      } else if (ev.type === 'data' && ev.data) feedServer?.(ev.data);
      else if (ev.type === 'close') endServer?.();
    }, { port: 0, host: '127.0.0.1', acceptAddress: () => true });
    const { port } = await server.start();

    try {
      const report = await new Promise((resolve, reject) => {
        const sock = net.connect({ host: '127.0.0.1', port }, () => {
          runClient(link, phone, { pairId: pairing.pairId, key: pairing.key }, rnd).then(resolve, reject);
        });
        // Écritures coupées en morceaux de 7 octets : le découpage doit tout reconstituer.
        const { link, feed, ended } = createStreamLink({
          write: (b) => { for (let i = 0; i < b.length; i += 7) sock.write(b.subarray(i, i + 7)); },
          end: () => sock.end(),
        });
        sock.on('data', (d) => feed(new Uint8Array(d)));
        sock.on('close', () => ended());
        sock.on('error', reject);
      });
      await serverDone;
      expect(report).toEqual({ received: 0, sent: 1 });
      expect(pairing.adopted).toBe(true);
      expect(await pc.get('sleep.1', any)).toEqual({ h: 7 });
      expect(await pc.get('finance.secret', any)).toBeNull();
    } finally {
      await server.stop();
    }
  });

  it('une seule connexion à la fois', async () => {
    const events: string[] = [];
    const server = new SyncServer((ev: { type: string }) => events.push(ev.type), { port: 0, host: '127.0.0.1', acceptAddress: () => true });
    const { port } = await server.start();
    const a = net.connect({ host: '127.0.0.1', port });
    await new Promise((r) => a.once('connect', r));
    await new Promise((r) => setTimeout(r, 50));
    const b = net.connect({ host: '127.0.0.1', port });
    const closedB = await new Promise<boolean>((r) => { b.once('close', () => r(true)); b.once('error', () => r(true)); });
    expect(closedB).toBe(true);
    expect(events.filter((e) => e === 'open')).toHaveLength(1);
    a.destroy();
    await server.stop();
  });
});
