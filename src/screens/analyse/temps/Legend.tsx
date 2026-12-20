import { Sp, Fs, Ls, Fw } from '../../../theme/tokens';
import { View, Text } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { FontMono } from '@/constants/typography';
import type { TimeView, LayerKey, DayLayers } from './types';
import { getLayers } from './compute';

// ─── Legend ───────────────────────────────────────────────────────────────────
interface LegendProps {
  dayLayersList: DayLayers[];
  activeBar: number | null;
  view: TimeView;
}

export function Legend({ dayLayersList, activeBar, view }: LegendProps) {
  const theme = useTheme();
  const LAYERS = getLayers(theme);
  function getValue(key: LayerKey): number {
    if (view === 'annee') {
      // Always global
      return dayLayersList.reduce((s, d) => s + (d[`${key}H` as keyof DayLayers] as number), 0);
    }
    if (activeBar !== null && dayLayersList[activeBar]) {
      return (dayLayersList[activeBar][`${key}H` as keyof DayLayers] as number);
    }
    return dayLayersList.reduce((s, d) => s + (d[`${key}H` as keyof DayLayers] as number), 0);
  }

  return (
    <View style={{ marginTop: Sp[4] }}>
      {LAYERS.map(layer => {
        const val = getValue(layer.key);
        const label = layer.label;
        return (
          <View
            key={layer.key}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: Sp[1.5],
              paddingBottom: Sp[1.5],
              borderBottomWidth: 1,
              borderBottomColor: theme.borderSoft,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  backgroundColor: layer.color,
                }}
              />
              <Text
                style={{
                  fontFamily: FontMono,
                  fontSize: Fs.md,
                  color: theme.text,
                  letterSpacing: Ls.t1_5,
                  textTransform: 'uppercase',
                }}
              >
                {label}
              </Text>
            </View>
            <Text
              style={{
                fontFamily: FontMono,
                fontSize: Fs.t12,
                fontWeight: Fw.bold,
                color: theme.title,
                letterSpacing: Ls.t0_6,
              }}
            >
              {val.toFixed(1)}H
            </Text>
          </View>
        );
      })}
    </View>
  );
}
