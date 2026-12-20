import { Fs } from '../../../theme/tokens';
import React from 'react';
import { View, Dimensions } from 'react-native';
import Svg from 'react-native-svg';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Touch } from '@/components/ui/Touch';
import { useTheme } from '@/hooks/useTheme';
import { FontMono } from '@/constants/typography';
import { SvgRect, SvgG, SvgLine, SvgTextEl } from './svg';
import type { LayerKey, DayLayers } from './types';
import { getLayers } from './compute';

// ─── StackedBars chart (SEMAINE / MOIS) ──────────────────────────────────────
interface StackedBarsProps {
  days: string[];
  dayLayersList: DayLayers[];
  activeBar: number | null;
  onBarPress: (i: number) => void;
  view: 'semaine' | 'mois';
}

export function StackedBars({ days, dayLayersList, activeBar, onBarPress, view }: StackedBarsProps) {
  const theme = useTheme();
  const LAYERS = getLayers(theme);
  const screenW = Dimensions.get('window').width;
  const width = screenW - 48;
  const height = 220;
  const padTop = 10;
  const padBottom = 20;
  const padLeft = 28;
  const chartH = height - padTop - padBottom;
  const chartW = width - padLeft;

  const layerColorMap: Record<LayerKey, string> = Object.fromEntries(
    LAYERS.map(l => [l.key, l.color]),
  ) as Record<LayerKey, string>;

  const barSpacing = chartW / days.length;
  const barWidth = Math.max(2, barSpacing - (view === 'mois' ? 1 : 3));

  function getLayerH(dl: DayLayers, key: LayerKey): number {
    return dl[`${key}H` as keyof DayLayers] as number;
  }

  return (
    <View style={{ position: 'relative', width, height }}>
      <Svg width={width} height={height}>
        {/* Y axis labels */}
        {['24H', '12H', '0H'].map((label, i) => {
          const frac = i === 0 ? 1 : i === 1 ? 0.5 : 0;
          const y = padTop + chartH - frac * chartH;
          return (
            <SvgTextEl
              key={label}
              x={padLeft - 4}
              y={y + 4}
              textAnchor="end"
              fontSize={Fs.xs}
              fontFamily={FontMono}
              fill={theme.mute}
            >
              {label}
            </SvgTextEl>
          );
        })}

        {/* Gridlines at 0, 12, 24h */}
        {[0, 0.5, 1].map((frac, i) => {
          const y = padTop + chartH - frac * chartH;
          return (
            <SvgLine
              key={i}
              x1={padLeft}
              y1={y}
              x2={width}
              y2={y}
              stroke={theme.borderSoft}
              strokeWidth={1}
            />
          );
        })}

        {/* Bars */}
        {days.map((date, i) => {
          const dl = dayLayersList[i];
          if (!dl) return null;
          const x = padLeft + i * barSpacing + (barSpacing - barWidth) / 2;
          const opacity = activeBar === null || activeBar === i ? 1 : 0.3;
          let cumulativeH = 0;
          const rects: React.ReactNode[] = [];

          LAYERS.forEach(layer => {
            const lh = getLayerH(dl, layer.key);
            if (lh <= 0) return;
            const barH = (lh / 24) * chartH;
            const y = padTop + chartH - ((cumulativeH + lh) / 24) * chartH;
            rects.push(
              <SvgRect
                key={layer.key}
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                fill={layer.color}
                opacity={opacity}
              />,
            );
            cumulativeH += lh;
          });

          return (
            <SvgG key={i}>
              {rects}
            </SvgG>
          );
        })}

        {/* X axis labels */}
        {days.map((date, i) => {
          // For mois: only show every 5th; for semaine: show all
          const showLabel = view === 'semaine' || i % 5 === 0 || i === days.length - 1;
          if (!showLabel) return null;
          const x = padLeft + i * barSpacing + barSpacing / 2;
          const label = view === 'semaine'
            ? format(parseISO(date), 'EEE', { locale: fr }).slice(0, 3).toUpperCase()
            : format(parseISO(date), 'dd', { locale: fr });
          return (
            <SvgTextEl
              key={i}
              x={x}
              y={height - 4}
              textAnchor="middle"
              fontSize={Fs.xs}
              fontFamily={FontMono}
              fill={theme.mute}
            >
              {label}
            </SvgTextEl>
          );
        })}
      </Svg>

      {/* Invisible hit areas for bar press */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: padLeft,
          right: 0,
          bottom: padBottom,
          flexDirection: 'row',
        }}
      >
        {days.map((_, i) => (
          <Touch
            key={i}
            style={{ flex: 1, height: '100%' }}
            onPress={() => onBarPress(i)}
          />
        ))}
      </View>
    </View>
  );
}
