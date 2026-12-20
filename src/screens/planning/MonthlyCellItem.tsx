import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Clr, Sp } from '../../theme/tokens';

interface MonthlyCellProps {
  cell: { day: number; cur: boolean; dstr: string | null; isToday?: boolean; evs: any[] };
  isSel: boolean;
  onSelect: (dateStr: string) => void;
}

export const MonthlyCellItem = React.memo(function MonthlyCellItem({ cell, isSel, onSelect }: MonthlyCellProps) {
  const theme = useTheme();
  const numColor = !cell.cur
    ? theme.title
    : isSel
      ? Clr.black
      : cell.isToday === true
        ? theme.selected
        : theme.title;
  const numWeight: any = (cell.cur && isSel) ? Fw.display : Fw.body;
  return (
    <Touch
      style={{ width: '14.28%', height: 64, alignItems: 'center', justifyContent: 'center', position: 'relative', backgroundColor: isSel ? theme.selected : 'transparent' }}
      onPress={() => cell.dstr && onSelect(cell.dstr)}
    >
      <Text style={{ fontSize: Fs.body, color: numColor, fontWeight: numWeight, opacity: !cell.cur ? 0.1 : 1 }}>{cell.day}</Text>
      <View style={{ flexDirection: 'row', gap: Sp[0.5], marginTop: Sp[1] }}>
        {cell.evs.slice(0, 3).map((_ev: any, idx: number) => (
          <View key={idx} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSel ? Clr.black60 : Clr.gold60 }} />
        ))}
      </View>
    </Touch>
  );
});
