import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { MemoryStorage } from '@/data/storage/MemoryStorage';
import { TrackedStorage } from '@/data/storage/TrackedStorage';
import { BASE_HLC, HlcClock, compareHlc } from '@/modules/sync/hlc';
import { isSyncedKey, META_PREFIX, SCHEMA_VERSIONS } from '@/modules/sync/scope';
import { Channel, deriveSessionKeys } from '@/modules/sync/crypto';
import { encodeFrame, FrameDecoder, MAX_FRAME } from '@/modules/sync/framing';
import { encodePairing, parsePairing } from '@/modules/sync/pairing';
import { runClient, runServer, type Link, type ServerPairing } from '@/modules/sync/session';

const rnd = (n: number) => new Uint8Array(randomBytes(n));
const any = (r: unknown) => r;

/** Horloge manuelle : chaque appareil a son heure. */
function manualClock(start: number) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

let devSeq = 0;
async function device(clockStart = 1_700_000_000_000) {
  const c = manualClock(clockStart);
  const s = await TrackedStorage.open(new MemoryStorage(), () => `dev${++devSeq}`, c.now);
  return { s, c };
}

/** Deux liaisons reliées en mémoire ; fermer un côté coupe l'autre (comme TCP). */
function linkPair(): [Link, Link] {
  type End = { inbox: Uint8Array[]; waiters: { res: (f: Uint8Array) => void; rej: (e: Error) => void }[]; closed: boolean };
  const a: End = { inbox: [], waiters: [], closed: false };
  const b: End = { inbox: [], waiters: [], closed: false };
  const shut = (e: End) => { e.closed = true; for (const w of e.waiters.splice(0)) w.rej(new Error('connexion fermée')); };
  const side = (me: End, other: End): Link => ({
    send: (f) => { if (other.closed) return; const w = other.waiters.shift(); if (w) w.res(f); else other.inbox.push(f); },
    next: (ms) => new Promise((res, rej) => {
      const f = me.inbox.shift();
      if (f) { res(f); return; }
      if (me.closed) { rej(new Error('connexion fermée')); return; }
      const t = setTimeout(() => rej(new Error('délai dépassé')), ms);
      me.waiters.push({ res: (x) => { clearTimeout(t); res(x); }, rej: (e) => { clearTimeout(t); rej(e); } });
    }),
    close: () => { shut(me); shut(other); },
  });
  return [side(a, b), side(b, a)];
}

async function sync(phone: TrackedStorage, pc: TrackedStorage, pairing: ServerPairing, clientKey = pairing.key, clientPair = pairing.pairId) {
  const [cl, sv] = linkPair();
  const hooks = { beforeAdopt: async () => undefined, onAdopted: async () => { pairing.adopted = true; } };
  const [c, s] = await Promise.allSettled([
    runClient(cl, phone, { pairId: clientPair, key: clientKey }, rnd),
    runServer(sv, pc, pairing, rnd, hooks),
  ]);
  return { c, s };
}

const newPairing = (): ServerPairing => ({ pairId: 'pair-0001', key: rnd(32), adopted: false });

describe('Synchro — horloge HLC', () => {
  it('croît strictement même si l’heure système recule', () => {
    let t = 1000;
    const k = new HlcClock('a', () => t);
    const h1 = k.tick(); t = 500; const h2 = k.tick(); const h3 = k.tick();
    expect(compareHlc(h1, h2)).toBe(-1);
    expect(compareHlc(h2, h3)).toBe(-1);
  });

  it('rattrape une date reçue', () => {
    const k = new HlcClock('a', () => 1000);
    k.observe(new HlcClock('b', () => 9000).tick());
    expect(compareHlc(k.tick(), '0000000009000-0000-b')).toBe(1);
  });

  it('refuse un identifiant d’appareil invalide', () => {
    expect(() => new HlcClock('a|b')).toThrow();
  });
});

describe('Synchro — périmètre', () => {
  it('finances, état de synchro et marqueurs d’installation restent locaux', () => {
    for (const k of ['finance.profile', '~sync.clock', 'awan.migration.multidb', 'awan.seed.loaded']) expect(isSyncedKey(k), k).toBe(false);
    for (const k of ['sleep.2026-12-21', 'awan.kv.awan.theme', 'planning.task.1']) expect(isSyncedKey(k), k).toBe(true);
  });

  it('versions de schéma à jour (toute migration doit être reportée dans scope.ts)', () => {
    const found: Record<string, number> = {};
    const walk = (d: string) => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts')) {
          const v = [...readFileSync(p, 'utf-8').matchAll(/v: z\.literal\((\d+)\)/g)].map((m) => Number(m[1]));
          if (v.length) found[relative('src/data/schemas', p).replace(/\\/g, '/')] = Math.max(...v);
        }
      }
    };
    walk('src/data/schemas');
    expect(SCHEMA_VERSIONS).toEqual(found);
  });
});

describe('Synchro — suivi des écritures (TrackedStorage)', () => {
  it('date chaque écriture suivie, pas les clés locales', async () => {
    const { s } = await device();
    await s.set('sleep.1', { h: 7 });
    await s.set('finance.x', { a: 1 });
    const dg = await s.digest();
    expect(dg.get('sleep.1')?.d).toBe(false);
    expect(compareHlc(dg.get('sleep.1')?.h, BASE_HLC)).toBe(1);
    expect(dg.has('finance.x')).toBe(false);
  });

  it('une suppression laisse une pierre tombale', async () => {
    const { s } = await device();
    await s.set('a', 1); await s.delete('a');
    expect((await s.digest()).get('a')?.d).toBe(true);
  });

  it('les données antérieures au suivi valent BASE_HLC', async () => {
    const inner = new MemoryStorage();
    await inner.set('old', 1);
    const s = await TrackedStorage.open(inner, () => 'devx');
    expect((await s.digest()).get('old')).toEqual({ h: BASE_HLC, d: false });
  });

  it('transaction et import datent aussi', async () => {
    const { s } = await device();
    await s.transaction(async (tx) => { await tx.set('t', 1); });
    await s.importAll({ i: 2, 'finance.y': 3 });
    const dg = await s.digest();
    expect(dg.get('t')?.d).toBe(false);
    expect(dg.get('i')?.d).toBe(false);
    expect(await s.list(META_PREFIX + 'finance')).toEqual([]);
  });

  it('effacer tout garde l’identité et des pierres tombales', async () => {
    const { s } = await device();
    const id = s.device;
    await s.set('a', 1);
    await s.clear();
    expect(await s.get('a', any)).toBeNull();
    expect((await s.digest()).get('a')?.d).toBe(true);
    const again = await TrackedStorage.open(s.inner, () => 'autre');
    expect(again.device).toBe(id);
  });

  it('applyRemote : la plus récente l’emporte', async () => {
    const { s } = await device(5000);
    await s.set('k', 'local');
    const older = { h: '0000000001000-0000-z', d: false };
    const newer = { h: '0000000009999-0000-z', d: false };
    expect(await s.applyRemote('k', older, 'vieux')).toBe(false);
    expect(await s.get('k', any)).toBe('local');
    expect(await s.applyRemote('k', newer, 'neuf')).toBe(true);
    expect(await s.get('k', any)).toBe('neuf');
    expect(await s.applyRemote('finance.k', newer, 1)).toBe(false);
  });
});

describe('Synchro — chiffrement', () => {
  const key = rnd(32);
  const pairOf = () => {
    const nc = rnd(16); const ns = rnd(16);
    const k1 = deriveSessionKeys(key, nc, ns); const k2 = deriveSessionKeys(key, nc, ns);
    return { send: new Channel(k1.c2s, rnd), recv: new Channel(k2.c2s, rnd), back: new Channel(k2.s2c, rnd) };
  };

  it('aller-retour', () => {
    const { send, recv } = pairOf();
    expect(recv.open(send.seal({ a: 1 }))).toEqual({ a: 1 });
  });

  it('refuse un message altéré', () => {
    const { send, recv } = pairOf();
    const f = send.seal({ a: 1 }); f[f.length - 1]! ^= 1;
    expect(() => recv.open(f)).toThrow();
  });

  it('refuse un message rejoué ou réordonné', () => {
    const { send, recv } = pairOf();
    const f1 = send.seal(1); const f2 = send.seal(2);
    expect(() => recv.open(f2)).toThrow();
    const { send: s2, recv: r2 } = pairOf();
    const g = s2.seal(1); r2.open(g);
    expect(() => r2.open(g)).toThrow();
    void f1;
  });

  it('refuse un message renvoyé à son auteur (clés par sens)', () => {
    const { send, back } = pairOf();
    expect(() => back.open(send.seal(1))).toThrow();
  });

  it('refuse une autre clé d’appairage', () => {
    const nc = rnd(16); const ns = rnd(16);
    const a = new Channel(deriveSessionKeys(key, nc, ns).c2s, rnd);
    const b = new Channel(deriveSessionKeys(rnd(32), nc, ns).c2s, rnd);
    expect(() => b.open(a.seal(1))).toThrow();
  });
});

describe('Synchro — découpage et QR code', () => {
  it('reconstitue des messages coupés et collés', () => {
    const a = encodeFrame(new Uint8Array([1, 2, 3])); const b = encodeFrame(new Uint8Array([4]));
    const all = new Uint8Array([...a, ...b]);
    const d = new FrameDecoder();
    expect(d.push(all.slice(0, 2))).toEqual([]);
    const out = d.push(all.slice(2));
    expect(out.map((f) => [...f])).toEqual([[1, 2, 3], [4]]);
  });

  it('coupe sur une longueur annoncée absurde', () => {
    const f = new Uint8Array(4); new DataView(f.buffer).setUint32(0, MAX_FRAME + 1);
    expect(() => new FrameDecoder().push(f)).toThrow();
  });

  it('QR : aller-retour et refus des QR étrangers ou incomplets', () => {
    const p = { hosts: ['192.168.1.20', '10.0.0.5'], port: 47321, pairId: 'pair-0001', key: rnd(32) };
    const back = parsePairing(encodePairing(p));
    expect(back.hosts).toEqual(p.hosts);
    expect([...back.key]).toEqual([...p.key]);
    expect(() => parsePairing('https://exemple.com')).toThrow();
    expect(() => parsePairing(encodePairing({ ...p, key: rnd(16) }))).toThrow();
    expect(() => parsePairing(encodePairing({ ...p, hosts: ['evil.com'] }))).toThrow();
  });
});

describe('Synchro — dialogue complet téléphone ↔ PC', () => {
  it('premier appairage : le PC adopte l’état du téléphone (démo du PC effacée)', async () => {
    const { s: phone } = await device();
    const { s: pc } = await device();
    await phone.set('sleep.1', { h: 7 });
    await phone.set('finance.p', { secret: 1 });
    await pc.set('demo.only', 1);
    const pairing = newPairing();
    const { c, s } = await sync(phone, pc, pairing);
    expect(c.status).toBe('fulfilled'); expect(s.status).toBe('fulfilled');
    expect(pairing.adopted).toBe(true);
    expect(await pc.get('sleep.1', any)).toEqual({ h: 7 });
    expect(await pc.get('demo.only', any)).toBeNull();
    expect(await pc.get('finance.p', any)).toBeNull();
    expect(await phone.get('demo.only', any)).toBeNull();
  });

  it('ensuite : modifications des deux côtés, conflit à la plus récente, suppression propagée', async () => {
    const ph = await device(1_000_000); const p = await device(1_000_000);
    const pairing = newPairing();
    await ph.s.set('shared', 'v0'); await ph.s.set('gone', 'x');
    await sync(ph.s, p.s, pairing);

    ph.c.advance(10); await ph.s.set('shared', 'phone');     // plus ancien
    p.c.advance(20); await p.s.set('shared', 'pc');          // plus récent : gagne
    p.c.advance(1); await p.s.set('pc.new', 1);
    ph.c.advance(30); await ph.s.delete('gone');
    ph.c.advance(1); await ph.s.set('phone.new', 2);

    const { c, s } = await sync(ph.s, p.s, pairing);
    expect(c.status).toBe('fulfilled'); expect(s.status).toBe('fulfilled');
    for (const st of [ph.s, p.s]) {
      expect(await st.get('shared', any)).toBe('pc');
      expect(await st.get('gone', any)).toBeNull();
      expect(await st.get('pc.new', any)).toBe(1);
      expect(await st.get('phone.new', any)).toBe(2);
    }
    // Troisième passage : rien à échanger.
    const again = await sync(ph.s, p.s, pairing);
    expect(again.c.status === 'fulfilled' && again.c.value).toEqual({ received: 0, sent: 0 });
  });

  it('refuse un identifiant d’appairage inconnu', async () => {
    const { s: phone } = await device(); const { s: pc } = await device();
    const pairing = newPairing();
    const { c, s } = await sync(phone, pc, pairing, pairing.key, 'pair-autre');
    expect(c.status).toBe('rejected'); expect(s.status).toBe('rejected');
    expect(pairing.adopted).toBe(false);
  });

  it('refuse une mauvaise clé sans rien écrire', async () => {
    const { s: phone } = await device(); const { s: pc } = await device();
    await pc.set('keep', 1);
    const pairing = newPairing();
    const { c, s } = await sync(phone, pc, pairing, rnd(32));
    expect(s.status).toBe('rejected');
    expect(c.status).toBe('rejected');
    expect(await pc.get('keep', any)).toBe(1);
  });
});
