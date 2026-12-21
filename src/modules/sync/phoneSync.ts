import { AppState, type AppStateStatus } from 'react-native';
import { getUserStorage } from '@/data/storage/storageService';
import { TrackedStorage } from '@/data/storage/TrackedStorage';
import { useAppStore } from '@/data/store/appStore';
import { IS_NATIVE } from '@/platform/platform';
import { fromB64url, toB64url } from './crypto';
import { createStreamLink } from './link';
import { parsePairing, type PairingInfo } from './pairing';
import { randomBytes } from './random';
import { runClient } from './session';
import { getSyncStatus, setSyncStatus } from './syncStatus';

/**
 * Synchro côté téléphone (J9 phase 2) : appelle le PC sur le Wi-Fi, à
 * l'ouverture d'AWAN puis toutes les minutes tant qu'il est ouvert (parade
 * D14 : pas de synchro application fermée). Appairage dans le coffre du
 * téléphone (expo-secure-store).
 */
const SECRET_KEY = 'awan_sync_pairing';
const CONNECT_TIMEOUT_MS = 3_000;
const INTERVAL_MS = 60_000;

interface StoredPairing { hosts: string[]; port: number; pairId: string; key: string }

async function secureStore() {
  return import('expo-secure-store');
}

async function loadPairing(): Promise<PairingInfo | null> {
  if (!IS_NATIVE) return null;
  const raw = await (await secureStore()).getItemAsync(SECRET_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as StoredPairing;
    return { hosts: p.hosts, port: p.port, pairId: p.pairId, key: fromB64url(p.key) };
  } catch { return null; }
}

async function tracked(): Promise<TrackedStorage> {
  const s = await getUserStorage();
  if (!(s instanceof TrackedStorage)) throw new Error('stockage sans suivi de synchro');
  return s;
}

/** Une tentative vers une adresse du PC ; rejette si injoignable. */
async function syncWith(host: string, pair: PairingInfo, storage: TrackedStorage) {
  const TcpSocket = (await import('react-native-tcp-socket')).default;
  return new Promise<{ received: number; sent: number }>((resolve, reject) => {
    let started = false;
    const socket = TcpSocket.createConnection({ host, port: pair.port }, () => {
      started = true;
      clearTimeout(timer);
      runClient(link, storage, { pairId: pair.pairId, key: pair.key }, randomBytes).then(resolve, reject);
    });
    const { link, feed, ended } = createStreamLink({
      write: (bytes) => { socket.write(bytes); },
      end: () => { socket.destroy(); },
    });
    const timer = setTimeout(() => { if (!started) { socket.destroy(); reject(new Error(`PC injoignable (${host})`)); } }, CONNECT_TIMEOUT_MS);
    socket.on('data', (d) => feed(typeof d === 'string' ? new TextEncoder().encode(d) : new Uint8Array(d)));
    socket.on('error', (e) => { ended(e.message); if (!started) { clearTimeout(timer); reject(e); } });
    socket.on('close', () => ended());
  });
}

let running: Promise<void> | null = null;

export const PhoneSync = {
  async init(): Promise<void> {
    setSyncStatus({ paired: (await loadPairing()) !== null });
  },

  /** Enregistre l'appairage lu dans le QR code, puis synchronise. */
  async pair(qrText: string): Promise<void> {
    const p = parsePairing(qrText);
    const stored: StoredPairing = { hosts: p.hosts, port: p.port, pairId: p.pairId, key: toB64url(p.key) };
    await (await secureStore()).setItemAsync(SECRET_KEY, JSON.stringify(stored));
    setSyncStatus({ paired: true, last: null });
    await PhoneSync.syncNow();
  },

  async forget(): Promise<void> {
    await (await secureStore()).deleteItemAsync(SECRET_KEY);
    setSyncStatus({ paired: false, last: null });
  },

  /** Synchronise maintenant ; une seule synchro à la fois. */
  syncNow(): Promise<void> {
    if (running) return running;
    running = (async () => {
      const pair = await loadPairing();
      if (!pair) return;
      setSyncStatus({ busy: true });
      const storage = await tracked();
      let lastError = 'PC injoignable';
      for (const host of pair.hosts) {
        try {
          const report = await syncWith(host, pair, storage);
          setSyncStatus({ busy: false, last: { at: Date.now(), ok: true, ...report } });
          if (report.received > 0) useAppStore.getState().bumpDataVersion();
          return;
        } catch (e) {
          lastError = e instanceof Error ? e.message : String(e);
        }
      }
      setSyncStatus({ busy: false, last: { at: Date.now(), ok: false, error: lastError } });
    })().finally(() => { running = null; });
    return running;
  },

  /** Synchro à l'ouverture d'AWAN et toutes les minutes au premier plan. Retourne l'arrêt. */
  startAuto(): () => void {
    if (!IS_NATIVE) return () => undefined;
    const tick = () => { if (getSyncStatus().paired) void PhoneSync.syncNow(); };
    let timer: ReturnType<typeof setInterval> | null = null;
    const onState = (st: AppStateStatus) => {
      if (st === 'active') {
        tick();
        if (!timer) timer = setInterval(tick, INTERVAL_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const sub = AppState.addEventListener('change', onState);
    void PhoneSync.init().then(() => onState(AppState.currentState));
    return () => { sub.remove(); if (timer) clearInterval(timer); };
  },
};
