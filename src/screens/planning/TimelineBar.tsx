import { View, Text } from 'react-native';
import { FontMono } from '../../constants/typography';
import { type TimelineItem } from '../../modules/planning/timeline';
import { Fs, Sp } from '../../theme/tokens';

export const TYPE_COLOR_IDX: Record<string, number> = {
  sport: 0, nutrition: 1, islam: 2, sommeil: 3,
  mensuration: 4, journal: 5, habitude: 6, tache: 7,
};

export function TimelineBar({ item, hourHeight, theme }: { item: TimelineItem; hourHeight: number; theme: any }) {
  const color = (theme.palette as string[])?.[TYPE_COLOR_IDX[item.type] ?? 0] ?? theme.selected;
  const top = (item.startMin! / 60) * hourHeight;
  const heightPx = item.durationMin != null ? (item.durationMin / 60) * hourHeight : hourHeight / 4;
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', left: 2, right: 2, top,
      height: Math.max(heightPx, 12),
      backgroundColor: `${color}14`, borderLeftWidth: 3, borderLeftColor: color,
      borderRadius: 4, padding: Sp[1],
    }}>
      <Text style={{ fontSize: Fs.sm, color: theme.title, fontFamily: FontMono, opacity: 0.8 }} numberOfLines={1}>{item.title}</Text>
    </View>
  );
}
