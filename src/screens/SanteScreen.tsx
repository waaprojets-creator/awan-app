import { addDaysIso } from '@/utils/date';
import React, { useMemo } from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import Svg, { Ellipse, Rect, Path } from 'react-native-svg';
import { useTheme, type AwanTheme } from '../hooks/useTheme';
import { ChevronRight, Activity, Utensils, Ruler, Brain, Moon } from 'lucide-react-native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Card } from '../components/ui/Card';
import { Touch } from '../components/ui/Touch';
import { useWorkoutStore } from '../hooks/useWorkoutStore';
import { useMealStore } from '../hooks/useMealStore';
import { useMeasurementStore } from '../hooks/useMeasurementStore';
import { useWeightStore } from '../hooks/useWeightStore';
import { useSleepStore } from '../hooks/useSleepStore';
import { useCoach } from '../hooks/useCoach';
import { ds } from '../utils/storage';
import { sessionsThisWeek } from '../hooks/useAwanScore';
import { getAdviceText } from '../constants/coachAdvice';
import { DEFAULT_KCAL_TARGET } from '../constants/app';
import { NutritionProfileService } from '../services/nutritionProfileService';
import { Fs, Fw, Clr, Sp, Ls } from '../theme/tokens';
import { FontMono } from '../constants/typography';
import type { Severity } from '../data/schemas/coach/rule';
import type { Advice } from '../data/schemas/coach/assessment';

const SvgEllipse_ = Ellipse as any;
const SvgRect_ = Rect as any;
const SvgPath_ = Path as any;

function BodySilhouette() {
  const theme = useTheme();
  const s = theme.mute;
  return (
    <Svg width={48} height={96} viewBox="0 0 48 96">
      <SvgEllipse_ cx="24" cy="9" rx="7" ry="8" stroke={s} strokeWidth="1" opacity="0.45"/>
      <SvgRect_ x="21" y="16" width="6" height="4" rx="1" stroke={s} strokeWidth="0.8" opacity="0.35"/>
      <SvgPath_ d="M 10 22 Q 18 18 24 19 Q 30 18 38 22 L 37 50 Q 30 54 24 54 Q 18 54 11 50 Z" stroke={s} strokeWidth="1" fill="none" opacity="0.4"/>
      <SvgPath_ d="M 10 22 L 3 44 L 6 46 L 13 24" stroke={s} strokeWidth="0.8" opacity="0.35" strokeLinejoin="round"/>
      <SvgPath_ d="M 38 22 L 45 44 L 42 46 L 35 24" stroke={s} strokeWidth="0.8" opacity="0.35" strokeLinejoin="round"/>
      <SvgPath_ d="M 17 54 L 15 82 L 19 82 L 22 54" stroke={s} strokeWidth="0.9" opacity="0.4"/>
      <SvgPath_ d="M 31 54 L 33 82 L 29 82 L 26 54" stroke={s} strokeWidth="0.9" opacity="0.4"/>
    </Svg>
  );
}

function getCoachColor(t: Pick<AwanTheme, 'selected' | 'statusOk' | 'statusWarn' | 'danger'>): Record<Severity, string> {
  return { info: t.selected, good: t.statusOk, warn: t.statusWarn, alert: t.danger };
}

export default function SanteScreen({ navigate }: any) {
  const theme = useTheme();
  const COACH_COLOR = getCoachColor(theme);
  const today = ds(new Date());
  const workoutStore = useWorkoutStore();
  const mealStore = useMealStore(today);
  const measureStore = useMeasurementStore();
  const weightStore = useWeightStore();
  const sleepStore = useSleepStore();
  const { assessments: coachAssessments } = useCoach(today);

  const KCAL_TARGET = useMemo(() => {
    return NutritionProfileService.getCached()?.targetKcal ?? DEFAULT_KCAL_TARGET;
  }, []);

  const sessCount = sessionsThisWeek(workoutStore.sessions as Array<{ date?: string; startTime?: number }>);

  // Tendance sport : sessions cette semaine vs semaine précédente
  const sessCountPrevWeek = useMemo(() => {
    const now = Date.now();
    const twoWeeksAgo = now - 14 * 24 * 60 * 60 * 1000;
    const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;
    return (workoutStore.sessions as Array<{ startTime?: number }>)
      .filter(s => { const t = s.startTime ?? 0; return t >= twoWeeksAgo && t < oneWeekAgo; }).length;
  }, [workoutStore.sessions]);
  const sportDelta = sessCount - sessCountPrevWeek;

  const lastSession = useMemo(() =>
    [...(workoutStore.sessions as Array<{ startTime?: number }>)]
      .sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0],
    [workoutStore.sessions]);

  const daysSince = lastSession?.startTime
    ? Math.floor((Date.now() - (lastSession.startTime as number)) / 86_400_000)
    : null;

  const kcal = mealStore.totals.kcal;
  const kcalPct = Math.min(100, Math.round((kcal / KCAL_TARGET) * 100));

  const latestMeasure = measureStore.history
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);

  // Tendance poids : delta 7 jours
  const weightDelta = useMemo(() => {
    const sorted = weightStore.entries.slice().sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length < 2) return null;
    const last = sorted.at(-1)!;
    const sevenStr = addDaysIso(last.date, -7);
    const baseline = [...sorted].reverse().find(e => e.date <= sevenStr);
    if (!baseline || last.weight == null || baseline.weight == null) return null;
    return last.weight - baseline.weight;
  }, [weightStore.entries]);

  const topAdvice = useMemo<Advice | null>(() => {
    const order: Record<Severity, number> = { alert: 0, warn: 1, good: 2, info: 3 };
    const all: Advice[] = coachAssessments.flatMap((a) => a.advices);
    if (all.length === 0) return null;
    return [...all].sort((a, b) => order[a.severity] - order[b.severity])[0] ?? null;
  }, [coachAssessments]);

  return (
    <ScrollView
      style={{ flex: 1, width: '100%', maxWidth: '100%', backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[25] }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader tag="SANTÉ" title="SANTÉ" />

      {/* SPORT */}
      <Touch onPress={() => navigate('Sport')} style={{ marginBottom: Sp[4] }}>
        <Card variant="flat">
          <View style={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.iconWrapper}>
                  <Activity size={15} color={theme.selected} />
                </View>
                <Text style={[styles.sectionLabel, { color: theme.selected }]}>SPORT</Text>
              </View>
              <ChevronRight size={16} color={theme.mute} />
            </View>
            <View style={styles.statsRow}>
              <View>
                <Text style={[styles.smallLabel, { color: theme.mute }]}>SÉANCES / SEM</Text>
                <View style={styles.valueWithDelta}>
                  <Text style={[styles.bigNumber, { color: theme.title }]}>{sessCount}</Text>
                  {sportDelta !== 0 && (
                    <Text style={[styles.deltaText, { color: sportDelta > 0 ? theme.statusOk : theme.danger }]}>
                      {sportDelta > 0 ? '▲' : '▼'} {Math.abs(sportDelta)} vs S-1
                    </Text>
                  )}
                </View>
              </View>
              {daysSince !== null && (
                <View>
                  <Text style={[styles.smallLabel, { color: theme.mute }]}>DERNIÈRE SÉANCE</Text>
                  <Text style={[styles.bigNumber, { color: theme.title }]}>
                    {daysSince === 0 ? "AUJOURD'HUI" : `J-${daysSince}`}
                  </Text>
                </View>
              )}
            </View>
            {sessCount > 0 && (
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { backgroundColor: theme.selected, width: `${Math.min(100, sessCount * 25)}%` }]} />
              </View>
            )}
          </View>
        </Card>
      </Touch>

      {/* NUTRITION */}
      <Touch onPress={() => navigate('Nutrition')} style={{ marginBottom: Sp[4] }}>
        <Card variant="flat">
          <View style={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.iconWrapper}>
                  <Utensils size={15} color={theme.selected} />
                </View>
                <Text style={[styles.sectionLabel, { color: theme.selected }]}>NUTRITION</Text>
              </View>
              <ChevronRight size={16} color={theme.mute} />
            </View>
            <View style={styles.nutritionRow}>
              <View>
                <Text style={[styles.smallLabel, { color: theme.mute }]}>KCAL</Text>
                <Text style={[styles.bigNumber, { color: theme.title }]}>
                  {kcal}<Text style={{ fontSize: Fs.sm, marginLeft: Sp[1], opacity: 0.5, color: theme.selected }}>/{KCAL_TARGET}</Text>
                </Text>
              </View>
              {(['p', 'c', 'f'] as const).map(m => (
                <View key={m}>
                  <Text style={[styles.smallLabel, { color: theme.mute }]}>
                    {m === 'p' ? 'PROT' : m === 'c' ? 'GLUC' : 'LIP'}
                  </Text>
                  <Text style={[styles.medNumber, { color: theme.title }]}>
                    {mealStore.totals[m]}<Text style={{ fontSize: Fs.md, marginLeft: Sp[0.5], opacity: 0.5, color: theme.selected }}>g</Text>
                  </Text>
                </View>
              ))}
            </View>
            {kcal > 0 && (
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { backgroundColor: (kcalPct >= 90 && kcalPct <= 110) ? theme.statusOk : theme.selected, width: `${kcalPct}%` }]} />
              </View>
            )}
          </View>
        </Card>
      </Touch>

      {/* MENSURATION */}
      <Touch onPress={() => navigate('Mensuration')} style={{ marginBottom: Sp[4] }}>
        <Card variant="flat">
          <View style={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.iconWrapper}>
                  <Ruler size={15} color={theme.selected} />
                </View>
                <Text style={[styles.sectionLabel, { color: theme.selected }]}>MENSURATION</Text>
              </View>
              <ChevronRight size={16} color={theme.mute} />
            </View>
            <View style={styles.mensuRow}>
              <BodySilhouette />
              <View style={styles.mensuDetails}>
                {latestMeasure ? (
                  <>
                    <View>
                      <Text style={[styles.smallLabel, { color: theme.mute }]}>POIDS</Text>
                      <View style={styles.valueWithDelta}>
                        <Text style={[styles.medNumber, { color: theme.title }]}>
                          {weightStore.entries.filter(e => e.date <= (latestMeasure?.date ?? '')).sort((a,b)=>b.date.localeCompare(a.date))[0]?.weight ?? '—'}
                          <Text style={{ fontSize: Fs.xs, marginLeft: Sp[1], color: theme.selected }}>kg</Text>
                        </Text>
                        {weightDelta !== null && (
                          <Text style={[styles.deltaText, { color: weightDelta < 0 ? theme.statusOk : weightDelta > 0 ? theme.statusWarn : theme.mute }]}>
                            {weightDelta > 0 ? '▲' : weightDelta < 0 ? '▼' : '–'} {Math.abs(weightDelta).toFixed(1)} kg/sem
                          </Text>
                        )}
                      </View>
                    </View>
                    {(latestMeasure.body_fat_pct ?? 0) > 0 && (
                      <View>
                        <Text style={[styles.smallLabel, { color: theme.mute }]}>MASSE GRASSE</Text>
                        <Text style={[styles.medNumber, { color: theme.title }]}>
                          {latestMeasure.body_fat_pct!.toFixed(1)}<Text style={{ fontSize: Fs.xs, marginLeft: Sp[1], color: theme.selected }}>%</Text>
                        </Text>
                      </View>
                    )}
                    {(weightStore.entries.find(e => e.bpm_rest != null)?.bpm_rest ?? 0) > 0 && (
                      <View>
                        <Text style={[styles.smallLabel, { color: theme.mute }]}>BPM REPOS</Text>
                        <Text style={[styles.medNumber, { color: theme.title }]}>{weightStore.entries.find(e => e.bpm_rest != null)?.bpm_rest}</Text>
                      </View>
                    )}
                  </>
                ) : (
                  <Text style={[styles.emptyLabel, { color: theme.mute }]}>Aucune mesure</Text>
                )}
              </View>
            </View>
          </View>
        </Card>
      </Touch>

      {/* SOMMEIL */}
      <Touch onPress={() => navigate('Sleep')} style={{ marginBottom: Sp[4] }}>
        <Card variant="flat">
          <View style={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.iconWrapper}>
                  <Moon size={15} color={theme.selected} />
                </View>
                <Text style={[styles.sectionLabel, { color: theme.selected }]}>SOMMEIL</Text>
              </View>
              <ChevronRight size={16} color={theme.mute} />
            </View>
            <View style={styles.statsRow}>
              <View style={styles.sleepCol}>
                <Text style={[styles.smallLabel, { color: theme.mute }]}>MOY. 7J</Text>
                <Text style={[styles.medNumber, { color: sleepStore.avgDurationH >= 7 ? theme.statusOk : sleepStore.avgDurationH >= 6 ? theme.statusWarn : sleepStore.avgDurationH > 0 ? theme.danger : theme.mute }]}>
                  {sleepStore.avgDurationH > 0 ? `${sleepStore.avgDurationH.toFixed(1)}h` : '—'}
                </Text>
                <Text style={[styles.sleepSubtitle, { color: theme.mute }]}>
                  {sleepStore.avgDurationH > 0
                    ? sleepStore.avgDurationH >= 7 ? 'objectif OMS atteint' : `${(7 - sleepStore.avgDurationH).toFixed(1)}h sous OMS`
                    : 'aucune donnée'}
                </Text>
              </View>
            </View>
          </View>
        </Card>
      </Touch>

      {/* COACH */}
      <Touch onPress={() => navigate('Coach')} style={{ marginBottom: Sp[4] }}>
        <Card variant="flat">
          <View style={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.iconWrapper}>
                  <Brain size={15} color={theme.selected} />
                </View>
                <Text style={[styles.sectionLabel, { color: theme.selected }]}>COACH</Text>
              </View>
              <ChevronRight size={16} color={theme.mute} />
            </View>
            {topAdvice ? (
              <View>
                <Text style={[styles.coachSeverity, { color: COACH_COLOR[topAdvice.severity] }]}>
                  {topAdvice.severity.toUpperCase()}
                </Text>
                <Text style={[styles.coachTitle, { color: theme.text }]}>{getAdviceText(topAdvice.key).title}</Text>
                <Text style={[styles.coachAdvice, { color: theme.text }]}>{getAdviceText(topAdvice.key).advice}</Text>
              </View>
            ) : (
              <Text style={[styles.emptyLabel, { color: theme.mute }]}>Analyse non effectuée</Text>
            )}
          </View>
        </Card>
      </Touch>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  cardInner: {
    padding: Sp[5],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Sp[4],
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Sp[3],
  },
  iconWrapper: {
    width: 32,
    height: 32,
    backgroundColor: Clr.gold10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Clr.gold20,
  },
  sectionLabel: {
    fontFamily: FontMono,
    fontSize: Fs.sm,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.sm_02,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Sp[8],
    alignItems: 'flex-end',
  },
  nutritionRow: {
    flexDirection: 'row',
    gap: Sp[6],
    flexWrap: 'wrap',
  },
  smallLabel: {
    fontFamily: FontMono,
    fontSize: Fs.xxs,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.xxs_02,
    marginBottom: Sp[1],
  },
  valueWithDelta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Sp[2],
  },
  bigNumber: {
    fontFamily: FontMono,
    fontSize: Fs.t30,
    fontWeight: Fw.display,
    letterSpacing: Ls.tn0_6,
  },
  medNumber: {
    fontFamily: FontMono,
    fontSize: Fs.t24,
    fontWeight: Fw.display,
    letterSpacing: Ls.neg,
  },
  deltaText: {
    fontFamily: FontMono,
    fontSize: Fs.sm,
    fontWeight: Fw.display,
  },
  progressTrack: {
    marginTop: Sp[3],
    height: 2,
    backgroundColor: Clr.white5,
    overflow: 'hidden',
  },
  progressFill: {
    height: 2,
  },
  mensuRow: {
    flexDirection: 'row',
    gap: Sp[6],
    alignItems: 'center',
  },
  mensuDetails: {
    flexDirection: 'column',
    gap: Sp[3],
    flex: 1,
  },
  sleepCol: {
    flexDirection: 'column',
  },
  sleepSubtitle: {
    fontSize: Fs.sm,
    marginTop: Sp[1],
  },
  emptyLabel: {
    fontFamily: FontMono,
    fontSize: Fs.md,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.xxs_02,
    opacity: 0.4,
  },
  coachSeverity: {
    fontFamily: FontMono,
    fontSize: Fs.sm,
    fontWeight: Fw.display,
    textTransform: 'uppercase',
    letterSpacing: Ls.sm_02,
    marginBottom: Sp[1],
  },
  coachTitle: {
    fontSize: Fs.body,
    fontWeight: Fw.value,
    marginBottom: Sp[0.5],
  },
  coachAdvice: {
    fontSize: Fs.xs,
    marginTop: Sp[0.5],
    lineHeight: 16,
    opacity: 0.7,
  },
});
