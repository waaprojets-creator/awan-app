import { StyleSheet } from 'react-native';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';

export const sn = StyleSheet.create({
 row: { flexDirection: 'row', alignItems: 'center' },
 rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
 sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
 sheet: { width: '100%', maxWidth: 512, alignSelf: 'center', borderTopWidth: 1, borderTopColor: Clr.white10, overflow: 'hidden', maxHeight: '92%' },
 grabberWrap: { alignItems: 'center', paddingTop: Sp[3], paddingBottom: Sp[1] },
 grabber: { width: 40, height: 4, backgroundColor: Clr.white20 },
 label: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
 xs: { fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.xs_02 },
 sm: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
 md: { fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.md_02 },
 field: { borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[5], paddingVertical: Sp[4], fontSize: Fs.body, fontWeight: Fw.value },
 fieldSm: { borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[4], paddingVertical: Sp[3], fontSize: Fs.body, fontWeight: Fw.value },
 half: { width: '47%', flexGrow: 1 },
 macroBox: { padding: Sp[2], borderWidth: 1, borderColor: Clr.white5, alignItems: 'center', flex: 1 },
 macroStat: { width: '47%', flexGrow: 1, padding: Sp[3], borderWidth: 1, borderColor: Clr.white5 },
});
