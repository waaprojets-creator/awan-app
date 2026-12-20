import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ActivityIndicator, Dimensions, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { ChevronLeft, ChevronRight, Clock, RefreshCw } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { WidgetInfo } from '../../components/ui/WidgetInfo';
import { InstrumentCard } from '../../components/ui/InstrumentCard';
import type { StatusVariant } from '../../components/ui/InstrumentCard';
import { Touch } from '../../components/ui/Touch';
import { useWeeklyTimeStore } from '../../hooks/useWeeklyTimeStore';
import {
  CET_ALERT, CET_TARGET, periodRange, shiftPeriod, deepWorkRatio,
  type Granularity, type TimeFrame,
} from '../../modules/time/timeFrame';
import { ds } from '../../utils/date';
import { EmptyState } from './shared';
import { useTheme, type AwanTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';

const SvgPath_ = Path as any;
const SvgCircle_ = Circle as any;
const SvgLine_ = Line as any;
const SvgRect_ = Rect as any;
const SvgText_ = SvgText as any;

// ─── Granularités disponibles ─────────────────────────────────────────────────

const GRANULARITIES: ReadonlyArray<{ id: Granularity; label: string; unit: string }> = [
  { id: 'day',   label: 'JOUR',    unit: 'h/j'   },
  { id: 'week',  label: 'SEMAINE', unit: 'h/sem' },
  { id: 'month', label: 'MOIS',    unit: 'h/mois' },
  { id: 'year',  label: 'ANNÉE',   unit: 'h/an'  },
];

const asDate = (iso: string) => new Date(`${iso}T12:00:00`);

function formatPeriodLabel(g: Granularity, anchor: string): string {
  const { from, to } = periodRange(g, anchor);
  if (g === 'day') {
    if (anchor === ds(new Date())) return "AUJOURD'HUI";
    return asDate(anchor).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
  }
  if (g === 'week') {
    return (
      asDate(from).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' – ' +
      asDate(to).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
    ).toUpperCase();
  }
  if (g === 'month') return asDate(from).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).toUpperCase();
  return from.slice(0, 4);
}

// ─── Jauge Cet ────────────────────────────────────────────────────────────────

function CetGauge({ value }: { value: number }) {
  const theme = useTheme();
  const W = Dimensions.get('window').width - 88;
  const H = W / 2 + 30;
  const cx = W / 2; const cy = H - 20;
  const R = W / 2 - 20;

  const clamp = Math.max(0, Math.min(1, value));
  const angle = Math.PI * (clamp - 1);
  const needleX = cx + R * 0.75 * Math.cos(angle);
  const needleY = cy + R * 0.75 * Math.sin(angle);

  const zones = [
    { from: 0, to: 0.60, color: theme.danger, label: 'CRITIQUE' },
    { from: 0.60, to: CET_ALERT, color: theme.statusWarn, label: 'BAS' },
    { from: CET_ALERT, to: CET_TARGET, color: theme.mute, label: 'STANDARD' },
    { from: CET_TARGET, to: 1.0, color: theme.statusOk, label: 'EFFICIENT' },
  ];

  const arcPath = (from: number, to: number) => {
    const a1 = Math.PI * (from - 1);
    const a2 = Math.PI * (to - 1);
    const x1 = cx + R * Math.cos(a1); const y1 = cy + R * Math.sin(a1);
    const x2 = cx + R * Math.cos(a2); const y2 = cy + R * Math.sin(a2);
    return `M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`;
  };

  const targetAngle = Math.PI * (CET_TARGET - 1);
  const tx1 = cx + (R - 14) * Math.cos(targetAngle);
  const ty1 = cy + (R - 14) * Math.sin(targetAngle);
  const tx2 = cx + (R + 4) * Math.cos(targetAngle);
  const ty2 = cy + (R + 4) * Math.sin(targetAngle);

  const activeZone = zones.find(z => clamp >= z.from && clamp < z.to) ?? zones[zones.length - 1]!;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H}>
        {(() => {
          const a1 = Math.PI * (-1); const a2 = Math.PI * 0;
          const x1 = cx + R * Math.cos(a1); const y1 = cy + R * Math.sin(a1);
          const x2 = cx + R * Math.cos(a2); const y2 = cy + R * Math.sin(a2);
          return <SvgPath_ d={`M ${x1} ${y1} A ${R} ${R} 0 1 1 ${x2} ${y2}`}
            fill="none" stroke={theme.borderSoft} strokeWidth="12" />;
        })()}
        {zones.map(z => (
          <SvgPath_ key={z.from} d={arcPath(z.from, z.to)}
            fill="none" stroke={z.color} strokeWidth="12" opacity={0.35} />
        ))}
        <SvgPath_ d={arcPath(activeZone.from, activeZone.to)}
          fill="none" stroke={activeZone.color} strokeWidth="12" opacity={0.9} />
        <SvgLine_ x1={tx1} y1={ty1} x2={tx2} y2={ty2}
          stroke={theme.selected} strokeWidth="2" strokeDasharray="3 2" opacity={0.8} />
        <SvgLine_ x1={cx} y1={cy} x2={needleX} y2={needleY}
          stroke={theme.selected} strokeWidth="2.5" strokeLinecap="round" />
        <SvgCircle_ cx={cx} cy={cy} r={6} fill={theme.selected} />
        <SvgText_ x={cx} y={cy - 24} textAnchor="middle" fontSize={Fs.data} fontWeight={Fw.display}
          fontFamily={FontMono} fill={theme.title}>{(value * 100).toFixed(1)}%</SvgText_>
        <SvgText_ x={14} y={cy + 20} fontSize={Fs.xs} fontWeight={Fw.value} fill={theme.mute}>0%</SvgText_>
        <SvgText_ x={W - 26} y={cy + 20} fontSize={Fs.xs} fontWeight={Fw.value} fill={theme.mute}>100%</SvgText_>
        <SvgText_ x={cx} y={cy + 20} textAnchor="middle" fontSize={Fs.xs} fontWeight={Fw.display}
          fill={activeZone.color}>{activeZone.label}</SvgText_>
      </Svg>
    </View>
  );
}

// ─── Anneau des 4 catégories ──────────────────────────────────────────────────

interface Slice { label: string; hours: number; color: string }

function CategoryDonut({ slices }: { slices: Slice[] }) {
  const theme = useTheme();
  const size = Math.min(Dimensions.get('window').width - 120, 220);
  const R = size / 2 - 14;
  const C = 2 * Math.PI * R;
  const total = slices.reduce((a, sl) => a + sl.hours, 0);
  let offset = 0;
  return (
    <View style={{ alignItems: 'center', gap: Sp[3] }}>
      <Svg width={size} height={size}>
        <SvgCircle_ cx={size / 2} cy={size / 2} r={R} fill="none" stroke={theme.borderSoft} strokeWidth="18" />
        {total > 0 && slices.map(sl => {
          const len = (sl.hours / total) * C;
          const el = (
            <SvgCircle_ key={sl.label} cx={size / 2} cy={size / 2} r={R} fill="none" stroke={sl.color}
              strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          offset += len;
          return el;
        })}
        <SvgText_ x={size / 2} y={size / 2 + 6} textAnchor="middle" fontSize={Fs.data} fontWeight={Fw.display}
          fontFamily={FontMono} fill={theme.title}>{total.toFixed(0)}h</SvgText_>
      </Svg>
      <View style={s.legendRow}>
        {slices.map(sl => (
          <View key={sl.label} style={s.legendItem}>
            <View style={[s.dot, { backgroundColor: sl.color }]} />
            <Text style={[s.labelXs, { color: theme.mute }]}>{sl.label} {sl.hours.toFixed(1)}h</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ─── 4 semaines glissantes ────────────────────────────────────────────────────

function WeeksTrend({ weeks }: { weeks: TimeFrame[] }) {
  const theme = useTheme();
  const W = Dimensions.get('window').width - 88;
  const H = 120;
  const barW = W / (weeks.length * 2);
  return (
    <View style={{ gap: Sp[2] }}>
      <Svg width={W} height={H}>
        <SvgLine_ x1={0} y1={H - 20 - (H - 40) * CET_TARGET} x2={W} y2={H - 20 - (H - 40) * CET_TARGET}
          stroke={theme.selected} strokeWidth="1" strokeDasharray="3 2" opacity={0.6} />
        {weeks.map((w, i) => {
          const v = w.Cet ?? 0;
          const h = (H - 40) * v;
          const x = barW / 2 + i * barW * 2;
          const color = w.Cet === null ? theme.borderSoft : w.alertCet ? theme.statusWarn : theme.statusOk;
          return (
            <React.Fragment key={w.from}>
              <SvgRect_ x={x} y={H - 20 - h} width={barW} height={Math.max(h, 1)} fill={color} />
              <SvgText_ x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize={Fs.xs} fill={theme.mute}>
                {asDate(w.from).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
              </SvgText_>
              <SvgText_ x={x + barW / 2} y={H - 26 - h} textAnchor="middle" fontSize={Fs.xs} fontWeight={Fw.display} fill={theme.title}>
                {w.Cet === null ? '—' : `${Math.round(v * 100)}%`}
              </SvgText_>
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={s.rowBetween}>
        {weeks.map(w => (
          <Text key={w.from} style={[s.labelXs, { color: w.alertFriction ? theme.danger : theme.mute }]}>
            F {w.T_friction.toFixed(1)}h
          </Text>
        ))}
      </View>
    </View>
  );
}

// ─── Helpers statut ───────────────────────────────────────────────────────────

function productionStatus(h: number): StatusVariant {
  if (h >= 20) return 'ok'; if (h >= 10) return 'warn'; return 'mute';
}
function frictionStatus(h: number, limit: number): StatusVariant {
  if (h <= limit) return 'ok'; if (h <= limit * 5 / 3) return 'warn'; return 'error';
}
function slackStatus(h: number): StatusVariant {
  if (h >= 20) return 'ok'; if (h >= 10) return 'warn'; return 'error';
}
function cetStatus(cet: number): StatusVariant {
  if (cet >= CET_TARGET) return 'ok'; if (cet >= CET_ALERT) return 'warn'; return 'error';
}

// ─── Composant principal ──────────────────────────────────────────────────────

export function BudgetTab() {
  const theme = useTheme();
  const STATUS_COLOR_MAP = getStatusColorMap(theme);

  const [granularity, setGranularity] = useState<Granularity>('week');
  const [anchor, setAnchor] = useState<string>(() => ds(new Date()));
  const { frame, weeks, loading, recompute } = useWeeklyTimeStore(granularity, anchor);
  const [recomputing, setRecomputing] = useState(false);

  const navigate = useCallback((dir: 1 | -1) => {
    setAnchor(prev => shiftPeriod(granularity, prev, dir));
  }, [granularity]);

  const onRecompute = useCallback(async () => {
    setRecomputing(true);
    try { await recompute(); } finally { setRecomputing(false); }
  }, [recompute]);

  const periodLabel = useMemo(() => formatPeriodLabel(granularity, anchor), [granularity, anchor]);
  const unitLabel = GRANULARITIES.find(g => g.id === granularity)?.unit ?? 'h';

  if (loading && !frame) return (
    <View style={s.center}>
      <ActivityIndicator size="small" color={theme.selected} style={{ marginBottom: Sp[2] }} />
      <Text style={[s.label, { color: theme.mute }]}>Calcul…</Text>
    </View>
  );

  if (!frame) return <EmptyState Icon={Clock} label="Données insuffisantes" />;

  const cetPct = frame.Cet === null ? '—' : `${(frame.Cet * 100).toFixed(1)}%`;
  const cetColor = frame.Cet === null ? theme.mute : STATUS_COLOR_MAP[cetStatus(frame.Cet)];
  const deepRatio = deepWorkRatio(frame.deepWorkDoneH, frame.deepWorkPlannedH);
  const horsFrictionPct = frame.partHorsFriction === null ? '—' : `${(frame.partHorsFriction * 100).toFixed(1)}%`;
  const slices: Slice[] = [
    { label: 'PRODUCTION', hours: frame.T_production, color: theme.selected },
    { label: 'FRICTION', hours: frame.T_friction, color: theme.danger },
    { label: 'SLACK', hours: frame.T_slack, color: theme.statusOk },
    { label: 'SOMATIQUE', hours: frame.T_somatique, color: theme.statusSpirit },
  ];

  return (
    <View style={{ gap: Sp[8] }}>
      <WidgetInfo id="Wt1" title="BUDGET TEMPOREL" content="C_et = occurrences de tâches cochées / planifiées (tenue des intentions). Cible > 86,6 %, alerte < 70 %. T_friction cible < 15 h/sem. Heures = durée des tâches planifiées par catégorie ; T_somatique = sommeil + tâches somatiques. Part hors friction = 1 − T_friction / T_éveil." />

      {/* Sélecteur de granularité */}
      <View style={{ paddingHorizontal: Sp[2], gap: Sp[2] }}>
        <View style={s.granularityRow}>
          {GRANULARITIES.map(g => {
            const active = granularity === g.id;
            return (
              <Touch
                key={g.id}
                onPress={() => { setGranularity(g.id); setAnchor(ds(new Date())); }}
                style={[s.granularityBtn, {
                  backgroundColor: active ? Clr.gold20 : 'transparent',
                  borderColor: active ? theme.selected : Clr.white10,
                }]}
              >
                <Text style={{ fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, color: active ? theme.selected : theme.mute, letterSpacing: Ls.xs_02, textTransform: 'uppercase' }}>
                  {g.label}
                </Text>
              </Touch>
            );
          })}
        </View>

        {/* Navigateur de période */}
        <View style={[s.navRow, { borderColor: Clr.white10 }]}>
          <Touch onPress={() => navigate(-1)} style={s.navArrow}>
            <ChevronLeft size={18} color={theme.mute} />
          </Touch>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.display, color: theme.title, letterSpacing: Ls.md_02, textTransform: 'uppercase' }}>
              {periodLabel}
            </Text>
          </View>
          <Touch onPress={() => navigate(1)} style={s.navArrow}>
            <ChevronRight size={18} color={theme.mute} />
          </Touch>
        </View>
      </View>

      {frame.alertFriction && (
        <Card variant="flat" style={{ borderWidth: 1, borderColor: theme.danger, backgroundColor: `${theme.danger}1A` }}>
          <Text style={[s.label, { color: theme.danger }]}>
            ⚠ FRICTION {frame.T_friction.toFixed(1)}h · seuil {frame.frictionLimitH.toFixed(1)}h · Priorité : réduire T_friction
          </Text>
        </Card>
      )}
      {frame.alertCet && (
        <Card variant="flat" style={{ borderWidth: 1, borderColor: theme.statusWarn, backgroundColor: `${theme.statusWarn}1A` }}>
          <Text style={[s.label, { color: theme.statusWarn }]}>
            ⚠ C_ET {cetPct} · {frame.completed}/{frame.planned} intentions tenues · alerte sous 70%
          </Text>
        </Card>
      )}

      <Card variant="flat">
        <Heading level={4} mono subtitle={`Cochées / planifiées · ${frame.completed}/${frame.planned} · Cible > 86.6%`}>
          C_ET · TENUE DES INTENTIONS
        </Heading>
        <View style={{ marginTop: Sp[4] }}>
          {frame.Cet === null ? (
            <Text style={[s.labelXs, { color: theme.mute }]}>Aucune tâche planifiée sur la période.</Text>
          ) : (
            <CetGauge value={frame.Cet} />
          )}
        </View>
      </Card>

      <Card variant="flat">
        <Heading level={4} mono subtitle={`Répartition · ${Math.round(frame.periodHours)}h · non classé ${frame.nonClasseH.toFixed(1)}h`}>RATIO TEMPOREL</Heading>
        <View style={{ marginTop: Sp[4] }}>
          <CategoryDonut slices={slices} />
        </View>
        <View style={s.grid2}>
          <View style={s.gridCell}>
            <InstrumentCard label="T SOMATIQUE" value={frame.T_somatique.toFixed(1)} unit={unitLabel} status="mute" delta={`dont sommeil ${frame.sommeilH.toFixed(1)}h`} index={1} />
          </View>
          <View style={s.gridCell}>
            <InstrumentCard label="T PRODUCTION" value={frame.T_production.toFixed(1)} unit={unitLabel} status={productionStatus(frame.T_production)} index={2} />
          </View>
          <View style={s.gridCell}>
            <InstrumentCard label="T FRICTION" value={frame.T_friction.toFixed(1)} unit={unitLabel} status={frictionStatus(frame.T_friction, frame.frictionLimitH)} delta={`cible ≤ ${frame.frictionLimitH.toFixed(1)}h`} index={3} />
          </View>
          <View style={s.gridCell}>
            <InstrumentCard label="T SLACK" value={frame.T_slack.toFixed(1)} unit={unitLabel} status={slackStatus(frame.T_slack)} index={4} />
          </View>
        </View>
        {/* Deep Work réel / nominal (J7) : heures cochées / heures planifiées */}
        <View style={{ marginTop: Sp[3] }}>
          <InstrumentCard
            label="DEEP WORK · RÉEL / NOMINAL"
            value={deepRatio === null ? '—' : `${Math.round(deepRatio * 100)}%`}
            status={deepRatio === null ? 'mute' : deepRatio >= CET_TARGET ? 'ok' : deepRatio >= CET_ALERT ? 'warn' : 'error'}
            delta={`${(frame.deepWorkDoneH ?? 0).toFixed(1)}h faites / ${(frame.deepWorkPlannedH ?? 0).toFixed(1)}h planifiées`}
            index={5}
          />
        </View>
      </Card>

      {granularity === 'week' && weeks.length > 0 && (
        <Card variant="flat">
          <Heading level={4} mono subtitle="C_et par semaine · ligne = cible 86.6% · F = friction">4 SEMAINES GLISSANTES</Heading>
          <View style={{ marginTop: Sp[4] }}>
            <WeeksTrend weeks={weeks} />
          </View>
        </Card>
      )}

      <Card variant="flat">
        <View style={s.rowBetween}>
          <Text style={[s.labelXs, { color: theme.mute }]}>Part hors friction</Text>
          <Text style={[s.bigNum, { color: theme.title }]}>{horsFrictionPct}</Text>
        </View>
        <View style={[s.rowBetween, { marginTop: Sp[2] }]}>
          <Text style={[s.labelXs, { color: theme.mute }]}>C_et</Text>
          <Text style={[s.bigNum, { color: cetColor }]}>{cetPct}</Text>
        </View>
        <Text style={[s.labelXs, { color: theme.mute, marginTop: Sp[2] }]}>
          T_éveil {frame.T_eveil.toFixed(0)}h · {frame.from} — {frame.to}
        </Text>
        {granularity === 'week' && (
          <Touch onPress={() => void onRecompute()} disabled={recomputing} style={[s.recomputeBtn, { borderColor: Clr.white10 }]}>
            <RefreshCw size={14} color={theme.mute} />
            <Text style={[s.labelXs, { color: theme.mute }]}>{recomputing ? 'CALCUL…' : 'RECALCULER LA SEMAINE'}</Text>
          </Touch>
        )}
      </Card>
    </View>
  );
}

function getStatusColorMap(t: Pick<AwanTheme, 'statusOk' | 'statusWarn' | 'danger' | 'statusSpirit' | 'mute'>): Record<StatusVariant, string> {
  return { ok: t.statusOk, warn: t.statusWarn, error: t.danger, spirit: t.statusSpirit, mute: t.mute };
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: Sp[16] },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: Sp[4], marginTop: Sp[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Sp[1] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: Sp[3], marginTop: Sp[4] },
  gridCell: { width: '47%' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: FontMono, fontSize: Fs.md, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  labelXs: { fontFamily: FontMono, fontSize: Fs.xs, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02 },
  bigNum: { fontFamily: FontMono, fontSize: Fs.t20, fontWeight: Fw.display, letterSpacing: Ls.tight },
  granularityRow: { flexDirection: 'row', gap: Sp[1.5] },
  granularityBtn: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  navRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, height: 44 },
  navArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  recomputeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Sp[2], borderWidth: 1, height: 40, marginTop: Sp[4] },
});
