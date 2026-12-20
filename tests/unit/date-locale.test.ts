import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { resolve, join, extname, relative } from 'path';
import { ds, addDaysIso, utcDateString } from '@/utils/date';

// Dates « du jour » en heure locale. toISOString() donne la date UTC : en Europe/Zurich,
// entre 00:00 et 01:00 (02:00 l'été) il renvoie la veille. Bug corrigé le 20.12.2026
// dans 32 fichiers ; ce test empêche son retour.

describe('ds : date locale', () => {
  it('renvoie le jour local juste après minuit', () => {
    expect(ds(new Date(2026, 11, 20, 0, 30))).toBe('2026-12-20');
  });

  it('renvoie le jour local juste avant minuit', () => {
    expect(ds(new Date(2026, 11, 20, 23, 59))).toBe('2026-12-20');
  });

  it('diffère de toISOString à 00:30 quand le fuseau est en avance sur UTC', () => {
    const d = new Date(2026, 11, 20, 0, 30);
    // Ne s'applique qu'aux fuseaux à l'est de UTC (CI : Europe/Zurich)
    if (d.getTimezoneOffset() < 0) {
      expect(d.toISOString().slice(0, 10)).toBe('2026-12-19');
      expect(ds(d)).toBe('2026-12-20');
    } else {
      expect(ds(d)).toBe('2026-12-20');
    }
  });
});

describe('addDaysIso : décalage de date-chaîne', () => {
  it('traverse le passage à l\'heure d\'été sans décaler', () => {
    expect(addDaysIso('2026-03-29', -7)).toBe('2026-03-22');
    expect(addDaysIso('2026-03-25', 7)).toBe('2026-04-01');
  });

  it('traverse le passage à l\'heure d\'hiver sans décaler', () => {
    expect(addDaysIso('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('gère fin de mois, fin d\'année et années bissextiles', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('décalage nul renvoie la même date', () => {
    expect(addDaysIso('2026-12-20', 0)).toBe('2026-12-20');
  });
});

describe('utcDateString', () => {
  it('formate une Date construite en UTC', () => {
    expect(utcDateString(new Date('2026-12-20T00:00:00Z'))).toBe('2026-12-20');
  });
});

// ─── Garde : plus aucun toISOString().slice(0, 10) hors de src/utils/date.ts ──

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const ROOT = resolve(process.cwd());
const ALLOWED = new Set(['src/utils/date.ts']);
const UTC_DATE_SLICE = /toISOString\(\)\s*\.(?:slice|substring|substr)\(\s*0\s*,\s*10\s*\)|toISOString\(\)\s*\.split\(\s*['"]T['"]\s*\)\s*\[\s*0\s*\]/;

describe('garde : date UTC tronquée interdite dans src/', () => {
  const files = walk(join(ROOT, 'src'))
    .filter(f => extname(f) === '.ts' || extname(f) === '.tsx')
    .map(f => relative(ROOT, f).split('\\').join('/'))
    .filter(f => !ALLOWED.has(f));

  it('utiliser ds() pour une date locale, addDaysIso()/utcDateString() pour une date-chaîne en UTC', () => {
    const offenders = files.flatMap(f =>
      readFileSync(join(ROOT, f), 'utf8')
        .split('\n')
        .map((line, i) => (UTC_DATE_SLICE.test(line) ? `${f}:${i + 1}` : null))
        .filter((x): x is string => x !== null),
    );
    expect(offenders).toEqual([]);
  });

  it('le motif détecte bien les variantes interdites', () => {
    expect(UTC_DATE_SLICE.test('d.toISOString().slice(0, 10)')).toBe(true);
    expect(UTC_DATE_SLICE.test("d.toISOString().split('T')[0]")).toBe(true);
    expect(UTC_DATE_SLICE.test('ds(d)')).toBe(false);
    expect(UTC_DATE_SLICE.test('d.toISOString()')).toBe(false);
  });
});
