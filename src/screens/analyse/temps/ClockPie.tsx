import { Sp, Fs, Ls, Fw } from '../../../theme/tokens';
import { View, Text, Dimensions } from 'react-native';
import Svg from 'react-native-svg';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useTheme } from '@/hooks/useTheme';
import { FontMono } from '@/constants/typography';
import { SvgLine, SvgPath, SvgCircle, SvgTextEl } from './svg';
import type { LayerKey, DaySlot } from './types';
import { getLayers } from './compute';

// ─── ClockPie chart (JOUR) ────────────────────────────────────────────────────
interface ClockPieProps {
  slots: DaySlot[];
  date: string;
}

export function ClockPie({ slots, date }: ClockPieProps) {
  const theme = useTheme();
  const LAYERS = getLayers(theme);
  const screenW = Dimensions.get('window').width;
  const size = Math.min(screenW - 48, 300);
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 20;
  const innerR = outerR * 0.55;

  const now = new Date();
  const currentTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const layerColorMap: Record<LayerKey, string> = Object.fromEntries(
    LAYERS.map(l => [l.key, l.color]),
  ) as Record<LayerKey, string>;

  function arcPath(startMin: number, durationMin: number): string {
    const startAngle = (startMin / 1440) * 2 * Math.PI - Math.PI / 2;
    const endAngle = ((startMin + durationMin) / 1440) * 2 * Math.PI - Math.PI / 2;
    const x1outer = cx + outerR * Math.cos(startAngle);
    const y1outer = cy + outerR * Math.sin(startAngle);
    const x2outer = cx + outerR * Math.cos(endAngle);
    const y2outer = cy + outerR * Math.sin(endAngle);
    const x1inner = cx + innerR * Math.cos(startAngle);
    const y1inner = cy + innerR * Math.sin(startAngle);
    const x2inner = cx + innerR * Math.cos(endAngle);
    const y2inner = cy + innerR * Math.sin(endAngle);
    const largeArc = durationMin > 720 ? 1 : 0;
    return `M ${x1inner} ${y1inner} L ${x1outer} ${y1outer} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2outer} ${y2outer} L ${x2inner} ${y2inner} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x1inner} ${y1inner} Z`;
  }

  const tickOuter = outerR + 2;

  return (
    <View style={{ alignItems: 'center', marginVertical: Sp[3] }}>
      <View style={{ position: 'relative', width: size, height: size }}>
        <Svg width={size} height={size}>
          {/* Background circle */}
          <SvgCircle
            cx={cx}
            cy={cy}
            r={outerR}
            fill={theme.borderSoft}
          />
          {/* Inner hole */}
          <SvgCircle
            cx={cx}
            cy={cy}
            r={innerR}
            fill={theme.bg}
          />

          {/* Tick marks */}
          {Array.from({ length: 24 }, (_, h) => {
            const angle = (h / 24) * 2 * Math.PI - Math.PI / 2;
            const isMajor = h % 6 === 0;
            const tickLen = isMajor ? 8 : 3;
            const r1 = tickOuter;
            const r2 = tickOuter - tickLen;
            const x1 = cx + r1 * Math.cos(angle);
            const y1 = cy + r1 * Math.sin(angle);
            const x2 = cx + r2 * Math.cos(angle);
            const y2 = cy + r2 * Math.sin(angle);
            return (
              <SvgLine
                key={h}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={theme.border}
                strokeWidth={isMajor ? 1.5 : 0.5}
              />
            );
          })}

          {/* Hour labels at 0, 6, 12, 18 */}
          {[0, 6, 12, 18].map(h => {
            const angle = (h / 24) * 2 * Math.PI - Math.PI / 2;
            const labelR = tickOuter + 10;
            const lx = cx + labelR * Math.cos(angle);
            const ly = cy + labelR * Math.sin(angle);
            return (
              <SvgTextEl
                key={h}
                x={lx}
                y={ly + 4}
                textAnchor="middle"
                fontSize={Fs.sm}
                fontFamily={FontMono}
                fill={theme.text}
              >
                {`${h}H`}
              </SvgTextEl>
            );
          })}

          {/* Slots */}
          {slots.map((slot, i) => (
            <SvgPath
              key={i}
              d={arcPath(slot.startMin, slot.durationMin)}
              fill={layerColorMap[slot.layer]}
              opacity={0.9}
            />
          ))}
        </Svg>

        {/* Center overlay */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          pointerEvents="none"
        >
          <Text
            style={{
              fontFamily: FontMono,
              fontSize: Fs.lg,
              color: theme.mute,
              letterSpacing: Ls.t1_65,
              textTransform: 'uppercase',
            }}
          >
            {format(parseISO(date), 'd MMM', { locale: fr }).toUpperCase()}
          </Text>
          <Text
            style={{
              fontFamily: FontMono,
              fontSize: Fs.base,
              fontWeight: Fw.bold,
              color: theme.title,
              letterSpacing: Ls.xs_02,
              marginTop: Sp[0.5],
            }}
          >
            {currentTimeStr}
          </Text>
        </View>
      </View>
    </View>
  );
}
