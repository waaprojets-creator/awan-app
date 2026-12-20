import { View, Text } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { ScreenHeader } from '../../components/ui/ScreenHeader';
import { Touch } from '../../components/ui/Touch';
import { Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function HeaderSection({ m }: { m: MensurationState }) {
  const { theme, setShowProfileEditor, profileIncomplete } = m;
  return (
    <>
      <View style={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[2] }}>
        <ScreenHeader tag="BODY · MENSURATION" title="DÉTAILS PHYSIQUES" />
        {/* A7: Non-blocking profile alert */}
        {profileIncomplete && (
          <Touch
            onPress={() => setShowProfileEditor(true)}
            style={[s.profileAlert, { borderColor: theme.statusWarn, backgroundColor: `${theme.statusWarn}14` }]}
          >
            <AlertTriangle size={14} color={theme.statusWarn} />
            <Text style={[s.xsLabel, { color: theme.statusWarn, flex: 1 }]}>PROFIL ANTHROPOMÉTRIQUE À COMPLÉTER →</Text>
          </Touch>
        )}
      </View>

    </>
  );
}

export function StatsSection({ m }: { m: MensurationState }) {
  const { theme, currentEntry, lastKnownWeight, updateWeight, updateBpm, currentWeightEntry, currentBpmRest } = m;
  return (
    <>
      <View style={[s.statsRow, { backgroundColor: theme.surface }]}>
        <View style={[s.statCol, { borderRightWidth: 1, borderRightColor: Clr.white5 }]}>
          <Text style={[s.statLabel, { color: theme.selected }]}>Poids</Text>
          <View style={s.baselineRow}>
            <TextInput
              style={[s.bigInput, { color: theme.title, width: 80, textAlign: 'center' }]}
              keyboardType="numeric"
              value={currentWeightEntry?.weight?.toString() ?? ''}
              onChangeText={updateWeight}
              placeholder={lastKnownWeight ? lastKnownWeight.weight.toString() : '00.0'}
              placeholderTextColor={lastKnownWeight ? Clr.white35 : Clr.white10}
            />
            <Text style={[s.unit, { color: theme.mute }]}>KG</Text>
          </View>
          {lastKnownWeight && (
            <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>DERNIÈRE PESÉE — J-{lastKnownWeight.daysAgo}</Text>
          )}
        </View>
        <View style={[s.statCol, { borderRightWidth: 1, borderRightColor: Clr.white5 }]}>
          <Text style={[s.statLabel, { color: theme.selected }]}>BPM Repos</Text>
          <View style={s.baselineRow}>
            <TextInput
              style={[s.bigInput, { color: theme.title, width: 64, textAlign: 'center' }]}
              keyboardType="numeric"
              value={currentBpmRest > 0 ? currentBpmRest.toString() : ''}
              onChangeText={updateBpm}
              placeholder="00"
              placeholderTextColor={Clr.grey50}
            />
            <Text style={[s.unit, { color: theme.mute }]}>BPM</Text>
          </View>
        </View>
        <View style={s.statCol}>
          <Text style={[s.statLabel, { color: theme.selected }]}>Grasse</Text>
          <View style={s.baselineRow}>
            <Text style={[s.bigValue, { color: theme.title }]}>{currentEntry.body_fat_pct || '--.-'}</Text>
            <Text style={[s.unit, { color: theme.mute }]}>%</Text>
          </View>
        </View>
      </View>
    </>
  );
}
