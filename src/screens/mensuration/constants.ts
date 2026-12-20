import { s } from './styles';

// 13-site personal protocol (Haute Densité — prise systématiquement à droite)
export const SKINFOLD_SITES = [
  { key: 'pectoral',          label: 'Pectoral',          note: 'Diagonal aisselle–mamelon' },
  { key: 'axillaire',         label: 'Axillaire',         note: 'Vertical ligne axillaire' },
  { key: 'triceps',           label: 'Triceps',            note: 'Vertical mi-triceps' },
  { key: 'subscapular',       label: 'Sous-scapulaire',   note: 'Diagonal sous omoplate' },
  { key: 'abdominal',         label: 'Abdominal',         note: '2 cm droite du nombril' },
  { key: 'suprailiac',        label: 'Supra-iliaque',     note: 'Diagonal crête iliaque' },
  { key: 'thigh_anterior',    label: 'Cuisse ant.',        note: 'Vertical mi-face ant.' },
  { key: 'biceps',            label: 'Biceps',             note: 'Vertical mi-biceps' },
  { key: 'calf_medial',       label: 'Mollet médial',     note: 'Partie la plus large' },
  { key: 'supraspinal',       label: 'Supra-épineux',     note: 'Au-dessus épine iliaque' },
  { key: 'abdominal_lateral', label: 'Abdominal lat.',    note: 'Ligne axillaire, nombril' },
  { key: 'thigh_lateral',     label: 'Cuisse lat.',        note: 'Face externe cuisse' },
  { key: 'forearm',           label: 'Avant-bras',        note: 'Longitudinal, partie large' },
] as const;

// JP7 sites within the 13-site protocol
export const JP7_SITES = ['pectoral', 'axillaire', 'triceps', 'subscapular', 'abdominal', 'suprailiac', 'thigh_anterior'] as const;
// DW4 sites within the 13-site protocol
export const DW4_SITES = ['biceps', 'triceps', 'subscapular', 'suprailiac'] as const;
// All 13 sites
export const ALL13_SITES = SKINFOLD_SITES.map(s => s.key);

// Bilateral circumference pairs
export const BILATERAL_MEASURES = [
  { base: 'arm',     label: 'BRAS',      leftKey: 'arm_left',     rightKey: 'arm_right' },
  { base: 'forearm', label: 'AVANT-BRAS', leftKey: 'forearm_left', rightKey: 'forearm_right' },
  { base: 'thigh',   label: 'CUISSE',    leftKey: 'thigh_left',   rightKey: 'thigh_right' },
  { base: 'calf',    label: 'MOLLET',    leftKey: 'calf_left',    rightKey: 'calf_right' },
] as const;
