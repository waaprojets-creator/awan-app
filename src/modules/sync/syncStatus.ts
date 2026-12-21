/**
 * État de la synchro affiché dans les Réglages (J9 phase 2), commun au
 * téléphone et au PC. Abonnement simple : l'écran se met à jour à chaque échange.
 */
export interface SyncStatus {
  paired: boolean;
  /** PC : appairage en attente du premier échange (QR affiché). */
  qr: string | null;
  busy: boolean;
  last: { at: number; ok: true; received: number; sent: number } | { at: number; ok: false; error: string } | null;
}

let status: SyncStatus = { paired: false, qr: null, busy: false, last: null };
const listeners = new Set<(s: SyncStatus) => void>();

export function getSyncStatus(): SyncStatus { return status; }

export function setSyncStatus(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };
  for (const l of listeners) l(status);
}

export function subscribeSyncStatus(l: (s: SyncStatus) => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
