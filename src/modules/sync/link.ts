import { encodeFrame, FrameDecoder } from './framing';
import type { Link } from './session';

/**
 * Liaison de synchro au-dessus d'un flux d'octets (socket TCP du téléphone,
 * connexion relayée par le processus principal sur PC) : découpage en
 * messages, attente avec délai, fermeture propagée.
 */
export function createStreamLink(io: { write: (bytes: Uint8Array) => void; end: () => void }): {
  link: Link; feed: (chunk: Uint8Array) => void; ended: (reason?: string) => void;
} {
  const decoder = new FrameDecoder();
  const inbox: Uint8Array[] = [];
  const waiters: { res: (f: Uint8Array) => void; rej: (e: Error) => void }[] = [];
  let closed: string | null = null;

  const fail = (reason: string) => {
    if (closed) return;
    closed = reason;
    for (const w of waiters.splice(0)) w.rej(new Error(reason));
  };

  const link: Link = {
    send: (frame) => { if (!closed) io.write(encodeFrame(frame)); },
    next: (ms) => new Promise((res, rej) => {
      const f = inbox.shift();
      if (f) { res(f); return; }
      if (closed) { rej(new Error(closed)); return; }
      const t = setTimeout(() => { rej(new Error('délai dépassé')); }, ms);
      waiters.push({ res: (x) => { clearTimeout(t); res(x); }, rej: (e) => { clearTimeout(t); rej(e); } });
    }),
    close: () => { fail('connexion fermée'); io.end(); },
  };

  const feed = (chunk: Uint8Array) => {
    let frames: Uint8Array[];
    try { frames = decoder.push(chunk); } catch (e) { fail(String(e)); io.end(); return; }
    for (const f of frames) { const w = waiters.shift(); if (w) w.res(f); else inbox.push(f); }
  };

  return { link, feed, ended: (reason = 'connexion fermée') => fail(reason) };
}
