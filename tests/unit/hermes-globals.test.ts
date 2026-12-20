import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { resolve, join, extname, relative } from 'path';

// Hermes (moteur JS Android) n'expose pas l'objet global `crypto` du Web.
// `crypto.randomUUID()` dans src/ faisait échouer le Coach sur téléphone alors
// que les tests (Node) passaient. Bug corrigé le 20.12.2026 ; ce test empêche son retour.

const SRC = resolve(__dirname, '../../src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__mocks__' ? [] : files(p);
    return ['.ts', '.tsx'].includes(extname(p)) ? [p] : [];
  });
}

describe('garde : API Web Crypto globale interdite dans src/', () => {
  it('passer par expo-crypto (uuid() de utils/id) plutôt que crypto.*', () => {
    const offenders = files(SRC)
      .filter((f) => /(^|[^\w.])crypto\.(randomUUID|getRandomValues|subtle)\b/.test(readFileSync(f, 'utf-8')))
      .map((f) => relative(SRC, f));
    expect(offenders).toEqual([]);
  });
});
