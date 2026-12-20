import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { resolve, join, extname, relative } from 'path';

// Garde du design system React Native (purge du 20.12.2026).
// Couleurs, tailles, graisses, polices, espacements de lettres et espacements passent par les
// tokens de src/theme/tokens.ts (Clr, Fs, Fw, Ls, Sp), le thème (useTheme) ou constants/typography.
// Toute valeur en dur dans src/ fait échouer la CI.

const ROOT = resolve(process.cwd());

/** Fichiers de définition : seuls autorisés à contenir des valeurs littérales. */
const DEFINITION_FILES = new Set([
  'src/theme/tokens.ts',
  'src/hooks/useTheme.ts',
  'src/constants/dark.js',
  'src/constants/light.js',
  'src/constants/black.js',
  'src/constants/palette.js',
  'src/constants/theme.js',
  'src/constants/typography.ts',
]);

/** Exclusion TEMPORAIRE : SportScreen.tsx est entièrement réécrit par la PR #6 (découpage).
 *  À retirer dans la PR #6, qui doit purger ses fichiers avant fusion. */
const TEMPORARY_EXCLUSIONS = new Set([
  'src/screens/SportScreen.tsx',
]);

const SPACING_KEYS =
  'padding|paddingHorizontal|paddingVertical|paddingTop|paddingBottom|paddingLeft|paddingRight|paddingStart|paddingEnd|' +
  'margin|marginHorizontal|marginVertical|marginTop|marginBottom|marginLeft|marginRight|marginStart|marginEnd|gap|rowGap|columnGap';

/** Motifs interdits hors fichiers de définition. Un zéro d'espacement est toléré. */
const FORBIDDEN: Array<{ name: string; re: RegExp }> = [
  { name: 'couleur en dur (utiliser Clr.* ou theme.*)', re: /['"](?:#[0-9A-Fa-f]{3,8}|rgba?\([0-9 ,.]+\))['"]/ },
  { name: 'fontSize en dur (utiliser Fs.*)', re: /\bfontSize\s*(?::\s*|=\s*\{?\s*"?)\d/ },
  { name: 'letterSpacing en dur (utiliser Ls.*)', re: /\bletterSpacing\s*(?::\s*|=\s*\{?\s*"?)-?\d/ },
  { name: 'fontWeight en dur (utiliser Fw.*)', re: /\bfontWeight\s*(?::\s*|=\s*\{?\s*)['"]/ },
  { name: 'fontFamily en dur (utiliser FontSans/FontMono/FontSystemMono)', re: /\bfontFamily\s*(?::|=)\s*\{?\s*['"]/ },
  { name: 'espacement en dur (utiliser Sp[*])', re: new RegExp(`\\b(?:${SPACING_KEYS})\\s*(?::\\s*|=\\s*\\{?\\s*"?)-?(?:0*[1-9]|0\\.\\d*[1-9])`) },
  { name: 'espacement en dur dans une expression (utiliser Sp[*])', re: new RegExp(`\\b(?:${SPACING_KEYS})\\s*:[^,}\\n]*[+-]\\s*[1-9]\\d*\\b(?!\\s*[%\\w.])`) },
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const SRC_FILES = walk(join(ROOT, 'src'))
  .filter(f => ['.ts', '.tsx', '.js', '.jsx'].includes(extname(f)))
  .map(f => relative(ROOT, f).split('\\').join('/'))
  .filter(f => !f.includes('/__mocks__/'))
  .filter(f => !DEFINITION_FILES.has(f) && !TEMPORARY_EXCLUSIONS.has(f));

function offenders(src: string): string[] {
  const out: string[] = [];
  src.split('\n').forEach((line, i) => {
    const t = line.trimStart();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
    for (const { name, re } of FORBIDDEN) if (re.test(line)) out.push(`L${i + 1} ${name} : ${line.trim()}`);
  });
  return out;
}

describe('Design system RN : aucune valeur en dur dans src/', () => {
  for (const relPath of SRC_FILES) {
    it(relPath, () => {
      const found = offenders(readFileSync(join(ROOT, relPath), 'utf8'));
      expect(found, found.join('\n')).toEqual([]);
    });
  }
});

describe('Design system RN : la garde détecte bien (trigger true / false)', () => {
  const bad = [
    "color: '#000',",
    'backgroundColor: "rgba(255,255,255,0.05)",',
    'fill="#D4AF37"',
    'fontSize: 12,',
    'fontSize="8"',
    'fontSize={8}',
    'letterSpacing: -0.4,',
    "fontWeight: '700',",
    'fontWeight="900"',
    "fontFamily: 'monospace',",
    'padding: 16,',
    'marginTop: -4,',
    'gap: 8,',
    'paddingHorizontal={12}',
    'paddingTop: insets.top + 8,',
  ];
  const good = [
    'color: Clr.black,',
    'backgroundColor: theme.surface,',
    'fill={Clr.gold}',
    'fontSize: Fs.t12,',
    'fontSize={Fs.xs}',
    'letterSpacing: Ls.tn0_4,',
    'fontWeight: Fw.value,',
    'fontFamily: FontMono,',
    'padding: Sp[4],',
    'padding: 0,',
    'marginTop: -Sp[1],',
    'paddingTop: insets.top + Sp[2],',
    'gapMin: 5,',
    "width: '100%',",
  ];
  for (const line of bad) it(`détecte : ${line}`, () => expect(offenders(line)).not.toEqual([]));
  for (const line of good) it(`accepte : ${line}`, () => expect(offenders(line)).toEqual([]));
});
