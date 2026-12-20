import { View, Text } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Clr, Sp } from '../../theme/tokens';
import { statusColor } from './helpers';
import { sn } from './styles';

interface ProgressBarProps {
 label: string;
 actual: number;
 target: number;
 unit: string;
 accent?: string | undefined;
}

export function ProgressBar({ label, actual, target, unit, accent }: ProgressBarProps) {
 const theme = useTheme();
 const color = statusColor(actual, target, theme);
 const pct = target > 0 ? Math.min((actual / target) * 100, 120) : 0;
 return (
 <View style={{ backgroundColor: theme.surface, padding: Sp[3], borderWidth: 1, borderColor: Clr.white5 }}>
 <View style={{ marginBottom: Sp[2] }}>
 <Text style={[sn.xs, { color: accent ?? color }]}>{label}</Text>
 <Text style={{ fontSize: Fs.md, fontFamily: FontMono, fontWeight: Fw.value, color: theme.mute }}>
 <Text style={{ color, fontWeight: Fw.value }}>{Math.round(actual)}</Text>{` / ${target}${unit}`}
 </Text>
 </View>
 <View style={{ height: 6, backgroundColor: Clr.white5, overflow: 'hidden' }}>
 <View style={{ height: '100%', width: `${Math.min(pct, 100)}%`, backgroundColor: color }} />
 </View>
 </View>
 );
}

// ─── Onboarding Modal ─────────────────────────────────────────────────────────
