import { StyleSheet } from 'react-native';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  baselineRow: { flexDirection: 'row', alignItems: 'baseline', gap: Sp[1] },
  profileAlert: { flexDirection: 'row', alignItems: 'center', gap: Sp[3], marginTop: Sp[3], paddingHorizontal: Sp[4], paddingVertical: Sp[3], borderWidth: 1 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', padding: Sp[5], borderWidth: 1, borderColor: Clr.white5, marginHorizontal: Sp[6], marginBottom: Sp[6] },
  statCol: { flex: 1, alignItems: 'center' },
  statLabel: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, letterSpacing: Ls.sm_02, textTransform: 'uppercase', marginBottom: Sp[2] },
  bigInput: { fontSize: Fs.t30, fontWeight: Fw.display, fontFamily: FontMono },
  bigValue: { fontSize: Fs.t30, fontWeight: Fw.display, fontFamily: FontMono },
  mediumInput: { fontSize: Fs.t24, fontWeight: Fw.display, fontFamily: FontMono },
  mediumValue: { fontSize: Fs.t24, fontWeight: Fw.display, fontFamily: FontMono },
  unit: { fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.value },
  xxsLabel: { fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.display, letterSpacing: Ls.xxs_02, textTransform: 'uppercase' },
  xsLabel: { fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, letterSpacing: Ls.xs_02, textTransform: 'uppercase' },
  smLabel: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, letterSpacing: Ls.sm_02, textTransform: 'uppercase' },
  mdLabel: { fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.display, letterSpacing: Ls.md_02, textTransform: 'uppercase' },
  monoSm: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value },
  monoBold: { fontFamily: FontMono, fontSize: Fs.body, fontWeight: Fw.display },
  matrixVal: { fontFamily: FontMono, fontSize: Fs.base, fontWeight: Fw.display, flex: 1, textAlign: 'center' },
  badge: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, paddingHorizontal: Sp[1], paddingVertical: Sp[0.5] },
  cardFlat: { backgroundColor: Clr.white3, borderWidth: 1, borderColor: Clr.white5 },
  cardWhite5: { backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 },
  filterBox: { flexDirection: 'row', gap: Sp[1], padding: Sp[1], borderWidth: 1 },
  filterBtn: { paddingHorizontal: Sp[3], paddingVertical: Sp[1.5] },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: Sp[3] },
  grid2Item: { width: '47%' },
  grid3: { flexDirection: 'row', flexWrap: 'wrap', gap: Sp[2] },
  grid3Item: { width: '31%' },
});
