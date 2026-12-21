import { gcm } from '@noble/ciphers/aes.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * Chiffrement de la synchro (J9 phase 2) : AES-256-GCM (@noble/ciphers).
 * Clé d'appairage K (32 octets, QR code) → à chaque session, deux clés neuves
 * par HKDF-SHA256 sur les nonces des deux appareils, une par sens : un message
 * rejoué d'une autre session, renvoyé à son auteur ou réordonné est refusé.
 * Clés de session neuves : la limite de messages par clé de GCM à nonce
 * aléatoire (parade D17) n'est jamais approchée.
 */
export type RandomBytes = (n: number) => Uint8Array;

const NONCE_LEN = 12;
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface SessionKeys { c2s: Uint8Array; s2c: Uint8Array }

export function deriveSessionKeys(pairKey: Uint8Array, clientNonce: Uint8Array, serverNonce: Uint8Array): SessionKeys {
  if (pairKey.length !== 32) throw new Error('clé d’appairage : 32 octets attendus');
  if (clientNonce.length !== 16 || serverNonce.length !== 16) throw new Error('nonces de session : 16 octets attendus');
  const salt = new Uint8Array(32);
  salt.set(clientNonce, 0); salt.set(serverNonce, 16);
  return {
    c2s: hkdf(sha256, pairKey, salt, enc.encode('awan-sync v1 c2s'), 32),
    s2c: hkdf(sha256, pairKey, salt, enc.encode('awan-sync v1 s2c'), 32),
  };
}

/** Un sens de communication : numéro de message dans les données associées. */
export class Channel {
  private seq = 0;
  constructor(private readonly key: Uint8Array, private readonly random: RandomBytes) {}

  seal(message: unknown): Uint8Array {
    const nonce = this.random(NONCE_LEN);
    if (nonce.length !== NONCE_LEN) throw new Error('aléa invalide');
    const ct = gcm(this.key, nonce, enc.encode(String(this.seq++))).encrypt(enc.encode(JSON.stringify(message)));
    const out = new Uint8Array(NONCE_LEN + ct.length);
    out.set(nonce, 0); out.set(ct, NONCE_LEN);
    return out;
  }

  /** Lève une erreur si le message est altéré, rejoué ou hors d'ordre. */
  open(frame: Uint8Array): unknown {
    if (frame.length < NONCE_LEN + 16) throw new Error('message trop court');
    const pt = gcm(this.key, frame.subarray(0, NONCE_LEN), enc.encode(String(this.seq++))).decrypt(frame.subarray(NONCE_LEN));
    return JSON.parse(dec.decode(pt));
  }
}

export function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
