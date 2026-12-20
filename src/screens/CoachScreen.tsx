import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useTheme, type AwanTheme } from '../hooks/useTheme';
import { Activity, AlertOctagon, AlertTriangle, CalendarClock, CheckCircle2, Info, Zap, type LucideIcon } from 'lucide-react-native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Touch } from '../components/ui/Touch';
import { useCoach, getCoachPromise } from '../hooks/useCoach';
import type { SystemDiagnosis } from '../modules/coach/systemDiagnosis';
import { isoWeekStart } from '../modules/time/timeFrame';
import { WeeklyTimeService } from '../services/weeklyTimeService';
import type { WeekTimeSummaryLatest } from '../data/schemas/time/weekTime';
import { eventBus } from '../data/events/bus';
import { ds } from '../utils/storage';
import { ConativeService, CONATIVE_WINDOW_DAYS, type ConativeSummary } from '../services/conativeService';
import { CET_ALERT, CET_TARGET } from '../modules/time/timeFrame';
import { DEPLETION_ALERT } from '../modules/conative/conative';
import { getAdviceText } from '../constants/coachAdvice';
import type { AssessmentLatest, Advice, RuleResult } from '../data/schemas/coach/assessment';
import type { ForecastLatest } from '../data/schemas/coach/forecast';
import type { Domain, Severity } from '../data/schemas/coach/rule';
import type { NavProps } from '../types/nav';
import { FontSans, FontMono } from '../constants/typography';
import { Fs, Fw, T, Clr, Sp } from '../theme/tokens';

type TabKey = 'sport' | 'nutrition' | 'anthropo' | 'cross';

interface TabDef { key: TabKey; label: string; domain: Domain; }

const TABS: TabDef[] = [
  { key: 'sport',     label: 'SPORT',     domain: 'sport' },
  { key: 'nutrition', label: 'NUTRITION', domain: 'nutrition' },
  { key: 'anthropo',  label: 'CORPS',     domain: 'anthropo' },
  { key: 'cross',     label: 'CROSS',     domain: 'cross' },
];

interface SeverityStyle {
  Icon: LucideIcon;
  color: string;
}

function getSeverityStyles(t: Pick<AwanTheme, 'selected' | 'statusOk' | 'statusWarn'>): Record<Severity, SeverityStyle> {
  return {
    info:  { Icon: Info,          color: t.selected },
    good:  { Icon: CheckCircle2,  color: t.statusOk },
    warn:  { Icon: AlertTriangle, color: t.statusWarn },
    alert: { Icon: AlertOctagon,  color: Clr.alert },
  };
}

/**
 * Diagnostic synthétique (J4) : mesures de la semaine passée, cause retenue
 * (règle système la plus prioritaire déclenchée) et propositions.
 */
function DiagnosisCard({ diagnosis }: { diagnosis: SystemDiagnosis }) {
  const theme = useTheme();
  const color = diagnosis.cause ? theme.danger : theme.statusOk;
  const facts = diagnosis.facts.length > 0
    ? `Semaine passée : ${diagnosis.facts.join(', ')}.`
    : 'Pas encore de données système (bilan hebdo, sommeil, séances, prières).';
  return (
    <View style={[s.card, { borderColor: `${color}33`, backgroundColor: `${color}0D`, marginBottom: Sp[6] }]}>
      <View style={{ paddingTop: Sp[0.5] }}><Activity size={20} color={color} /></View>
      <View style={{ flex: 1, gap: Sp[1] }}>
        <Text style={[T.label, { color }]}>DIAGNOSTIC SYSTÈME</Text>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, fontWeight: Fw.body, color: theme.text, lineHeight: Math.round(Fs.sm * 1.6) }}>{facts}</Text>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, lineHeight: Math.round(Fs.body * 1.35) }}>
          {diagnosis.cause ? `Cause : ${diagnosis.cause}.` : 'Aucune dérive système détectée.'}
        </Text>
        {diagnosis.proposals.length > 0 && (
          <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, fontWeight: Fw.body, color: theme.text, lineHeight: Math.round(Fs.sm * 1.6) }}>
            {`Proposition : ${diagnosis.proposals.join(' ; ')}.`}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Conatif (J8) : C_et par domaine, latence à l'effort, fatigue décisionnelle. */
function ConativeCard({ summary }: { summary: ConativeSummary }) {
  const theme = useTheme();
  const tone = (cet: number) => (cet >= CET_TARGET ? theme.statusOk : cet >= CET_ALERT ? theme.statusWarn : theme.danger);
  const lat = summary.latency;
  const latLabel = lat.medianH === null ? 'pas encore mesurée'
    : lat.medianH < 24 ? `${lat.medianH.toFixed(1).replace('.', ',')} h` : `${(lat.medianH / 24).toFixed(1).replace('.', ',')} j`;
  const chk = summary.lastCheckin;
  const line = { fontFamily: FontSans, fontSize: Fs.sm, fontWeight: Fw.body, color: theme.text, lineHeight: Math.round(Fs.sm * 1.6) };
  return (
    <View style={[s.card, { borderColor: Clr.white10, backgroundColor: theme.surface, marginBottom: Sp[6] }]}>
      <View style={{ paddingTop: Sp[0.5] }}><CalendarClock size={20} color={theme.selected} /></View>
      <View style={{ flex: 1, gap: Sp[1] }}>
        <Text style={[T.label, { color: theme.selected }]}>{`VOULOIR / FAIRE · ${CONATIVE_WINDOW_DAYS} J`}</Text>
        {summary.byDomain.length === 0 ? (
          <Text style={line}>Aucune tâche planifiée sur la période.</Text>
        ) : summary.byDomain.map((d) => (
          <View key={d.domain} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Sp[3] }}>
            <Text style={line}>{d.domain.toUpperCase()}</Text>
            <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display, color: tone(d.cet) }}>
              {`${Math.round(d.cet * 100)} % · ${d.completed}/${d.planned}`}
            </Text>
          </View>
        ))}
        <Text style={line}>{`Latence à l'effort (création → fait, médiane) : ${latLabel}${lat.n > 0 ? ` sur ${lat.n} tâche${lat.n > 1 ? 's' : ''}` : ''}.`}</Text>
        <Text style={[line, chk && chk.score >= DEPLETION_ALERT ? { color: theme.danger } : null]}>
          {chk ? `Fatigue décisionnelle (${chk.date}) : ${chk.score}/100.` : 'Fatigue décisionnelle : aucun relevé cette semaine (Journal).'}
        </Text>
      </View>
    </View>
  );
}

function AdviceCard({ advice, ruleResult }: { advice: Advice; ruleResult: RuleResult | undefined }) {
  const theme = useTheme();
  const sev = getSeverityStyles(theme)[advice.severity];
  const { Icon } = sev;
  const text = getAdviceText(advice.key);
  return (
    <View style={[s.card, { borderColor: `${sev.color}33`, backgroundColor: `${sev.color}0D` }]}>
      <View style={{ paddingTop: Sp[0.5] }}><Icon size={20} color={sev.color} /></View>
      <View style={{ flex: 1, gap: Sp[1] }}>
        <Text style={[T.label, { color: sev.color }]}>{advice.severity.toUpperCase()}</Text>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, lineHeight: Math.round(Fs.body * 1.35) }}>{text.title}</Text>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, fontWeight: Fw.body, color: theme.text, lineHeight: Math.round(Fs.sm * 1.6) }}>{text.advice}</Text>
        {ruleResult !== undefined && Number.isFinite(ruleResult.signalValue) && ruleResult.signalValue !== 0 && (
          <Text style={[s.mono, { color: theme.mute, marginTop: Sp[1] }]}>
            {'VALEUR MESURÉE · '}{Number.isInteger(ruleResult.signalValue) ? ruleResult.signalValue : ruleResult.signalValue.toFixed(2)}
          </Text>
        )}
      </View>
    </View>
  );
}

function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    const v = params[key];
    return v === undefined ? `{${key}}` : String(v);
  });
}

function horizonLabel(days: number): string {
  if (days <= 0) return 'AUJOURD\'HUI';
  if (days === 1) return 'DEMAIN';
  if (days < 7) return `J+${days}`;
  if (days < 30) return `S+${Math.round(days / 7)}`;
  return `M+${Math.round(days / 30)}`;
}

function ForecastCard({ forecast }: { forecast: ForecastLatest }) {
  const theme = useTheme();
  const sev = getSeverityStyles(theme)[forecast.severity];
  const text = getAdviceText(forecast.detailKey);
  const titleText = getAdviceText(forecast.titleKey);
  const interpolated = interpolate(text.advice, { ...forecast.params, targetDate: forecast.targetDate });
  return (
    <View style={[s.card, { borderColor: `${sev.color}33`, backgroundColor: `${sev.color}0D` }]}>
      <View style={{ paddingTop: Sp[0.5] }}><CalendarClock size={20} color={sev.color} /></View>
      <View style={{ flex: 1, gap: Sp[1] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
          <Text style={[T.label, { color: sev.color }]}>{horizonLabel(forecast.horizonDays)}</Text>
          <Text style={[T.label, { color: theme.mute }]}>·</Text>
          <Text style={[s.mono, { color: theme.mute }]}>{forecast.targetDate}</Text>
        </View>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, lineHeight: Math.round(Fs.body * 1.35) }}>{titleText.title}</Text>
        <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, fontWeight: Fw.body, color: theme.text, lineHeight: Math.round(Fs.sm * 1.6) }}>{interpolated}</Text>
        <Text style={[s.mono, { color: theme.mute, marginTop: Sp[1] }]}>{'CONFIANCE · '}{Math.round(forecast.confidence * 100)}%</Text>
      </View>
    </View>
  );
}

function EmptyState({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View style={[s.emptyState, { borderColor: theme.borderSoft, backgroundColor: theme.surface }]}>
      <Info size={24} color={theme.mute} />
      <Text style={[T.label, { color: theme.mute, textAlign: 'center' }]}>{message}</Text>
    </View>
  );
}

export default function CoachScreen(_props: NavProps): React.ReactElement {
  const theme = useTheme();
  const today = ds(new Date());
  const { assessments, loading, error, runAll } = useCoach(today, { runDirty: true });
  const [activeTab, setActiveTab] = useState<TabKey>('sport');
  const [week, setWeek] = useState<WeekTimeSummaryLatest | null>(null);
  const [diagnosis, setDiagnosis] = useState<SystemDiagnosis | null>(null);
  const [conative, setConative] = useState<ConativeSummary | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      ConativeService.summary(today)
        .then((c) => { if (active) setConative(c); })
        .catch((err) => console.error('[CoachScreen] conative failed:', err));
    };
    load();
    const offs = [eventBus.on('task.modified', load), eventBus.on('conative.checkin', load)];
    return () => { active = false; for (const off of offs) off(); };
  }, [today]);

  // Diagnostic système (J4) : la semaine passée doit être bilantée (persistée)
  // pour que les règles système la lisent ; relu après chaque évaluation.
  useEffect(() => {
    let active = true;
    const [y, m, d] = isoWeekStart(today).split('-').map(Number);
    const lastWeek = ds(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) - 7));
    WeeklyTimeService.getWeek(lastWeek)
      .then(() => getCoachPromise())
      .then((coach) => coach.systemDiagnosis(today))
      .then((dg) => { if (active) setDiagnosis(dg); })
      .catch((err) => console.error('[CoachScreen] system diagnosis failed:', err));
    return () => { active = false; };
  }, [today, assessments]);

  // Alerte système (J2) : bilan temporel persisté de la semaine courante.
  useEffect(() => {
    let active = true;
    const load = () => {
      WeeklyTimeService.getWeek(today)
        .then((w) => { if (active) setWeek(w); })
        .catch((err) => console.error('[CoachScreen] week summary failed:', err));
    };
    load();
    const offs = [eventBus.on('week.summarized', load), eventBus.on('week.invalidated', load)];
    return () => { active = false; for (const off of offs) off(); };
  }, [today]);

  const filtered: AssessmentLatest[] = useMemo(
    () => assessments.filter((a) => a.domain === activeTab),
    [assessments, activeTab],
  );

  const hasAny = assessments.length > 0;

  return (
    <ScrollView
      style={{ flex: 1, width: '100%', backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[25] }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader tag="SYSTÈME · COACH" title="CONSEILLER IA" />

      {diagnosis !== null && <DiagnosisCard diagnosis={diagnosis} />}
      {conative !== null && <ConativeCard summary={conative} />}

      <Touch onPress={() => void runAll(today)} disabled={loading} style={{ marginBottom: error ? 8 : 24 }}>
        <View style={[s.analyzeBtn, { borderColor: `${theme.selected}4D`, backgroundColor: `${theme.selected}0D`, opacity: loading ? 0.5 : 1 }]}>
          <Zap size={16} color={theme.selected} />
          <Text style={[s.mono, { color: theme.selected }]}>{loading ? 'ANALYSE EN COURS…' : 'ANALYSER'}</Text>
        </View>
      </Touch>
      {error !== null && (
        <View style={[s.errorBanner, { borderColor: `${Clr.alert}33`, backgroundColor: `${Clr.alert}0D`, marginBottom: Sp[6] }]}>
          <AlertOctagon size={14} color={Clr.alert} />
          <Text style={[s.mono, { color: Clr.alert, flex: 1 }]} numberOfLines={2}>{error}</Text>
        </View>
      )}

      {week?.alertFriction && (
        <View style={[s.errorBanner, { borderColor: `${theme.danger}33`, backgroundColor: `${theme.danger}0D`, marginBottom: Sp[4] }]}>
          <AlertOctagon size={14} color={theme.danger} />
          <Text style={[s.mono, { color: theme.danger, flex: 1 }]}>
            SYSTÈME · FRICTION {week.T_friction.toFixed(1)}H CETTE SEMAINE · CIBLE &lt; 15H
          </Text>
        </View>
      )}
      {week?.alertCet && week.Cet !== null && (
        <View style={[s.errorBanner, { borderColor: `${theme.statusWarn}33`, backgroundColor: `${theme.statusWarn}0D`, marginBottom: Sp[4] }]}>
          <AlertTriangle size={14} color={theme.statusWarn} />
          <Text style={[s.mono, { color: theme.statusWarn, flex: 1 }]}>
            SYSTÈME · C_ET {Math.round(week.Cet * 100)}% · {week.completed}/{week.planned} INTENTIONS TENUES · ALERTE &lt; 70%
          </Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: Sp[2], marginBottom: Sp[4] }}>
        {TABS.map(tab => {
          const active = tab.key === activeTab;
          return (
            <Touch key={tab.key} onPress={() => setActiveTab(tab.key)} style={{ flex: 1 }}>
              <View style={[s.tab, { borderColor: active ? `${theme.selected}66` : theme.borderSoft, backgroundColor: active ? `${theme.selected}1A` : theme.surfaceDim }]}>
                <Text style={[T.label, { color: active ? theme.selected : theme.mute }]}>{tab.label}</Text>
              </View>
            </Touch>
          );
        })}
      </View>

      {hasAny && filtered.length > 0 && (() => {
        const allForecasts = filtered.flatMap(a => a.forecasts ?? []);
        if (allForecasts.length === 0) return null;
        const sorted = allForecasts.slice().sort((a, b) => a.horizonDays - b.horizonDays);
        return (
          <View style={{ marginBottom: Sp[6] }}>
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[3] }]}>À VENIR — PROJECTIONS COACH</Text>
            <View style={{ gap: Sp[3] }}>
              {sorted.map(f => <ForecastCard key={f.id} forecast={f} />)}
            </View>
          </View>
        );
      })()}

      <View style={{ gap: Sp[3] }}>
        {hasAny && filtered.length > 0 && (() => {
          const anyAdvice = filtered.some(a => a.advices.length > 0);
          return anyAdvice ? (
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>{"AUJOURD'HUI"}</Text>
          ) : null;
        })()}
        {!hasAny ? (
          <EmptyState message="Aucune analyse — Appuie sur ANALYSER" />
        ) : filtered.length === 0 ? (
          <EmptyState message="Aucun signal dans ce domaine pour aujourd'hui" />
        ) : (
          filtered.map((assessment) => {
            const triggeredAdvices = assessment.advices;
            if (triggeredAdvices.length === 0) {
              return (
                <View key={assessment.id} style={[s.card, { borderColor: `${theme.statusOk}33`, backgroundColor: `${theme.statusOk}0D` }]}>
                  <CheckCircle2 size={20} color={theme.statusOk} />
                  <View style={{ flex: 1 }}>
                    <Text style={[T.label, { color: theme.statusOk }]}>{'RAS · '}{assessment.domain.toUpperCase()}</Text>
                    <Text style={{ fontFamily: FontSans, fontSize: Fs.body, color: theme.title, marginTop: Sp[1] }}>Aucune anomalie détectée.</Text>
                  </View>
                </View>
              );
            }
            return triggeredAdvices.map((advice) => {
              const rr = assessment.ruleResults.find((r) => r.ruleId === advice.ruleId);
              return (
                <AdviceCard
                  key={`${assessment.id}.${advice.ruleId}`}
                  advice={advice}
                  ruleResult={rr}
                />
              );
            });
          })
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', gap: Sp[3], padding: Sp[4], borderWidth: 1 },
  analyzeBtn: { borderWidth: 1, padding: Sp[4], flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Sp[2] },
  tab: { borderWidth: 1, padding: Sp[2], alignItems: 'center' },
  emptyState: { borderWidth: 1, padding: Sp[6], alignItems: 'center', gap: Sp[2] },
  mono: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: Sp[2], padding: Sp[2.5], borderWidth: 1 },
});
