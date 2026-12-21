import { getUserStorage } from '@/data/storage/storageService';
import { TrackedStorage } from '@/data/storage/TrackedStorage';
import { useAppStore } from '@/data/store/appStore';
import { desktopSyncBridge, type DesktopSyncBridge } from '@/platform/platform';
import { fromB64url, toB64url } from './crypto';
import { createStreamLink } from './link';
import { encodePairing } from './pairing';
import { randomBytes } from './random';
import { runServer } from './session';
import { setSyncStatus } from './syncStatus';

/**
 * Synchro côté PC (J9 phase 2) : appairage par QR code, puis serveur qui
 * attend le téléphone. Clé d'appairage dans le coffre Windows ; seul l'état
 * public (identifiant, premier échange fait) est dans la base.
 */
const PAIR_KEY = '~sync.pair';
interface PairRecord { pairId: string; adopted: boolean }
const parsePair = (raw: unknown): PairRecord => {
  const r = raw as PairRecord;
  if (typeof r?.pairId !== 'string' || typeof r.adopted !== 'boolean') throw new Error('appairage illisible');
  return { pairId: r.pairId, adopted: r.adopted };
};

let unsubscribe: (() => void) | null = null;
let active: { id: number; feed: (c: Uint8Array) => void; ended: () => void } | null = null;

async function tracked(): Promise<TrackedStorage> {
  const s = await getUserStorage();
  if (!(s instanceof TrackedStorage)) throw new Error('stockage sans suivi de synchro');
  return s;
}

function bridge(): DesktopSyncBridge {
  const b = desktopSyncBridge();
  if (!b) throw new Error('synchro disponible seulement dans le logiciel Windows');
  return b;
}

async function handleConnection(b: DesktopSyncBridge, id: number): Promise<void> {
  const storage = await tracked();
  const pair = await storage.get(PAIR_KEY, parsePair);
  const key = await b.secretLoad();
  const { link, feed, ended } = createStreamLink({
    write: (bytes) => { void b.send(id, bytes); },
    end: () => { void b.close(id); },
  });
  active = { id, feed, ended };
  if (!pair || !key) { link.close(); return; }
  setSyncStatus({ busy: true });
  try {
    const report = await runServer(link, storage, { pairId: pair.pairId, key: fromB64url(key), adopted: pair.adopted }, randomBytes, {
      beforeAdopt: async () => { await b.backup(await storage.exportAll()); },
      onAdopted: async () => { await storage.set(PAIR_KEY, { pairId: pair.pairId, adopted: true }); },
    });
    setSyncStatus({ busy: false, qr: null, last: { at: Date.now(), ok: true, ...report } });
    if (report.received > 0 || !pair.adopted) useAppStore.getState().bumpDataVersion();
  } catch (e) {
    setSyncStatus({ busy: false, last: { at: Date.now(), ok: false, error: e instanceof Error ? e.message : String(e) } });
  } finally {
    if (active?.id === id) active = null;
  }
}

function listen(b: DesktopSyncBridge): void {
  if (unsubscribe) return;
  unsubscribe = b.onEvent((ev) => {
    if (ev.type === 'open') { if (active) { void b.close(ev.id); return; } void handleConnection(b, ev.id); return; }
    if (!active || active.id !== ev.id) return;
    if (ev.type === 'data' && ev.data) active.feed(ev.data);
    if (ev.type === 'close') active.ended();
  });
}

export const DesktopSync = {
  /** Au démarrage : relance le serveur si un téléphone est appairé. */
  async init(): Promise<void> {
    const b = desktopSyncBridge();
    if (!b) return;
    const pair = await (await tracked()).get(PAIR_KEY, parsePair).catch(() => null);
    const paired = !!pair && !!(await b.secretLoad());
    setSyncStatus({ paired });
    if (!paired) return;
    listen(b);
    await b.start();
  },

  /** Nouvel appairage : clé neuve, serveur démarré, QR code à afficher. */
  async startPairing(): Promise<string> {
    const b = bridge();
    const key = randomBytes(32);
    const pairId = toB64url(randomBytes(12));
    await b.secretSave(toB64url(key));
    await (await tracked()).set(PAIR_KEY, { pairId, adopted: false });
    listen(b);
    const { port, hosts } = await b.start();
    if (hosts.length === 0) throw new Error('aucun réseau local détecté sur ce PC');
    const qr = encodePairing({ hosts, port, pairId, key });
    setSyncStatus({ paired: true, qr });
    return qr;
  },

  /** Oublie le téléphone : clé effacée, serveur arrêté (parade D4). */
  async forget(): Promise<void> {
    const b = bridge();
    await b.stop();
    await b.secretClear();
    await (await tracked()).delete(PAIR_KEY);
    setSyncStatus({ paired: false, qr: null, last: null });
  },
};
