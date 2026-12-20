import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput } from 'react-native';
import { Lock } from 'lucide-react-native';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { InstrumentCard } from '../components/ui/InstrumentCard';
import { Card } from '../components/ui/Card';
import { Touch } from '../components/ui/Touch';
import { useTheme } from '../hooks/useTheme';
import { eventBus } from '../data/events/bus';
import { getStorage } from '../data/storage/storageService';
import { Planner } from '../modules/planning/api';
import { delegationCandidates, type DelegationCandidate } from '../modules/finance/econometrics';
import { FinanceService, VHN_WINDOW_DAYS, type Econometrics } from '../services/financeService';
import type { NavProps } from '../types/nav';
import { FontMono, FontSans } from '../constants/typography';
import { Fs, Fw, T, Clr, Sp } from '../theme/tokens';

const num = (s: string): number | null => {
  const v = Number(s.replace(',', '.').trim());
  return s.trim() !== '' && Number.isFinite(v) && v >= 0 ? v : null;
};
const fmt = (v: number | null, digits = 0) => (v === null ? '' : v.toFixed(digits).replace('.', ','));

/**
 * Tableau de bord économétrique (J6) : VHN, runway, tâches à déléguer.
 * Données strictement locales (exclues de la sauvegarde, aucun envoi réseau).
 */
export default function EconometrieScreen(_props: NavProps): React.ReactElement {
  const theme = useTheme();
  const [eco, setEco] = useState<Econometrics | null>(null);
  const [candidates, setCandidates] = useState<DelegationCandidate[]>([]);
  const [income, setIncome] = useState('');
  const [savings, setSavings] = useState('');
  const [expenses, setExpenses] = useState('');

  const load = useCallback(async () => {
    const e = await FinanceService.econometrics();
    const tasks = await new Planner(await getStorage()).getAllTasks();
    setEco(e);
    setCandidates(delegationCandidates(tasks, e.vhn));
    return e;
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .then((e) => {
        if (!active) return;
        setIncome(fmt(e.profile?.monthlyNetIncome ?? null));
        setSavings(fmt(e.profile?.liquidSavings ?? null));
        setExpenses(fmt(e.profile?.monthlyExpenses ?? null));
      })
      .catch((err) => console.error('[Econometrie] load failed:', err));
    const off = eventBus.on('task.modified', () => { void load(); });
    return () => { active = false; off(); };
  }, [load]);

  const save = async () => {
    await FinanceService.saveProfile({ monthlyNetIncome: num(income), liquidSavings: num(savings), monthlyExpenses: num(expenses) });
    await load();
  };

  const field = (label: string, value: string, onChange: (s: string) => void) => (
    <View style={{ flex: 1 }}>
      <Text style={[T.label, { color: theme.mute, marginBottom: Sp[1] }]}>{label}</Text>
      <TextInput
        style={[s.field, { color: theme.title, borderColor: Clr.white10 }]}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={theme.mute}
        value={value}
        onChangeText={onChange}
      />
    </View>
  );

  const vhn = eco?.vhn ?? null;
  const runway = eco?.runwayMonths ?? null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[25], gap: Sp[6] }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader tag="SYSTÈME · ÉCONOMÉTRIE" title="VALEUR DU TEMPS" />

      <View style={{ flexDirection: 'row', gap: Sp[3] }}>
        <View style={{ flex: 1 }}>
          <InstrumentCard label="VHN" value={vhn === null ? '—' : fmt(vhn, 1)} unit="/ h" status={vhn === null ? 'mute' : 'ok'} index={0} />
        </View>
        <View style={{ flex: 1 }}>
          <InstrumentCard label="RUNWAY" value={runway === null ? '—' : fmt(runway, 1)} unit="mois" status={runway === null ? 'mute' : runway >= 6 ? 'ok' : runway >= 3 ? 'warn' : 'error'} index={1} />
        </View>
      </View>
      <Text style={[s.note, { color: theme.mute }]}>
        {`VHN = revenu net mensuel / heures de production faites, ramenées au mois (${VHN_WINDOW_DAYS} derniers jours : ${fmt(eco?.productionH ?? 0, 1)} h cochées).`}
        {vhn === null ? ' Saisis ton revenu et coche des tâches « production » pour l\'obtenir.' : ''}
      </Text>

      <Card variant="flat">
        <Text style={[T.label, { color: theme.selected, marginBottom: Sp[3] }]}>PROFIL (MENSUEL, NET)</Text>
        <View style={{ gap: Sp[3] }}>
          {field('REVENU NET / MOIS', income, setIncome)}
          <View style={{ flexDirection: 'row', gap: Sp[3] }}>
            {field('ÉPARGNE LIQUIDE', savings, setSavings)}
            {field('DÉPENSES / MOIS', expenses, setExpenses)}
          </View>
          <Touch onPress={() => void save()} style={[s.saveBtn, { borderColor: `${theme.selected}4D`, backgroundColor: `${theme.selected}0D` }]}>
            <Text style={[s.mono, { color: theme.selected }]}>ENREGISTRER</Text>
          </Touch>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[2] }}>
            <Lock size={12} color={theme.mute} />
            <Text style={[s.note, { color: theme.mute, flex: 1 }]}>Stocké sur ce téléphone uniquement : jamais envoyé, exclu de la sauvegarde.</Text>
          </View>
        </View>
      </Card>

      <Card variant="flat">
        <Text style={[T.label, { color: theme.selected, marginBottom: Sp[3] }]}>À DÉLÉGUER</Text>
        {candidates.length === 0 ? (
          <Text style={[s.note, { color: theme.mute }]}>
            Aucune tâche éligible : une tâche « friction » active dont le coût horaire de délégation est inférieur à la VHN.
          </Text>
        ) : (
          <View style={{ gap: Sp[3] }}>
            {candidates.map(({ task, gainPerOccurrence }) => (
              <View key={task.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Sp[3] }}>
                <Text style={[s.body, { color: theme.title, flex: 1 }]} numberOfLines={1}>{task.title}</Text>
                <Text style={[s.mono, { color: theme.statusOk }]}>{`+${fmt(gainPerOccurrence, 0)} / fois`}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  field: { borderWidth: 1, paddingHorizontal: Sp[4], paddingVertical: Sp[3], fontFamily: FontMono, fontSize: Fs.body, fontWeight: Fw.value },
  saveBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: Sp[3], borderWidth: 1 },
  mono: { fontFamily: FontMono, fontSize: Fs.sm, fontWeight: Fw.display },
  note: { fontFamily: FontSans, fontSize: Fs.xs, lineHeight: Math.round(Fs.xs * 1.5) },
  body: { fontFamily: FontSans, fontSize: Fs.body },
});
