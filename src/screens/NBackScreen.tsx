import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Card } from '../components/ui/Card';
import { Touch } from '../components/ui/Touch';
import { useTheme } from '../hooks/useTheme';
import { useAppStore } from '../data/store/appStore';
import { generateSequence, scoreRun, GRID_CELLS, type NBackScore } from '../modules/cognitive/nback';
import { NBackService } from '../services/nbackService';
import type { NBackResultLatest } from '../data/schemas/cognitive/nbackResult';
import type { NavProps } from '../types/nav';
import { FontMono, FontSans } from '../constants/typography';
import { Fs, Fw, T, Clr, Sp } from '../theme/tokens';

// Paramètres de partie : 2-back, 20 essais évaluables, une case allumée 500 ms
// toutes les 2,5 s (rythme usuel des protocoles N-Back visuels).
const N = 2;
const TRIALS = 20 + N;
const STEP_MS = 2500;
const SHOW_MS = 500;

type Phase = 'idle' | 'running' | 'done';

/** N-Back visuel (J7), accessible seulement si activé dans les Réglages. */
export default function NBackScreen({ navigate }: NavProps): React.ReactElement {
  const theme = useTheme();
  const enabled = useAppStore((st) => st.nBackEnabled);
  const [phase, setPhase] = useState<Phase>('idle');
  const [index, setIndex] = useState(-1);
  const [lit, setLit] = useState<number | null>(null);
  const [score, setScore] = useState<NBackScore | null>(null);
  const [history, setHistory] = useState<NBackResultLatest[]>([]);
  const seq = useRef<number[]>([]);
  const responses = useRef<boolean[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    NBackService.getAll().then(setHistory).catch((err) => console.error('[NBack] history failed:', err));
    return () => { timers.current.forEach(clearTimeout); };
  }, []);

  const finish = useCallback(async () => {
    const sc = scoreRun(seq.current, N, responses.current);
    setScore(sc);
    setPhase('done');
    setLit(null);
    await NBackService.save(N, TRIALS, sc);
    setHistory(await NBackService.getAll());
  }, []);

  const start = () => {
    seq.current = generateSequence(TRIALS, N, Math.random);
    responses.current = new Array<boolean>(TRIALS).fill(false);
    setScore(null);
    setPhase('running');
    timers.current = [];
    for (let i = 0; i < TRIALS; i++) {
      timers.current.push(setTimeout(() => { setIndex(i); setLit(seq.current[i]!); }, i * STEP_MS));
      timers.current.push(setTimeout(() => setLit(null), i * STEP_MS + SHOW_MS));
    }
    timers.current.push(setTimeout(() => { void finish(); }, TRIALS * STEP_MS));
  };

  const signal = () => {
    if (phase === 'running' && index >= 0) responses.current[index] = true;
  };

  if (!enabled) {
    return (
      <View style={[s.center, { backgroundColor: theme.bg }]}>
        <Text style={[s.body, { color: theme.mute, textAlign: 'center' }]}>N-Back désactivé. Active-le dans les Réglages.</Text>
        <Touch onPress={() => navigate('Reglages')} style={[s.btn, { borderColor: theme.border, marginTop: Sp[4] }]}>
          <Text style={[s.mono, { color: theme.selected }]}>RÉGLAGES</Text>
        </Touch>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[25], gap: Sp[6] }}>
      <ScreenHeader tag="SYSTÈME · COGNITIF" title={`${N}-BACK`} />
      <Text style={[s.body, { color: theme.text }]}>
        {`Une case s'allume toutes les ${STEP_MS / 1000} s. Touche « IDENTIQUE » quand elle est à la même place qu'il y a ${N} cases.`}
      </Text>

      <View style={s.grid}>
        {Array.from({ length: GRID_CELLS }, (_, c) => (
          <View key={c} style={[s.cell, { borderColor: Clr.white10, backgroundColor: lit === c ? theme.selected : Clr.white5 }]} />
        ))}
      </View>

      {phase === 'running' ? (
        <Touch onPress={signal} style={[s.btn, { borderColor: theme.selected, backgroundColor: `${theme.selected}1A` }]}>
          <Text style={[s.mono, { color: theme.selected }]}>{`IDENTIQUE · ${Math.max(0, index + 1)}/${TRIALS}`}</Text>
        </Touch>
      ) : (
        <Touch onPress={start} style={[s.btn, { borderColor: theme.border }]}>
          <Text style={[s.mono, { color: theme.selected }]}>{phase === 'done' ? 'REJOUER' : 'COMMENCER'}</Text>
        </Touch>
      )}

      {score && (
        <Text style={[s.mono, { color: theme.title }]}>
          {`PRÉCISION ${Math.round(score.accuracy * 100)}% · ${score.hits} TROUVÉES · ${score.misses} MANQUÉES · ${score.falseAlarms} FAUSSES ALERTES`}
        </Text>
      )}

      <Card variant="flat">
        <Text style={[T.label, { color: theme.selected, marginBottom: Sp[3] }]}>PARTIES RÉCENTES</Text>
        {history.length === 0 ? (
          <Text style={[s.body, { color: theme.mute }]}>Aucune partie.</Text>
        ) : history.slice(0, 7).map((h) => (
          <Text key={h.id} style={[s.mono, { color: theme.text }]}>{`${h.date} · ${h.n}-back · ${Math.round(h.accuracy * 100)}%`}</Text>
        ))}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Sp[8] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Sp[2], width: Sp[20] * 3 + Sp[2] * 2, alignSelf: 'center' },
  cell: { width: Sp[20], height: Sp[20], borderWidth: 1 },
  btn: { alignItems: 'center', justifyContent: 'center', paddingVertical: Sp[4], borderWidth: 1 },
  mono: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display },
  body: { fontFamily: FontSans, fontSize: Fs.body },
});
