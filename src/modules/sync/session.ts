import type { RandomBytes } from './crypto';
import { Channel, deriveSessionKeys, fromB64url, toB64url } from './crypto';
import { compareHlc } from './hlc';
import { SCHEMA_VERSIONS } from './scope';
import type { SyncDigest, SyncMeta, TrackedStorage } from '@/data/storage/TrackedStorage';

/**
 * Dialogue de synchro (J9 phase 2). Le téléphone (client) appelle le PC (serveur).
 *   1. C→S en clair : hello (identifiant d'appairage, nonce client)
 *   2. S→C en clair : welcome (nonce serveur) — clés de session dérivées
 *   3. C→S chiffré  : digest (dates de toutes les clés du téléphone, schémas)
 *   4. S→C chiffré  : plan (valeurs plus récentes sur le PC, clés voulues)
 *   5. C→S chiffré  : values (valeurs voulues)
 *   6. S→C chiffré  : done (bilan)
 * Premier échange après l'appairage (mode « adopt ») : le PC remplace ses
 * données par celles du téléphone, qui fait foi (après sauvegarde, parade D2).
 */

/** Liaison brute : messages complets (le découpage TCP est fait en dessous). */
export interface Link {
  send(frame: Uint8Array): void;
  /** Prochain message reçu ; rejette à l'expiration ou à la fermeture. */
  next(timeoutMs: number): Promise<Uint8Array>;
  close(): void;
}

export interface SyncReport { received: number; sent: number }

type Entry = [key: string, h: string, d: 0 | 1];
type Item = [key: string, h: string, d: 0 | 1, value: unknown];

const STEP_TIMEOUT_MS = 30_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const plain = (m: unknown) => enc.encode(JSON.stringify(m));
const unplain = (f: Uint8Array) => JSON.parse(dec.decode(f)) as Record<string, unknown>;

function schemasMatch(remote: unknown): boolean {
  return JSON.stringify(remote) === JSON.stringify(SCHEMA_VERSIONS);
}

const toEntries = (dg: SyncDigest): Entry[] => [...dg].map(([k, m]) => [k, m.h, m.d ? 1 : 0]);
const metaOf = (h: string, d: 0 | 1): SyncMeta => ({ h, d: d === 1 });

async function itemsFor(storage: TrackedStorage, dg: SyncDigest, keys: Iterable<string>): Promise<Item[]> {
  const out: Item[] = [];
  for (const k of keys) {
    const m = dg.get(k);
    if (!m) continue;
    out.push([k, m.h, m.d ? 1 : 0, m.d ? null : await storage.readValue(k)]);
  }
  return out;
}

async function applyItems(storage: TrackedStorage, items: unknown): Promise<number> {
  if (!Array.isArray(items)) throw new Error('liste de valeurs invalide');
  let n = 0;
  for (const it of items as Item[]) {
    if (!Array.isArray(it) || typeof it[0] !== 'string' || typeof it[1] !== 'string' || (it[2] !== 0 && it[2] !== 1)) {
      throw new Error('valeur reçue invalide');
    }
    if (await storage.applyRemote(it[0], metaOf(it[1], it[2]), it[3])) n++;
  }
  await storage.flushClock();
  return n;
}

function expectType(msg: unknown, type: string): Record<string, unknown> {
  const m = msg as Record<string, unknown>;
  if (m?.t === 'error') throw new Error(`refus de l’autre appareil : ${String(m.m)}`);
  if (m?.t !== type) throw new Error(`message inattendu (${String(m?.t)} au lieu de ${type})`);
  return m;
}

/** Côté téléphone. */
export async function runClient(link: Link, storage: TrackedStorage, pair: { pairId: string; key: Uint8Array }, random: RandomBytes): Promise<SyncReport> {
  try {
    const nc = random(16);
    link.send(plain({ t: 'hello', v: 1, pair: pair.pairId, nc: toB64url(nc) }));
    const welcome = expectType(unplain(await link.next(STEP_TIMEOUT_MS)), 'welcome');
    const keys = deriveSessionKeys(pair.key, nc, fromB64url(String(welcome.ns)));
    const out = new Channel(keys.c2s, random);
    const inc = new Channel(keys.s2c, random);

    const digest = await storage.digest();
    link.send(out.seal({ t: 'digest', schemas: SCHEMA_VERSIONS, device: storage.device, entries: toEntries(digest) }));
    const plan = expectType(inc.open(await link.next(STEP_TIMEOUT_MS)), 'plan');
    const received = await applyItems(storage, plan.items);
    const want = Array.isArray(plan.want) ? (plan.want as unknown[]).filter((k): k is string => typeof k === 'string') : [];
    const values = await itemsFor(storage, digest, want);
    link.send(out.seal({ t: 'values', items: values }));
    expectType(inc.open(await link.next(STEP_TIMEOUT_MS)), 'done');
    return { received, sent: values.length };
  } finally {
    link.close();
  }
}

export interface ServerPairing { pairId: string; key: Uint8Array; adopted: boolean }

/** Côté PC. `onAdopted` est appelé après le premier échange réussi. */
export async function runServer(
  link: Link, storage: TrackedStorage, pairing: ServerPairing, random: RandomBytes,
  hooks: { beforeAdopt: () => Promise<void>; onAdopted: () => Promise<void> },
): Promise<SyncReport> {
  try {
    const hello = unplain(await link.next(STEP_TIMEOUT_MS));
    if (hello.t !== 'hello' || hello.v !== 1 || hello.pair !== pairing.pairId || typeof hello.nc !== 'string') {
      link.send(plain({ t: 'error', m: 'appairage inconnu' }));
      throw new Error('appairage inconnu');
    }
    const ns = random(16);
    link.send(plain({ t: 'welcome', ns: toB64url(ns) }));
    const keys = deriveSessionKeys(pairing.key, fromB64url(hello.nc), ns);
    const inc = new Channel(keys.c2s, random);
    const out = new Channel(keys.s2c, random);

    const dg = expectType(inc.open(await link.next(STEP_TIMEOUT_MS)), 'digest');
    if (!schemasMatch(dg.schemas)) {
      link.send(out.seal({ t: 'error', m: 'versions de données différentes : mettre à jour AWAN sur les deux appareils' }));
      throw new Error('versions de données différentes');
    }
    if (!Array.isArray(dg.entries)) throw new Error('état reçu invalide');
    const remote = new Map<string, SyncMeta>();
    for (const e of dg.entries as Entry[]) {
      if (Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string') remote.set(e[0], metaOf(e[1], e[2] === 1 ? 1 : 0));
    }

    let local: SyncDigest;
    const want: string[] = [];
    const send: string[] = [];
    if (!pairing.adopted) {
      // Premier échange : le téléphone fait foi ; le PC est sauvegardé puis vidé.
      await hooks.beforeAdopt();
      await storage.resetForAdopt();
      local = await storage.digest();
      want.push(...remote.keys());
    } else {
      local = await storage.digest();
      for (const k of new Set([...local.keys(), ...remote.keys()])) {
        const c = compareHlc(local.get(k)?.h, remote.get(k)?.h);
        if (c > 0) send.push(k); else if (c < 0) want.push(k);
      }
    }
    const items = await itemsFor(storage, local, send);
    link.send(out.seal({ t: 'plan', items, want }));
    const vals = expectType(inc.open(await link.next(STEP_TIMEOUT_MS)), 'values');
    const received = await applyItems(storage, vals.items);
    link.send(out.seal({ t: 'done', received }));
    if (!pairing.adopted) await hooks.onAdopted();
    return { received, sent: items.length };
  } finally {
    link.close();
  }
}
