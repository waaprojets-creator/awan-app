import { Fs } from '../../../theme/tokens';
import { Dimensions } from 'react-native';
import Svg from 'react-native-svg';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useTheme } from '@/hooks/useTheme';
import { FontMono } from '@/constants/typography';
import { SvgLine, SvgPath, SvgTextEl } from './svg';
import type { LayerKey, DayLayers } from './types';
import { getLayers } from './compute';

// ─── StackedArea chart (ANNÉE) ────────────────────────────────────────────────
interface StackedAreaProps {
  days: string[];
  dayLayersList: DayLayers[];
}

export function StackedArea({ days, dayLayersList }: StackedAreaProps) {
  const theme = useTheme();
  const LAYERS = getLayers(theme);
  const screenW = Dimensions.get('window').width;
  const width = screenW - 48;
  const height = 220;
  const padTop = 10;
  const padBottom = 20;
  const padLeft = 32;
  const chartH = height - padTop - padBottom;
  const chartW = width - padLeft;

  // Group into 52 weeks
  const WEEKS = 52;
  const weekSize = 7;
  const weekData: DayLayers[][] = [];
  for (let w = 0; w < WEEKS; w++) {
    const slice = dayLayersList.slice(w * weekSize, (w + 1) * weekSize);
    if (slice.length > 0) weekData.push(slice);
  }
  const totalWeeks = weekData.length;

  // For each week, compute summed layer hours
  function weekSum(wData: DayLayers[], key: LayerKey): number {
    return wData.reduce((s, d) => s + (d[`${key}H` as keyof DayLayers] as number), 0);
  }

  const maxH = 24 * 7; // 168h

  function xFor(w: number): number {
    return padLeft + (w / (totalWeeks - 1 || 1)) * chartW;
  }

  function yFor(cumH: number): number {
    return padTop + chartH - (cumH / maxH) * chartH;
  }

  // Build stacked polygon paths for each layer
  const paths: { color: string; d: string }[] = [];
  const stackedTops: number[][] = Array.from({ length: totalWeeks }, () => []);

  // Compute cumulative stacks
  const cumulativeByWeek: number[] = new Array(totalWeeks).fill(0);

  const layerPolygons: { key: LayerKey; color: string; points: { x: number; yTop: number; yBot: number }[] }[] = [];

  LAYERS.forEach(layer => {
    const poly: { x: number; yTop: number; yBot: number }[] = [];
    for (let w = 0; w < totalWeeks; w++) {
      const wData = weekData[w];
      const lh = wData ? weekSum(wData, layer.key) : 0;
      const bot = cumulativeByWeek[w] ?? 0;
      const top = bot + lh;
      poly.push({ x: xFor(w), yTop: yFor(top), yBot: yFor(bot) });
      cumulativeByWeek[w] = top;
    }
    layerPolygons.push({ key: layer.key, color: layer.color, points: poly });
  });

  // Build SVG paths for each layer (filled polygon)
  layerPolygons.forEach(lp => {
    if (lp.points.length === 0) return;
    // Top edge left→right
    const first = lp.points[0];
    if (!first) return;
    let d = `M ${first.x} ${first.yTop}`;
    for (let i = 1; i < lp.points.length; i++) {
      const pt = lp.points[i];
      if (pt) d += ` L ${pt.x} ${pt.yTop}`;
    }
    // Bottom edge right→left
    for (let i = lp.points.length - 1; i >= 0; i--) {
      const pt = lp.points[i];
      if (pt) d += ` L ${pt.x} ${pt.yBot}`;
    }
    d += ' Z';
    paths.push({ color: lp.color, d });
  });

  // Month labels: find which week index each month starts at
  const monthLabels: { x: number; label: string }[] = [];
  const seenMonths = new Set<string>();
  days.forEach((date, di) => {
    const w = Math.floor(di / weekSize);
    if (w >= totalWeeks) return;
    const monthKey = format(parseISO(date), 'yyyy-MM');
    if (!seenMonths.has(monthKey)) {
      seenMonths.add(monthKey);
      const x = padLeft + (w / (totalWeeks - 1 || 1)) * chartW;
      monthLabels.push({
        x,
        label: format(parseISO(date), 'MMM', { locale: fr }).toUpperCase().slice(0, 3),
      });
    }
  });

  return (
    <Svg width={width} height={height}>
      {/* Y axis labels */}
      {[
        { label: '168H', frac: 1 },
        { label: '84H', frac: 0.5 },
        { label: '0H', frac: 0 },
      ].map(({ label, frac }) => {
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

      {/* Gridlines */}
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

      {/* Area layers */}
      {paths.map((p, i) => (
        <SvgPath key={i} d={p.d} fill={p.color} opacity={0.8} />
      ))}

      {/* Month labels */}
      {monthLabels.map((ml, i) => (
        <SvgTextEl
          key={i}
          x={ml.x}
          y={height - 4}
          textAnchor="middle"
          fontSize={Fs.xs}
          fontFamily={FontMono}
          fill={theme.mute}
        >
          {ml.label}
        </SvgTextEl>
      ))}
    </Svg>
  );
}
