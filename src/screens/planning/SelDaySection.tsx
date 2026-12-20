import { View, Text } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FontSans, FontMono } from '../../constants/typography';
import { type TimelineItem } from '../../modules/planning/timeline';
import { TASK_TYPE_META } from '../../data/schemas/planning/taskType';
import { Clock } from 'lucide-react-native';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TYPE_COLOR_IDX } from './TimelineBar';
import { sp } from './styles';

export function SelDaySection({ items, onAdd, onAddRt }: { items: TimelineItem[]; onAdd: () => void; onAddRt: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ gap: Sp[2] }}>
      {items.length === 0 ? (
        <View style={{ paddingVertical: Sp[5], alignItems: 'center' }}>
          <Text style={{ fontFamily: FontMono, fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.sm_02, textTransform: 'uppercase' }}>Aucune activité</Text>
        </View>
      ) : (
        items.map(item => <SelDayItem key={item.id} item={item} />)
      )}
      <View style={[sp.row, { gap: Sp[4], paddingTop: Sp[2] }]}>
        <Touch onPress={onAdd} style={{ flex: 1, backgroundColor: theme.selected, height: 56, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: Clr.black, textTransform: 'uppercase', letterSpacing: Ls.md_02, fontFamily: FontMono }}>Nouvel Événement</Text>
        </Touch>
        <Touch onPress={onAddRt} style={{ flex: 1, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, height: 56, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.md_02, fontFamily: FontMono }}>Routine</Text>
        </Touch>
      </View>
    </View>
  );
}

function SelDayItem({ item }: { item: TimelineItem }) {
  const theme = useTheme();
  const time = item.startMin != null
    ? `${String(Math.floor(item.startMin / 60)).padStart(2, '0')}:${String(item.startMin % 60).padStart(2, '0')}`
    : '--:--';
  const color = (theme.palette as string[])?.[TYPE_COLOR_IDX[item.type] ?? 0] ?? theme.selected;
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: theme.border, backgroundColor: Clr.white2, overflow: 'hidden' }}>
      <View style={{ width: 3, backgroundColor: color }} />
      <View style={{ flex: 1, paddingHorizontal: Sp[4], paddingVertical: Sp[3] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: Sp[1] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
            <Clock size={10} color={theme.mute} />
            <Text style={{ fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.value, color: theme.title, letterSpacing: Ls.t0_5 }}>{time}</Text>
          </View>
          <Text style={{ fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.value, color, letterSpacing: Ls.t1_75 }}>
            {(TASK_TYPE_META[item.type]?.label ?? item.type).toUpperCase()}
          </Text>
        </View>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.t13, fontWeight: Fw.value, color: theme.title, letterSpacing: Ls.t0_52, textTransform: 'uppercase' }} numberOfLines={1}>{item.title}</Text>
        {item.subtitle ? <Text style={{ fontFamily: FontMono, fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t0_8, marginTop: Sp[0.5] }}>{item.subtitle}</Text> : null}
      </View>
    </View>
  );
}
