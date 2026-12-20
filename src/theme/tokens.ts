import { StyleSheet } from 'react-native';
import { FontSans, FontMono } from '../constants/typography';

// ─── Échelle typographique (px absolus, source : index.css @theme) ────────────
export const Fs = {
  xxs:  7,
  xs:   8,
  sm:   9,
  md:   10,
  lg:   11,
  data: 22,
  body: 14,
  base: 16,
  // Tailles hors échelle reprises telles quelles lors de la purge du 20.12.2026
  // (aucun changement visuel). Nom = taille en px. À normaliser vers l'échelle ci-dessus.
  t6: 6, t12: 12, t13: 13, t18: 18, t20: 20, t24: 24, t28: 28,
  t30: 30, t32: 32, t36: 36, t48: 48, t52: 52, t80: 80,
} as const;

// ─── Poids (string — compatible StyleSheet) ───────────────────────────────────
export const Fw = {
  mute:    '300' as const,
  body:    '400' as const,
  label:   '600' as const,
  value:   '700' as const,
  display: '900' as const,
  // Graisses hors échelle reprises telles quelles (purge 20.12.2026)
  medium:  '500' as const,
  heavy:   '800' as const,
  bold:    'bold' as const,
};

// ─── Letter-spacing (px absolus = em × fontSize) ─────────────────────────────
// Formule : ls = ratio_em × fontSize_px
export const Ls = {
  xxs_02:  1.4,   // 0.2em × 7px
  xs_02:   1.6,   // 0.2em × 8px
  sm_02:   1.8,   // 0.2em × 9px
  sm_015:  1.35,  // 0.15em × 9px
  md_02:   2.0,   // 0.2em × 10px
  md_03:   3.0,   // 0.3em × 10px
  lg_02:   2.2,   // 0.2em × 11px
  body_005: 0.7,  // 0.05em × 14px
  body_033: 4.6,  // 0.33em × 14px
  neg:     -0.5,  // tracking-tighter
  tight:   -0.44, // -0.02em × 22px (data value)
  // Valeurs hors échelle reprises telles quelles (purge 20.12.2026, aucun changement visuel).
  // Nom = valeur en px : t2_1 = 2.1, tn0_4 = -0.4. À normaliser vers l'échelle ci-dessus.
  t0_12: 0.12, t0_5: 0.5, t0_52: 0.52, t0_6: 0.6, t0_8: 0.8, t0_9: 0.9,
  t1: 1, t1_1: 1.1, t1_2: 1.2, t1_5: 1.5, t1_65: 1.65, t1_75: 1.75,
  t2_1: 2.1, t2_5: 2.5, t3_2: 3.2, t3_6: 3.6, t4: 4, t4_2: 4.2, t4_8: 4.8, t5: 5, t7: 7,
  tn0_2: -0.2, tn0_35: -0.35, tn0_4: -0.4, tn0_45: -0.45, tn0_6: -0.6, tn0_64: -0.64, tn0_72: -0.72,
  tn1: -1, tn2_4: -2.4,
} as const;

// ─── Line-heights (px absolus = ratio × fontSize) ────────────────────────────
export const Lh = {
  xxs:  11,  // 1.57 × 7
  xs:   12,  // 1.5 × 8
  sm:   14,  // 1.56 × 9
  md:   16,  // 1.6 × 10
  lg:   17,  // 1.55 × 11
  body: 22,  // 1.57 × 14
  data: 22,  // 1.0 × 22
  display: 80, // 1.0 × 80
} as const;

// ─── Radii (design AWAN = 0 partout) ──────────────────────────────────────────
export const Br = {
  none: 0,
  full: 9999,
} as const;

// ─── Espacements (scale x4 = Tailwind compatible) ─────────────────────────────
export const Sp = {
  0: 0, 0.5: 2, 1: 4, 1.5: 6, 2: 8, 3: 12, 4: 16,
  5: 20, 6: 24, 7: 28, 8: 32, 9: 36, 10: 40, 12: 48,
  14: 56, 16: 64,
  // Valeurs hors échelle reprises telles quelles (purge 20.12.2026). Clé = valeur / 4.
  0.25: 1, 0.75: 3, 1.25: 5, 2.5: 10,
  11: 44, 20: 80, 24: 96, 25: 100, 30: 120, 33: 132, 35: 140, 37.5: 150, 40: 160,
} as const;

// ─── Couleurs semi-transparentes fixes ────────────────────────────────────────
export const Clr = {
  white5:   'rgba(255,255,255,0.05)',
  white8:   'rgba(255,255,255,0.08)',
  white10:  'rgba(255,255,255,0.10)',
  white15:  'rgba(255,255,255,0.15)',
  white20:  'rgba(255,255,255,0.20)',
  white40:  'rgba(255,255,255,0.40)',
  gold8:    'rgba(212,175,55,0.08)',
  gold10:   'rgba(212,175,55,0.10)',
  gold12:   'rgba(212,175,55,0.12)',
  gold20:   'rgba(212,175,55,0.20)',
  gold30:   'rgba(212,175,55,0.30)',
  border:   'rgba(237,232,226,0.18)',
  borderSoft:'rgba(237,232,226,0.10)',
  overlay:  'rgba(0,0,0,0.85)',
  overlayDeep:'rgba(0,0,0,0.92)',
  surfaceDim:'rgba(255,255,255,0.05)',
  // Couleurs statut fixes (identiques aux theme.statusOk/Warn/Info mais utilisables hors hook)
  ok:   '#4ECDC4',
  warn: '#FFE66D',
  alert:'#EF4444',
  // ── Couleurs reprises telles quelles lors de la purge du 20.12.2026 (aucun changement visuel).
  // Opaques
  black:    '#000',
  white:    '#FFF',
  gold:     '#D4AF37',
  taupe:    '#8C7E6E',
  stone:    '#6C665E',
  graphite: '#3A3A3A',
  red:      '#FF4B4B',
  amber:    '#FB923C',
  paper:    '#F8F5F2',
  blood:    '#8A0C0C',
  sky:      '#4FACFE',
  maroon:   '#2A0A0A',
  rose:     '#F87171',
  linen:    '#F0EDE8',
  slate:    '#1A1D1E',
  ink:      '#1A1A1A',
  // Blanc translucide (suffixe = opacité en %)
  white2:  'rgba(255,255,255,0.02)', white3:  'rgba(255,255,255,0.03)', white4:  'rgba(255,255,255,0.04)',
  white6:  'rgba(255,255,255,0.06)', white12: 'rgba(255,255,255,0.12)', white18: 'rgba(255,255,255,0.18)',
  white25: 'rgba(255,255,255,0.25)', white30: 'rgba(255,255,255,0.3)',  white35: 'rgba(255,255,255,0.35)',
  white42: 'rgba(255,255,255,0.42)', white50: 'rgba(255,255,255,0.5)',  white60: 'rgba(255,255,255,0.6)',
  white92: 'rgba(255,255,255,0.92)',
  // Or translucide
  gold3:  'rgba(212,175,55,0.03)', gold4:  'rgba(212,175,55,0.04)', gold5:  'rgba(212,175,55,0.05)',
  gold5_5:'rgba(212,175,55,0.055)', gold6: 'rgba(212,175,55,0.06)', gold9:  'rgba(212,175,55,0.09)',
  gold15: 'rgba(212,175,55,0.15)', gold18: 'rgba(212,175,55,0.18)', gold22: 'rgba(212,175,55,0.22)',
  gold25: 'rgba(212,175,55,0.25)', gold40: 'rgba(212,175,55,0.40)', gold50: 'rgba(212,175,55,0.5)',
  gold60: 'rgba(212,175,55,0.6)',  gold90: 'rgba(212,175,55,0.9)',  gold100:'rgba(212,175,55,1)',
  // Noir translucide
  black0:  'rgba(0,0,0,0)',   black50: 'rgba(0,0,0,0.5)', black60: 'rgba(0,0,0,0.6)', black70: 'rgba(0,0,0,0.7)',
  black75: 'rgba(0,0,0,0.75)', black80: 'rgba(0,0,0,0.8)', black88: 'rgba(0,0,0,0.88)', black90: 'rgba(0,0,0,0.9)',
  // Gris, turquoise (= ok), encre (= fond sombre), crème (= titre sombre), papier, orange
  grey25: 'rgba(128,128,128,0.25)', grey40: 'rgba(128,128,128,0.4)', grey50: 'rgba(128,128,128,0.5)',
  ok4:    'rgba(78,205,196,0.04)',  ok15:   'rgba(78,205,196,0.15)', ok80:   'rgba(78,205,196,0.8)',
  ink10:  'rgba(26,26,26,0.10)',    ink18:  'rgba(26,26,26,0.18)',
  cream12:'rgba(237,232,226,0.12)',
  paper40:'rgba(248,245,242,0.4)',
  orange5:'rgba(255,165,0,0.05)',
  amber10:'rgba(251,146,60,0.1)',
} as const;

// ─── Fragments de style réutilisables ─────────────────────────────────────────
// Usage : <View style={[T.card, { backgroundColor: theme.surface }]}>

export const T = StyleSheet.create({
  // awan-card : border + bg theme (bg injecté dynamiquement)
  card: {
    borderWidth: 1,
    borderRadius: Br.none,
    padding: Sp[5],
  },
  // awan-glass
  glass: {
    backgroundColor: Clr.white5,
    borderWidth: 1,
    borderColor: Clr.white10,
  },
  // awan-label (mono sm mute uppercase)
  label: {
    fontFamily: FontMono,
    fontSize: Fs.sm,
    fontWeight: Fw.value,
    textTransform: 'uppercase',
    letterSpacing: Ls.sm_02,
  },
  // awan-label-xxs
  labelXxs: {
    fontSize: Fs.xxs,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.xxs_02,
  },
  // awan-label-xs
  labelXs: {
    fontSize: Fs.xs,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.xs_02,
  },
  // awan-label-sm
  labelSm: {
    fontSize: Fs.sm,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.sm_02,
  },
  // awan-label-md
  labelMd: {
    fontSize: Fs.md,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.md_02,
  },
  // awan-label-lg
  labelLg: {
    fontSize: Fs.lg,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.lg_02,
  },
  // awan-data-value
  dataValue: {
    fontFamily: FontMono,
    fontSize: Fs.data,
    fontWeight: Fw.value,
    letterSpacing: Ls.tight,
  },
  // awan-value (mono sm title)
  value: {
    fontFamily: FontMono,
    fontSize: Fs.body,
    fontWeight: Fw.body,
    letterSpacing: Ls.neg,
  },
  // Lignes séparatrices
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  col: {
    flexDirection: 'column',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
  },
});
