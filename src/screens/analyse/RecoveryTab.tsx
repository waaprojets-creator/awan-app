import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Svg, { Path, Circle, Line, Text as SvgText } from 'react-native-svg';
import { Heart } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { WidgetInfo } from '../../components/ui/WidgetInfo';
import type { WorkoutSessionLatest } from '../../data/schemas/sport/routine';
import { computeACWR, computeACWRSeries } from '../../services/analyticsService';
import { useCoach } from '../../hooks/useCoach';
import { EmptyState } from './shared';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Sp, Clr } from '../../theme/tokens';

const SvgPath_ = Path as any;
const SvgCircle_ = Circle as any;
const SvgLine_ = Line as any;
const SvgText_ = SvgText as any;

function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface RecoveryTabProps { sessions: WorkoutSessionLatest[] }

function ACWRGauge({ value }: { value: number }) {
  const theme = useTheme();
  const W = Dimensions.get('window').width - 88;
  const H = W / 2 + 30;
  const cx = W / 2; const cy = H - 20;
  const R = W / 2 - 20;

  const clamp = Math.max(0, Math.min(2, value));
  const angle = Math.PI * (clamp / 2 - 1);
  const needleX = cx + R * 0.75 * Math.cos(angle);
  const needleY = cy + R * 0.75 * Math.sin(angle);

  const zones = [
    { from: 0, to: 0.8, color: theme.mute, label: 'SOUS-CHARGE' },
    { from: 0.8, to: 1.3, color: theme.statusOk, label: 'OPTIMAL' },
    { from: 1.3, to: 1.5, color: theme.statusWarn, label: 'ATTENTION' },
    { from: 1.5, to: 2.0, color: theme.danger, label: 'DANGER' },
  ];

  const arcPath = (from: number, to: number) => {
    const a1 = Math.PI * (from / 2 - 1);
    const a2 = Math.PI * (to / 2 - 1);
    const x1 = cx + R * Math.cos(a1); const y1 = cy + R * Math.sin(a1);
    const x2 = cx + R * Math.cos(a2); const y2 = cy + R * Math.sin(a2);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`;
  };

  const activeZone = zones.find(z => clamp >= z.from && clamp < z.to) ?? zones[zones.length - 1]!;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H}>
        {(() => {
          const a1 = Math.PI * (-1); const a2 = Math.PI * 0;
          const x1 = cx + R * Math.cos(a1); const y1 = cy + R * Math.sin(a1);
          const x2 = cx + R * Math.cos(a2); const y2 = cy + R * Math.sin(a2);
          return <SvgPath_ d={`M ${x1} ${y1} A ${R} ${R} 0 1 1 ${x2} ${y2}`} fill="none" stroke={theme.borderSoft} strokeWidth="12" />;
        })()}
        {zones.map(z => (
          <SvgPath_ key={z.from} d={arcPath(z.from, z.to)} fill="none" stroke={z.color} strokeWidth="12" opacity={0.4} />
        ))}
        <SvgPath_ d={arcPath(activeZone.from, activeZone.to)} fill="none" stroke={activeZone.color} strokeWidth="12" opacity={0.9} />
        <SvgLine_ x1={cx} y1={cy} x2={needleX} y2={needleY} stroke={theme.selected} strokeWidth="2.5" strokeLinecap="round" />
        <SvgCircle_ cx={cx} cy={cy} r={6} fill={theme.selected} />
        <SvgText_ x={cx} y={cy - 24} textAnchor="middle" fontSize={Fs.data} fontWeight={Fw.display} fontFamily={FontMono} fill={theme.title}>{value.toFixed(2)}</SvgText_>
        <SvgText_ x={16} y={cy + 20} fontSize={Fs.xs} fontWeight={Fw.value} fill={theme.mute}>0.0</SvgText_>
        <SvgText_ x={W - 28} y={cy + 20} fontSize={Fs.xs} fontWeight={Fw.value} fill={theme.mute}>2.0</SvgText_>
        <SvgText_ x={cx} y={cy + 20} textAnchor="middle" fontSize={Fs.xs} fontWeight={Fw.display} fill={activeZone.color}>{activeZone.label}</SvgText_>
      </Svg>
    </View>
  );
}

function ACWRCurve({ series }: { series: Array<{ date: string; acwr: number | null }> }) {
  const theme = useTheme();
  const W = Dimensions.get('window').width - 88;
  const H = 140;
  const pad = { t: 12, b: 24, l: 36, r: 8 };
  const chartW = W - pad.l - pad.r;
  const chartH = H - pad.t - pad.b;
  const maxAcwr = 2;
  const n = series.length;

  const toX = (i: number) => pad.l + (n > 1 ? (i / (n - 1)) * chartW : chartW / 2);
  const toY = (v: number) => pad.t + chartH - (v / maxAcwr) * chartH;

  const points = series
    .map((p, i) => p.acwr !== null ? `${toX(i)},${toY(p.acwr)}` : null)
    .filter(Boolean) as string[];

  const yTicks = [0, 1.0, 1.3, 1.5, 2.0];
  const xLabels = [
    { label: 'J-28', i: 0 },
    { label: 'J-21', i: Math.round(n * 7 / 28) },
    { label: 'J-14', i: Math.round(n * 14 / 28) },
    { label: 'J-7',  i: Math.round(n * 21 / 28) },
    { label: 'J0',   i: n - 1 },
  ];

  return (
    <Svg width={W} height={H}>
      {yTicks.map(v => {
        const y = toY(v);
        const isDanger = v === 1.5;
        const isWarn  = v === 1.3;
        const col = isDanger ? theme.danger : isWarn ? theme.statusWarn : Clr.white12;
        return (
          <SvgLine_ key={v} x1={pad.l} y1={y} x2={W - pad.r} y2={y}
            stroke={col} strokeWidth="1" strokeDasharray={isDanger ? '0' : isWarn ? '4 3' : '2 3'} opacity={0.6} />
        );
      })}
      {yTicks.map(v => (
        <SvgText_ key={v} x={pad.l - 4} y={toY(v) + 3} textAnchor="end" fontSize={Fs.xxs}
          fontFamily={FontMono} fontWeight={Fw.value} fill={Clr.white40}>
          {v.toFixed(1)}
        </SvgText_>
      ))}
      <SvgText_ x={6} y={pad.t + chartH / 2} textAnchor="middle" fontSize={Fs.t6}
        fontFamily={FontMono} fontWeight={Fw.value} fill={Clr.white30}
        rotation="-90" originX={6} originY={pad.t + chartH / 2}>ACWR</SvgText_>
      {points.length > 1 && (
        <SvgPath_ d={`M ${points.join(' L ')}`} fill="none" stroke={theme.selected} strokeWidth="1.5" />
      )}
      {series.map((p, i) => p.acwr !== null ? (
        <SvgCircle_ key={i} cx={toX(i)} cy={toY(p.acwr)} r={2} fill={theme.selected} />
      ) : null)}
      {xLabels.map(({ label, i }) => (
        <SvgText_ key={label} x={toX(i)} y={H - 2} textAnchor="middle" fontSize={Fs.xxs}
          fontFamily={FontMono} fontWeight={Fw.value} fill={Clr.white40}>
          {label}
        </SvgText_>
      ))}
    </Svg>
  );
}

export function RecoveryTab({ sessions }: RecoveryTabProps) {
  const theme = useTheme();
  const today = localDate();
  const { assessments } = useCoach(today);

  const hasDeloadForecast = useMemo(() =>
    assessments.some(a =>
      a.forecasts?.some(f => f.kind === 'deload' && f.horizonDays <= 7)
    ), [assessments]);

  const acwr = useMemo(() => computeACWR(sessions), [sessions]);
  const acwrSeries = useMemo(() => computeACWRSeries(sessions), [sessions]);

  const recoveryAvg7 = useMemo(() => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 7);
    const cutStr = localDate(cutoff);
    const recent = sessions.filter(s => s.date >= cutStr && s.recoveryScore != null);
    if (recent.length === 0) return null;
    return parseFloat((recent.reduce((acc, s) => acc + (s.recoveryScore ?? 0), 0) / recent.length).toFixed(1));
  }, [sessions]);

  const last7RecoveryByDay = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (6 - i));
      const str = localDate(d);
      const s = sessions.find(x => x.date === str);
      return { date: str, score: s?.recoveryScore ?? null };
    });
  }, [sessions]);

  if (sessions.length === 0) return <EmptyState Icon={Heart} label="Aucune séance enregistrée" />;

  return (
    <View style={{ gap: Sp[8] }}>
      <WidgetInfo
        id="W4"
        title="SÉCURITÉ BIOMÉCANIQUE"
        content="ACWR = charge aiguë (7j) / charge chronique (28j). Seuils Gabbett 2016 : <0.8 sous-entraînement · 0.8–1.3 zone fitness · 1.3–1.5 alerte · >1.5 risque de blessure critique. Protection de l'intégrité tissulaire (os, tendons, ligaments)."
      />
      {hasDeloadForecast && (
        <Card variant="flat" style={{ borderColor: theme.statusWarn, backgroundColor: `${theme.statusWarn}1A` }}>
          <Text style={[s.warnText, { color: theme.statusWarn }]}>
            ⚠ DÉCHARGE PRÉVUE — Coach recommande une semaine de récupération dans les 7 prochains jours
          </Text>
        </Card>
      )}

      <Card variant="flat">
        <Heading level={4} mono subtitle="Charge Aiguë / Charge Chronique · Gabbett 2016">JAUGE ACWR</Heading>
        {acwr === null ? (
          <View style={s.center}>
            <Text style={[s.mutedText, { color: theme.mute }]}>
              Données insuffisantes — {sessions.length}/7 séances minimum requises
            </Text>
          </View>
        ) : (
          <View style={{ marginTop: Sp[4] }}>
            <ACWRGauge value={acwr} />
            <View style={s.legendRow}>
              {[
                { label: 'SOUS-CHARGE', color: theme.mute },
                { label: 'OPTIMAL', color: theme.statusOk },
                { label: 'ATTENTION', color: theme.statusWarn },
                { label: 'DANGER', color: theme.danger },
              ].map(z => (
                <View key={z.label} style={s.legendItem}>
                  <View style={[s.dot, { backgroundColor: z.color }]} />
                  <Text style={[s.labelXs, { color: z.color }]}>{z.label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Card>

      <Card variant="flat">
        <Heading level={4} mono subtitle="28 jours glissants">ÉVOLUTION ACWR</Heading>
        <View style={{ marginTop: Sp[4] }}>
          <ACWRCurve series={acwrSeries} />
        </View>
      </Card>

      <Card variant="flat">
        <Heading level={4} mono subtitle="Score post-séance · 7 jours">RÉCUPÉRATION</Heading>
        {recoveryAvg7 === null ? (
          <Text style={[s.mutedText, { color: theme.mute, marginTop: Sp[3] }]}>Aucun score de récupération renseigné</Text>
        ) : (
          <View style={{ marginTop: Sp[4] }}>
            <View style={[s.barsRow, { height: 48 }]}>
              {last7RecoveryByDay.map((d, i) => (
                <View key={i} style={s.barColumn}>
                  <View style={{
                    width: '100%',
                    height: d.score != null ? (d.score / 10) * 48 : 2,
                    backgroundColor: d.score != null
                      ? d.score >= 7 ? theme.statusOk
                        : d.score >= 4 ? theme.statusWarn
                        : theme.danger
                      : theme.borderSoft,
                  }} />
                </View>
              ))}
            </View>
            <View style={[s.barsRow, { marginBottom: Sp[3] }]}>
              {last7RecoveryByDay.map((d, i) => {
                const dt = new Date(`${d.date}T00:00:00`);
                const day = ['D', 'L', 'M', 'M', 'J', 'V', 'S'][dt.getDay()] ?? '';
                return (
                  <View key={i} style={s.dayLabel}>
                    <Text style={s.dayLabelText}>{day}</Text>
                  </View>
                );
              })}
            </View>
            <View style={s.avgRow}>
              <Text style={[s.avgNum, {
                color: recoveryAvg7 >= 7 ? theme.statusOk
                  : recoveryAvg7 >= 4 ? theme.statusWarn
                  : theme.danger,
              }]}>{recoveryAvg7}</Text>
              <Text style={[s.mutedText, { color: theme.mute }]}>/10 · moy. 7j</Text>
            </View>
          </View>
        )}
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  center: { paddingVertical: Sp[6], alignItems: 'center' },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: Sp[6], marginTop: Sp[4], flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Sp[1] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  barsRow: { flexDirection: 'row', gap: Sp[2], alignItems: 'flex-end', marginBottom: Sp[1] },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  dayLabel: { flex: 1, alignItems: 'center' },
  dayLabelText: { fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.value, color: Clr.white35 },
  avgRow: { flexDirection: 'row', alignItems: 'center', gap: Sp[2] },
  avgNum: { fontFamily: FontMono, fontSize: Fs.t30, fontWeight: Fw.display },
  warnText: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  mutedText: { fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  labelXs: { fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
});
