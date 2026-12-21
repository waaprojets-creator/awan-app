/**
 * Découpage du flux TCP en messages (J9 phase 2) : 4 octets de longueur
 * (gros-boutiste) puis le message. Taille plafonnée : une longueur absurde
 * coupe la connexion au lieu de remplir la mémoire.
 */
export const MAX_FRAME = 32 * 1024 * 1024;

export function encodeFrame(payload: Uint8Array): Uint8Array {
  if (payload.length > MAX_FRAME) throw new Error('message trop long');
  const out = new Uint8Array(4 + payload.length);
  new DataView(out.buffer).setUint32(0, payload.length, false);
  out.set(payload, 4);
  return out;
}

export class FrameDecoder {
  private buf = new Uint8Array(0);

  /** Ajoute des octets reçus ; retourne les messages complets. */
  push(chunk: Uint8Array): Uint8Array[] {
    const merged = new Uint8Array(this.buf.length + chunk.length);
    merged.set(this.buf, 0); merged.set(chunk, this.buf.length);
    this.buf = merged;
    const frames: Uint8Array[] = [];
    while (this.buf.length >= 4) {
      const len = new DataView(this.buf.buffer, this.buf.byteOffset, 4).getUint32(0, false);
      if (len > MAX_FRAME) throw new Error('message annoncé trop long');
      if (this.buf.length < 4 + len) break;
      frames.push(this.buf.slice(4, 4 + len));
      this.buf = this.buf.slice(4 + len);
    }
    return frames;
  }
}
