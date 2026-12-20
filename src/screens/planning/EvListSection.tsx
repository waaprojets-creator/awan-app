import { View, Text } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FontSans, FontMono } from '../../constants/typography';
import { Clock } from 'lucide-react-native';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { sp } from './styles';

function EvListSection({ events, categories, onAdd, onAddRt, onEdit }: any) {
  const theme = useTheme();
  return (
    <View style={{ gap: Sp[4] }}>
      {events.map((ev: any) => {
        const evColor = ev.color || categories[ev.category]?.c || theme.title;
        return (
          <Touch key={ev.id} style={{ overflow: 'hidden', flexDirection: 'row', borderWidth: 1, borderColor: theme.border, backgroundColor: Clr.white2 }} onPress={() => !ev.isRt && onEdit(ev)}>
            <View style={{ width: 3, backgroundColor: evColor }} />
            <View style={{ flex: 1, paddingHorizontal: Sp[4], paddingVertical: Sp[3] }}>
              <View style={[sp.rowBetween, { marginBottom: Sp[1] }]}>
                <View style={[sp.row, { gap: Sp[2] }]}>
                  <Clock size={10} color={theme.mute} />
                  <Text style={{ fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.value, color: theme.title, letterSpacing: Ls.t0_5 }}>{ev.time || '--:--'}</Text>
                </View>
                {ev.isRt
                  ? <View style={{ paddingHorizontal: Sp[2], paddingVertical: Sp[0.5], borderWidth: 1, borderColor: theme.selected, backgroundColor: Clr.gold8 }}><Text style={{ fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.value, color: theme.selected, letterSpacing: Ls.t1_75 }}>ROUTINE</Text></View>
                  : <Text style={{ fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.value, color: evColor, letterSpacing: Ls.t1_75 }}>{(categories[ev.category]?.l || ev.category || '').toUpperCase()}</Text>
                }
              </View>
              <Text style={{ fontFamily: FontSans, fontSize: Fs.t13, fontWeight: Fw.value, color: theme.title, letterSpacing: Ls.t0_52, textTransform: 'uppercase' }}>{ev.title}</Text>
            </View>
          </Touch>
        );
      })}
      <View style={[sp.row, { gap: Sp[4], paddingTop: Sp[4] }]}>
        <Touch onPress={onAdd} style={{ flex: 1, backgroundColor: theme.selected, height: 56, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: Clr.black, textTransform: 'uppercase', letterSpacing: Ls.md_02, fontFamily: FontMono }}>Nouvel Événement</Text></Touch>
        <Touch onPress={onAddRt} style={{ flex: 1, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, height: 56, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.md_02, fontFamily: FontMono }}>Routine</Text></Touch>
      </View>
    </View>
  );
}
