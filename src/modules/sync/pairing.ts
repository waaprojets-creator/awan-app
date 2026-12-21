import { fromB64url, toB64url } from './crypto';

/**
 * Contenu du QR code d'appairage (J9 phase 2) : adresses du PC, port,
 * identifiant d'appairage et clé secrète. Affiché seulement pendant
 * l'appairage (parade D4).
 */
export interface PairingInfo {
  hosts: string[];
  port: number;
  pairId: string;
  key: Uint8Array;
}

const SCHEME = 'awan-sync://v1?';
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export function encodePairing(p: PairingInfo): string {
  const q = new URLSearchParams({ h: p.hosts.join(','), p: String(p.port), i: p.pairId, k: toB64url(p.key) });
  return SCHEME + q.toString();
}

/** Lit un QR code ; lève une erreur s'il ne vient pas d'AWAN ou est incomplet. */
export function parsePairing(text: string): PairingInfo {
  if (!text.startsWith(SCHEME)) throw new Error('QR code étranger à AWAN');
  const q = new URLSearchParams(text.slice(SCHEME.length));
  const hosts = (q.get('h') ?? '').split(',').filter((h) => IPV4.test(h));
  const port = Number(q.get('p'));
  const pairId = q.get('i') ?? '';
  const key = fromB64url(q.get('k') ?? '');
  if (hosts.length === 0 || !Number.isInteger(port) || port < 1024 || port > 65535
    || !/^[A-Za-z0-9_-]{8,64}$/.test(pairId) || key.length !== 32) {
    throw new Error('QR code AWAN incomplet');
  }
  return { hosts, port, pairId, key };
}
