import { View, Text } from 'react-native';
import type { CircumferenceKey, TrialTuple } from '../../data/schemas/anthropo/measurement';
import { analyzeSymmetry, asymmetryToHeatmapValue } from '../../services/symmetryService';
import { BodySvg } from '../../components/BodySvg';
import type { MuscleId } from '../../components/BodySvg';
import { AlertTriangle } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { median } from './helpers';
import { BILATERAL_MEASURES } from './constants';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function BilateralSection({ m }: { m: MensurationState }) {
  const { theme, currentEntry, setCurrentEntry, persistEntry } = m;
  return (
    <>
          {/* A1 — Mesures bilatérales L/R */}
          <View style={{ marginBottom: Sp[10] }}>
            <Heading level={4} mono subtitle="Symétrie musculaire G/D" style={{ marginBottom: Sp[6] }}>MESURES BILATÉRALES</Heading>
            {(() => {
              const circumFlat: Record<string, number> = {};
              for (const [k, v] of Object.entries(currentEntry.circumferences ?? {})) {
                if (v) circumFlat[k] = median(v);
              }
              const symmetryResults = analyzeSymmetry(circumFlat);
              const heatmapValues: Partial<Record<MuscleId, number>> = {};
              for (const r of symmetryResults) {
                const id = r.muscleKey as MuscleId;
                heatmapValues[id] = asymmetryToHeatmapValue(r.diffPct);
              }
              const hasAsymmetry = symmetryResults.some(r => r.asymmetric);
              return (
                <>
                  {hasAsymmetry && (
                    <View style={[s.row, { marginBottom: Sp[4], paddingHorizontal: Sp[4], paddingVertical: Sp[3], borderWidth: 1, gap: Sp[3], borderColor: theme.statusWarn, backgroundColor: `${theme.statusWarn}14` }]}>
                      <AlertTriangle size={14} color={theme.statusWarn} />
                      <Text style={[s.xsLabel, { color: theme.statusWarn }]}>ASYMÉTRIE DÉTECTÉE (&gt;5%)</Text>
                    </View>
                  )}
                  <View style={[s.grid2, { marginBottom: Sp[4] }]}>
                    {BILATERAL_MEASURES.map(({ base, label, leftKey, rightKey }) => {
                      const lVal = currentEntry.circumferences?.[leftKey as CircumferenceKey]?.[0] ?? 0;
                      const rVal = currentEntry.circumferences?.[rightKey as CircumferenceKey]?.[0] ?? 0;
                      const result = symmetryResults.find(r => r.muscleKey === base);
                      const warn = result?.asymmetric;
                      return (
                        <Card key={base} variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }, warn ? { borderColor: theme.statusWarn } : {}]}>
                          <Text style={[s.xsLabel, { color: warn ? theme.statusWarn : theme.selected, marginBottom: Sp[3] }]}>{label} {warn && '⚠'}</Text>
                          <View style={[s.row, { gap: Sp[3] }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={[s.xxsLabel, { color: theme.mute, marginBottom: Sp[1] }]}>GAUCHE</Text>
                              <TextInput
                                style={{ fontSize: Fs.t20, fontWeight: Fw.display, fontFamily: FontMono, color: theme.title, width: '100%' }}
                                keyboardType="decimal-pad"
                                placeholder="--"
                                placeholderTextColor={Clr.white15}
                                value={lVal > 0 ? String(lVal) : ''}
                                onChangeText={(v: string) => {
                                  const n = parseFloat(v);
                                  const newEntry = { ...currentEntry };
                                  if (!isNaN(n) && n > 0) {
                                    newEntry.circumferences = { ...newEntry.circumferences, [leftKey as CircumferenceKey]: [n, n, n] as TrialTuple };
                                  }
                                  setCurrentEntry(newEntry);
                                  persistEntry(newEntry);
                                }}
                              />
                            </View>
                            <View style={{ width: 1, backgroundColor: Clr.white5 }} />
                            <View style={{ flex: 1 }}>
                              <Text style={[s.xxsLabel, { color: theme.mute, marginBottom: Sp[1] }]}>DROITE</Text>
                              <TextInput
                                style={{ fontSize: Fs.t20, fontWeight: Fw.display, fontFamily: FontMono, color: theme.title, width: '100%' }}
                                keyboardType="decimal-pad"
                                placeholder="--"
                                placeholderTextColor={Clr.white15}
                                value={rVal > 0 ? String(rVal) : ''}
                                onChangeText={(v: string) => {
                                  const n = parseFloat(v);
                                  const newEntry = { ...currentEntry };
                                  if (!isNaN(n) && n > 0) {
                                    newEntry.circumferences = { ...newEntry.circumferences, [rightKey as CircumferenceKey]: [n, n, n] as TrialTuple };
                                  }
                                  setCurrentEntry(newEntry);
                                  persistEntry(newEntry);
                                }}
                              />
                            </View>
                          </View>
                          {result && lVal > 0 && rVal > 0 && (
                            <View style={{ marginTop: Sp[2], paddingTop: Sp[2], borderTopWidth: 1, borderTopColor: Clr.white5 }}>
                              <Text style={[s.xxsLabel, { color: warn ? theme.statusWarn : theme.statusOk }]}>Δ {result.diffPct.toFixed(1)}%</Text>
                            </View>
                          )}
                        </Card>
                      );
                    })}
                  </View>
                  {hasAsymmetry && (
                    <View style={{ marginTop: Sp[4], maxWidth: 280, alignSelf: 'center', width: '100%' }}>
                      <BodySvg mode="heatmap" muscleValues={heatmapValues} />
                    </View>
                  )}
                </>
              );
            })()}
          </View>

    </>
  );
}
