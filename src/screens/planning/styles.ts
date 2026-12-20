import { StyleSheet } from 'react-native';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';

export const sp = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 32, height: 32, backgroundColor: Clr.white5, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  label: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  sm: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  field: { borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[5], paddingVertical: Sp[4], fontSize: Fs.body, fontWeight: Fw.value },
  fieldLabel: { fontSize: Fs.md, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.md_02, marginLeft: Sp[1], marginBottom: Sp[3], fontFamily: FontMono },
  sheet: { padding: Sp[8], paddingTop: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white10, width: '100%', maxWidth: 512, alignSelf: 'center' },
});
