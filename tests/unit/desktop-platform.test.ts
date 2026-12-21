import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DESKTOP_MODULE_POLICY } from '@/platform/platform';

/** Fichiers .ts/.tsx de src, lignes de commentaire exclues. */
function sources(): { path: string; code: string }[] {
  const out: { path: string; code: string }[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(p)) {
        const code = readFileSync(p, 'utf-8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
        out.push({ path: p.replace(/\\/g, '/'), code });
      }
    }
  };
  walk('src');
  return out;
}

const EXPO_IMPORT = /(?:from\s+|import\(\s*|require\(\s*)'(expo-[a-z-]+)'/g;

function importsOf(code: string): string[] {
  return [...code.matchAll(EXPO_IMPORT)].map((m) => m[1]!);
}

const NATIVE_GUARD = /\bIS_NATIVE\b|Platform\.OS\s*[!=]==/;

describe('AWAN ordinateur — modules propres au téléphone (J9 phase 0)', () => {
  const files = sources();

  it('chaque module Expo importé dans src a une règle ordinateur', () => {
    const unknown = files.flatMap((f) => importsOf(f.code)
      .filter((m) => !(m in DESKTOP_MODULE_POLICY))
      .map((m) => `${f.path}: ${m}`));
    expect(unknown).toEqual([]);
  });

  it('la liste ne contient pas de module devenu inutilisé', () => {
    const used = new Set(files.flatMap((f) => importsOf(f.code)));
    expect(Object.keys(DESKTOP_MODULE_POLICY).filter((m) => !used.has(m))).toEqual([]);
  });

  it('chaque fichier qui importe un module « native-only » teste la plateforme', () => {
    const nativeOnly = Object.entries(DESKTOP_MODULE_POLICY)
      .filter(([, p]) => p.mode === 'native-only').map(([m]) => m);
    // SqliteStorage n'est chargé que par storageService, sous garde (vérifié ci-dessous).
    const unguarded = files
      .filter((f) => !f.path.endsWith('data/storage/SqliteStorage.ts'))
      .filter((f) => importsOf(f.code).some((m) => nativeOnly.includes(m)))
      .filter((f) => !NATIVE_GUARD.test(f.code))
      .map((f) => f.path);
    expect(unguarded).toEqual([]);
  });

  it('SqliteStorage n’est chargé qu’à la demande, et sous garde de plateforme', () => {
    const importers = files.filter((f) => /SqliteStorage['"]/.test(f.code));
    expect(importers.map((f) => f.path)).toContain('src/data/storage/storageService.ts');
    for (const f of importers) {
      expect(f.code, f.path).not.toMatch(/^import [^;]*SqliteStorage['"]/m);
      expect(f.code, f.path).toMatch(NATIVE_GUARD);
    }
  });

  it('le bouton vocal n’est rendu que sur téléphone (voix jamais envoyée en ligne depuis le PC)', () => {
    const vb = files.find((f) => f.path === 'src/components/VoiceButton.tsx')!.code;
    expect(vb).toMatch(/return IS_NATIVE \? <NativeVoiceButton/);
  });
});
