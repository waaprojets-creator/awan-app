import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, Alert, StyleSheet, TextInput as RNTextInput } from 'react-native';
import Svg, { Line, Text as SvgText, Polyline, Circle } from 'react-native-svg';
import { Moon, Trash2, AlarmClock, AlarmClockOff } from 'lucide-react-native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Touch } from '../components/ui/Touch';
import { Card } from '../components/ui/Card';
import { useSleepStore } from '../hooks/useSleepStore';
import { useSleepAlarmStore } from '../hooks/useSleepAlarmStore';
import { ds, dateId } from '../utils/storage';
import type { NavProps } from '../types/nav';
import type { SleepEntryLatest } from '../data/schemas/sleep/sleepEntry';
import { computeRecoveryScore } from '../modules/sleep/recovery';
import type { SleepAlarmLatest } from '../data/schemas/sleep/sleepAlarm';
import { useTheme, type AwanTheme } from '../hooks/useTheme';
import { FontMono, FontSans } from '../constants/typography';
import { Fs, Fw, T, Clr, Sp, Ls } from '../theme/tokens';

const SvgLine_ = Line as any;
const SvgText_ = SvgText as any;
const SvgPolyline_ = Polyline as any;
const SvgCircle_ = Circle as any;

const OMS_THRESHOLD_H = 7;

const QUALITY_LABELS: Record<number, string> = {
  1: 'Très mauvais', 2: 'Mauvais', 3: 'Moyen', 4: 'Bon', 5: 'Excellent',
};

type ThemeColors = Pick<AwanTheme, 'danger' | 'statusWarn' | 'statusOk'>;

function qualityColor(q: number, t: ThemeColors): string {
  if (q <= 2) return t.danger;
  if (q === 3) return t.statusWarn;
  return t.statusOk;
}

function durationColor(h: number, t: ThemeColors): string {
  if (h < 6) return t.danger;
  if (h < OMS_THRESHOLD_H) return t.statusWarn;
  return t.statusOk;
}

function formatDuration(h: number): string {
  const hours = Math.floor(h);
  const mins = Math.round((h - hours) * 60);
  return mins > 0 ? `${hours}h${String(mins).padStart(2, '0')}` : `${hours}h`;
}

function WeekChart({ entries }: { entries: SleepEntryLatest[] }) {
  const theme = useTheme();
  const W = 280; const H = 80; const PAD = 8;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  if (sorted.length < 2) return null;

  const maxH = Math.max(...sorted.map(e => e.durationH), OMS_THRESHOLD_H + 1);
  const toX = (i: number) => PAD + (i / (sorted.length - 1)) * (W - PAD * 2);
  const toY = (h: number) => H - PAD - (h / maxH) * (H - PAD * 2);

  const points = sorted.map((e, i) => `${toX(i)},${toY(e.durationH)}`).join(' ');
  const threshY = toY(OMS_THRESHOLD_H);

  return (
    <Svg width="100%" viewBox={`0 0 ${W} ${H}`} height={H}>
      <SvgLine_ x1={PAD} y1={threshY} x2={W - PAD} y2={threshY} stroke={theme.mute} strokeWidth="0.5" strokeDasharray="3,3" />
      <SvgText_ x={W - PAD} y={threshY - 3} textAnchor="end" fontSize={Fs.xs} fill={theme.mute} fontFamily={FontMono}>7h OMS</SvgText_>
      <SvgPolyline_ points={points} fill="none" stroke={theme.selected} strokeWidth="1.5" strokeLinejoin="round" />
      {sorted.map((e, i) => (
        <SvgCircle_ key={e.id} cx={toX(i)} cy={toY(e.durationH)} r="3" fill={durationColor(e.durationH, theme)} />
      ))}
    </Svg>
  );
}

function tomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return ds(d);
}

// Choix proposés (J5). Réveils : la dernière valeur vaut « 4 ou plus » (score nul dès 4).
const LATENCY_OPTIONS = [5, 15, 30, 45, 60] as const;
const WAKE_OPTIONS = [0, 1, 2, 3, 4] as const;
const DEPTH_OPTIONS = [0, 2, 4, 6, 8, 10] as const;

function recoveryColor(score: number, theme: AwanTheme): string {
  return score >= 70 ? theme.statusOk : score >= 50 ? theme.statusWarn : theme.danger;
}

/** Rangée de choix exclusifs ; toucher la valeur active la désélectionne (non renseigné). */
function ChipRow({ label, options, value, onChange, format }: {
  label: string;
  options: readonly number[];
  value: number | null;
  onChange: (v: number | null) => void;
  format: (v: number) => string;
}) {
  const theme = useTheme();
  return (
    <View style={{ marginBottom: Sp[4] }}>
      <Text style={[T.label, { color: theme.mute, marginBottom: Sp[2] }]}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: Sp[1] }}>
        {options.map((o) => {
          const active = value === o;
          return (
            <Touch key={o} onPress={() => onChange(active ? null : o)} style={{ flex: 1 }}>
              <View style={[s.chip, { borderColor: active ? theme.selected : Clr.white10, backgroundColor: active ? `${theme.selected}1A` : Clr.white5 }]}>
                <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, color: active ? theme.selected : theme.mute }}>{format(o)}</Text>
              </View>
            </Touch>
          );
        })}
      </View>
    </View>
  );
}

export default function SleepScreen(_props: NavProps): React.ReactElement {
  const theme = useTheme();
  const today = ds(new Date());
  const tomorrow = tomorrowDate();
  const store = useSleepStore();
  const alarmStore = useSleepAlarmStore(tomorrow);

  const todayEntry = useMemo(
    () => store.entries.find(e => e.date === today) ?? null,
    [store.entries, today],
  );

  const [hours, setHours]       = useState<number>(todayEntry?.durationH ? Math.floor(todayEntry.durationH) : 7);
  const [mins, setMins]         = useState<number>(todayEntry?.durationH ? Math.round((todayEntry.durationH % 1) * 60) : 0);
  const [quality, setQuality]   = useState<number>(todayEntry?.quality ?? 3);
  const [bedtime, setBedtime]   = useState<string>(todayEntry?.bedtime ?? '');
  const [wakeTime, setWakeTime] = useState<string>(todayEntry?.wakeTime ?? '');
  const [saving, setSaving]     = useState(false);
  // Sommeil profond (J5) : null = non renseigné.
  const [latencyMin, setLatencyMin] = useState<number | null>(todayEntry?.latencyMin ?? null);
  const [wakeCount, setWakeCount]   = useState<number | null>(todayEntry?.wakeCount ?? null);
  const [depthScore, setDepthScore] = useState<number | null>(todayEntry?.depthScore ?? null);

  // Alarm state
  const [alarmTime, setAlarmTime] = useState('06:30');
  const [alarmLabel, setAlarmLabel] = useState('');

  const handleAddAlarm = async () => {
    if (!/^\d{2}:\d{2}$/.test(alarmTime)) return;
    const alarm: SleepAlarmLatest = {
      v: 1,
      id: dateId(tomorrow),
      date: tomorrow,
      timeHHMM: alarmTime,
      label: alarmLabel.trim() || undefined,
      enabled: true,
      timestamp: Date.now(),
    };
    await alarmStore.save(alarm);
    setAlarmLabel('');
  };

  const handleDeleteAlarm = (alarm: SleepAlarmLatest) => {
    Alert.alert('Supprimer le réveil ?', `${alarm.timeHHMM}${alarm.label ? ` — ${alarm.label}` : ''}`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => void alarmStore.remove(alarm) },
    ]);
  };

  const durationH = hours + mins / 60;
  const recoveryScore = computeRecoveryScore({ durationH, latencyMin, wakeCount, depthScore });

  const last7 = useMemo(
    () => store.entries.filter(e => {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 7);
      return e.date >= ds(cutoff);
    }),
    [store.entries],
  );

  const handleSave = async () => {
    if (durationH <= 0) return;
    setSaving(true);
    const entry: SleepEntryLatest = {
      v: 3,
      id: todayEntry?.id ?? dateId(today),
      date: today,
      timestamp: Date.now(),
      durationH,
      quality,
      sleepScore: Math.round((quality / 5) * 50 + (Math.min(9, Math.max(6, durationH)) - 6) / 3 * 50),
      bedtime:  bedtime || undefined,
      wakeTime: wakeTime || undefined,
      latencyMin,
      wakeCount,
      depthScore,
      recoveryScore,
    };
    if (todayEntry) {
      await store.update(entry);
    } else {
      await store.add(entry);
    }
    setSaving(false);
  };

  const handleDelete = (entry: SleepEntryLatest) => {
    Alert.alert('Supprimer ?', `Entrée du ${entry.date}`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => void store.remove(entry.id) },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[25] }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader tag="SYSTÈME · SOMMEIL" title="SUIVI SOMMEIL" />

      {/* Saisie du jour */}
      <View style={[s.section, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: Sp[4] }]}>
        <Text style={[T.label, { marginBottom: Sp[4] }]}>
          {todayEntry ? 'MODIFIER AUJOURD\'HUI' : 'SAISIR AUJOURD\'HUI'}
        </Text>

        {/* Durée */}
        <View style={{ marginBottom: Sp[4] }}>
          <Text style={[T.label, { color: theme.mute, marginBottom: Sp[2] }]}>DURÉE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
            <View style={{ flexDirection: 'row', gap: Sp[0.5] }}>
              {[5, 6, 7, 8, 9].map(h => (
                <Touch key={h} onPress={() => setHours(h)}
                  style={[s.picker, { borderColor: hours === h ? theme.selected : Clr.white10, backgroundColor: hours === h ? `${theme.selected}1A` : Clr.white5 }]}>
                  <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, color: hours === h ? theme.selected : theme.mute }}>
                    {h}h
                  </Text>
                </Touch>
              ))}
            </View>
            <View style={{ width: 1, height: 24, backgroundColor: Clr.white10 }} />
            <View style={{ flexDirection: 'row', gap: Sp[0.5] }}>
              {[0, 15, 30, 45].map(m => (
                <Touch key={m} onPress={() => setMins(m)}
                  style={[s.picker, { borderColor: mins === m ? theme.selected : Clr.white10, backgroundColor: mins === m ? `${theme.selected}1A` : Clr.white5 }]}>
                  <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.value, color: mins === m ? theme.selected : theme.mute }}>
                    {String(m).padStart(2, '0')}
                  </Text>
                </Touch>
              ))}
            </View>
          </View>
          <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, marginTop: Sp[2], color: durationColor(durationH, theme) }}>
            {formatDuration(durationH)}
            {durationH < OMS_THRESHOLD_H ? ` — en dessous des ${OMS_THRESHOLD_H}h recommandées` : ' — objectif atteint ✓'}
          </Text>
        </View>

        {/* Qualité */}
        <View style={{ marginBottom: Sp[4] }}>
          <Text style={[T.label, { color: theme.mute, marginBottom: Sp[2] }]}>QUALITÉ</Text>
          <View style={{ flexDirection: 'row', gap: Sp[2] }}>
            {[1, 2, 3, 4, 5].map(q => (
              <Touch key={q} onPress={() => setQuality(q)} style={{ flex: 1 }}>
                <View style={[s.qualityBtn, { borderColor: quality === q ? theme.selected : Clr.white10, backgroundColor: quality === q ? `${qualityColor(q, theme)}20` : Clr.white5 }]}>
                  <Text style={{ fontFamily: FontMono, fontWeight: Fw.display, fontSize: Fs.base, color: quality === q ? qualityColor(q, theme) : theme.mute }}>
                    {q}
                  </Text>
                </View>
              </Touch>
            ))}
          </View>
          <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, marginTop: Sp[1], color: qualityColor(quality, theme) }}>
            {QUALITY_LABELS[quality]}
          </Text>
        </View>

        {/* Sommeil profond (J5) : latence, réveils, profondeur → score de récupération */}
        <ChipRow label="ENDORMISSEMENT (MIN)" options={LATENCY_OPTIONS} value={latencyMin} onChange={setLatencyMin} format={(v) => `${v}`} />
        <ChipRow label="RÉVEILS NOCTURNES" options={WAKE_OPTIONS} value={wakeCount} onChange={setWakeCount} format={(v) => (v === WAKE_OPTIONS[WAKE_OPTIONS.length - 1] ? `${v}+` : `${v}`)} />
        <ChipRow label="PROFONDEUR RESSENTIE (0–10)" options={DEPTH_OPTIONS} value={depthScore} onChange={setDepthScore} format={(v) => `${v}`} />
        <View style={{ marginBottom: Sp[4] }}>
          <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>SCORE DE RÉCUPÉRATION</Text>
          <Text style={{ fontFamily: FontMono, fontSize: Fs.lg, fontWeight: Fw.display, color: recoveryScore === null ? theme.mute : recoveryColor(recoveryScore, theme) }}>
            {recoveryScore === null ? '— (compléter les 3 champs)' : `${recoveryScore} / 100`}
          </Text>
        </View>

        {/* Horaires */}
        <View style={{ flexDirection: 'row', gap: Sp[3], marginBottom: Sp[4] }}>
          <View style={{ flex: 1 }}>
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>COUCHER</Text>
            <RNTextInput
              value={bedtime}
              onChangeText={setBedtime}
              placeholder="HH:MM"
              placeholderTextColor={Clr.white15}
              keyboardType="numbers-and-punctuation"
              style={[s.timeInput, { color: theme.title, borderColor: Clr.white10, backgroundColor: Clr.white5 }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>RÉVEIL</Text>
            <RNTextInput
              value={wakeTime}
              onChangeText={setWakeTime}
              placeholder="HH:MM"
              placeholderTextColor={Clr.white15}
              keyboardType="numbers-and-punctuation"
              style={[s.timeInput, { color: theme.title, borderColor: Clr.white10, backgroundColor: Clr.white5 }]}
            />
          </View>
        </View>

        <Touch onPress={() => void handleSave()} disabled={saving || durationH <= 0}
          style={[s.saveBtn, { backgroundColor: theme.selected, opacity: saving ? 0.5 : 1 }]}>
          <Text style={{ fontFamily: FontMono, fontWeight: Fw.display, fontSize: Fs.sm, color: Clr.black, letterSpacing: Ls.t3_6 }}>
            {saving ? 'ENREGISTREMENT…' : todayEntry ? 'METTRE À JOUR' : 'ENREGISTRER'}
          </Text>
        </Touch>
      </View>

      {/* Tendance 7 jours */}
      {last7.length >= 2 && (
        <View style={[s.section, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: Sp[4] }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: Sp[3] }}>
            <Text style={T.label}>TENDANCE 7 JOURS</Text>
            <Text style={{ fontFamily: FontMono, fontWeight: Fw.value, fontSize: Fs.body, color: durationColor(store.avgDurationH, theme) }}>
              {'moy. '}{formatDuration(store.avgDurationH)}
            </Text>
          </View>
          <WeekChart entries={last7} />
        </View>
      )}

      {/* Réveil — demain */}
      <View style={[s.section, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: Sp[4] }]}>
        <Text style={[T.label, { marginBottom: Sp[3] }]}>RÉVEIL — {tomorrow}</Text>

        {/* Alarmes existantes */}
        {alarmStore.alarms.length > 0 && (
          <View style={{ gap: Sp[2], marginBottom: Sp[3] }}>
            {alarmStore.alarms.map(alarm => (
              <View key={alarm.id} style={[s.alarmRow, { borderColor: alarm.enabled ? theme.selected : Clr.white10, backgroundColor: alarm.enabled ? `${theme.selected}0D` : Clr.white5 }]}>
                <Touch onPress={() => void alarmStore.toggle(alarm)} style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2.5], flex: 1 }}>
                  {alarm.enabled
                    ? <AlarmClock size={16} color={theme.selected} />
                    : <AlarmClockOff size={16} color={theme.mute} />
                  }
                  <Text style={{ fontFamily: FontMono, fontWeight: Fw.value, fontSize: Fs.body, color: alarm.enabled ? theme.title : theme.mute }}>
                    {alarm.timeHHMM}
                  </Text>
                  {alarm.label ? (
                    <Text style={{ fontFamily: FontSans, fontSize: Fs.sm, color: theme.mute, flex: 1 }} numberOfLines={1}>
                      {alarm.label}
                    </Text>
                  ) : null}
                </Touch>
                <Touch onPress={() => handleDeleteAlarm(alarm)} style={{ padding: Sp[1] }}>
                  <Trash2 size={14} color={theme.mute} />
                </Touch>
              </View>
            ))}
          </View>
        )}

        {/* Formulaire ajout */}
        <View style={{ flexDirection: 'row', gap: Sp[2], alignItems: 'flex-end' }}>
          <View style={{ width: 80 }}>
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>HEURE</Text>
            <RNTextInput
              value={alarmTime}
              onChangeText={setAlarmTime}
              placeholder="HH:MM"
              placeholderTextColor={Clr.white15}
              keyboardType="numbers-and-punctuation"
              style={[s.timeInput, { color: theme.title, borderColor: Clr.white10, backgroundColor: Clr.white5 }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>ÉTIQUETTE</Text>
            <RNTextInput
              value={alarmLabel}
              onChangeText={setAlarmLabel}
              placeholder="Fajr, Travail…"
              placeholderTextColor={Clr.white15}
              style={[s.timeInput, { color: theme.title, borderColor: Clr.white10, backgroundColor: Clr.white5 }]}
            />
          </View>
          <Touch onPress={() => void handleAddAlarm()} style={[s.alarmAddBtn, { backgroundColor: theme.selected }]}>
            <AlarmClock size={16} color={Clr.black} />
          </Touch>
        </View>
      </View>

      {/* Historique */}
      {store.entries.length > 0 && (
        <View style={{ gap: Sp[2] }}>
          <Text style={[T.label, { marginBottom: Sp[1] }]}>HISTORIQUE</Text>
          {store.entries.slice(0, 14).map(entry => (
            <Card key={entry.id} style={{ padding: Sp[3], flexDirection: 'row', alignItems: 'center', gap: Sp[3] }}>
              <Moon size={16} color={durationColor(entry.durationH, theme)} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: FontMono, fontSize: Fs.sm, color: theme.mute }}>{entry.date}</Text>
                <Text style={{ fontFamily: FontMono, fontWeight: Fw.value, fontSize: Fs.body, color: durationColor(entry.durationH, theme) }}>
                  {formatDuration(entry.durationH)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
                <Text style={{ fontFamily: FontMono, fontWeight: Fw.value, fontSize: Fs.body, color: qualityColor(entry.quality, theme) }}>
                  {'★'.repeat(entry.quality)}{'☆'.repeat(5 - entry.quality)}
                </Text>
                <Touch onPress={() => handleDelete(entry)} style={{ padding: Sp[1] }}>
                  <Trash2 size={14} color={theme.mute} />
                </Touch>
              </View>
            </Card>
          ))}
        </View>
      )}

      {store.entries.length === 0 && !store.loading && (
        <View style={[s.empty, { borderColor: Clr.white5, backgroundColor: theme.surface }]}>
          <Moon size={24} color={theme.mute} />
          <Text style={[T.label, { color: theme.mute, textAlign: 'center' }]}>
            Aucune donnée — saisis ta première nuit
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  section: { padding: Sp[4], borderWidth: 1 },
  picker: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  chip: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  qualityBtn: { height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  timeInput: { fontFamily: FontMono, fontSize: Fs.body, borderWidth: 1, paddingHorizontal: Sp[3], paddingVertical: Sp[2] },
  saveBtn: { height: 48, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: Sp[6], alignItems: 'center', gap: Sp[2], borderWidth: 1 },
  alarmRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: Sp[3], paddingVertical: Sp[2.5], gap: Sp[2] },
  alarmAddBtn: { width: 40, height: 38, alignItems: 'center', justifyContent: 'center' },
});
