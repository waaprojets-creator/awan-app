import { View, Text } from 'react-native';
import { analyzeSymmetry, asymmetryToHeatmapValue } from '../../services/symmetryService';
import { BodySvg } from '../../components/BodySvg';
import type { MuscleId } from '../../components/BodySvg';
import { Plus, Database } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { median } from './helpers';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function IndicesSection({ m }: { m: MensurationState }) {
  const { theme, indices } = m;
  return (
    <>
          {/* Indices corporels */}
          {indices && (
            <View style={{ marginBottom: Sp[10] }}>
              <Heading level={4} mono subtitle="Métriques dérivées" style={{ marginBottom: Sp[6] }}>INDICES</Heading>
              <View style={s.grid2}>
                {indices.imcVal !== null && (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>IMC</Text>
                    <Text style={[s.mediumValue, { color: theme.title }]}>{indices.imcVal}</Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>{indices.imcVal < 18.5 ? 'Insuffisance pondérale' : indices.imcVal < 25 ? 'Poids normal' : indices.imcVal < 30 ? 'Surpoids' : 'Obésité'}</Text>
                  </Card>
                )}
                {indices.ffmiNorm !== null ? (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>FFMI NORM.</Text>
                    <Text style={[s.mediumValue, { color: theme.title }]}>{indices.ffmiNorm}</Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>{indices.ffmiNorm >= 25 ? 'Plafond naturel atteint' : indices.ffmiNorm >= 22 ? 'Très musclé' : indices.ffmiNorm >= 18 ? 'Athlétique' : 'Standard'}</Text>
                  </Card>
                ) : indices.ffmi !== null ? (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>FFMI</Text>
                    <Text style={[s.mediumValue, { color: theme.title }]}>{indices.ffmi}</Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>plafond naturel 25,0</Text>
                  </Card>
                ) : null}
                {indices.bfRange !== null ? (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>BF% FOURCHETTE</Text>
                    <Text style={[s.mediumValue, { color: theme.title }]}>{indices.bfRange.low}–{indices.bfRange.high}<Text style={{ fontSize: Fs.body, color: theme.mute }}> %</Text></Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>{indices.bfRange.methods.join(' + ')}</Text>
                  </Card>
                ) : indices.navyBF !== null ? (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>BF% Navy</Text>
                    <Text style={[s.mediumValue, { color: theme.title }]}>{indices.navyBF}<Text style={{ fontSize: Fs.body, color: theme.mute }}> %</Text></Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>Formule US Navy</Text>
                  </Card>
                ) : null}
                {indices.whtr !== null && (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>WHtR</Text>
                    <Text style={[s.mediumValue, { color: indices.whtr < 0.50 ? theme.statusOk : indices.whtr < 0.55 ? theme.statusWarn : theme.danger }]}>{indices.whtr}</Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>cible &lt; 0,50</Text>
                  </Card>
                )}
                {indices.whr !== null && (
                  <Card variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[1] }]}>WHR</Text>
                    <Text style={[s.mediumValue, { color: indices.whr < 0.90 ? theme.statusOk : indices.whr < 0.95 ? theme.statusWarn : theme.danger }]}>{indices.whr}</Text>
                    <Text style={[s.xsLabel, { color: theme.mute, marginTop: Sp[1] }]}>cible &lt; 0,90</Text>
                  </Card>
                )}
              </View>
            </View>
          )}

    </>
  );
}

export function QuickLogSection({ m }: { m: MensurationState }) {
  const { theme, inputText, setInputText, handleAddEntry } = m;
  return (
    <>
          {/* Quick Log Input */}
          <View style={{ marginBottom: Sp[10] }}>
            <Card variant="flat" style={[s.row, s.cardWhite5, { gap: Sp[4], padding: Sp[5] }]}>
              <View style={[s.row, { flex: 1, backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[4], paddingVertical: Sp[2] }]}>
                <Database size={14} color={theme.selected} style={{ marginRight: Sp[3], opacity: 0.5 }} />
                <TextInput
                  style={{ flex: 1, height: 40, fontSize: Fs.body, fontWeight: Fw.value, color: theme.title }}
                  placeholder="BIO-LOG: CAPTURE..."
                  placeholderTextColor={Clr.white15}
                  value={inputText}
                  onChangeText={setInputText}
                  onSubmitEditing={handleAddEntry}
                />
              </View>
              <Touch onPress={handleAddEntry} style={{ width: 48, height: 48, backgroundColor: Clr.white5, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Clr.white10 }}>
                <Plus size={20} color={theme.selected} />
              </Touch>
            </Card>
          </View>

    </>
  );
}

export function DigitalTwinSection({ m }: { m: MensurationState }) {
  const { measureStore, indices } = m;
  return (
    <>
          {/* A5 — Jumeau numérique + asymétrie heatmap */}
          {indices && (
            <View style={{ marginBottom: Sp[10] }}>
              <Heading level={4} mono subtitle="Musculature 12 semaines" style={{ marginBottom: Sp[4] }}>JUMEAU NUMÉRIQUE</Heading>
              <BodySvg
                mode="heatmap"
                muscleValues={(() => {
                  const last = measureStore.history.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
                  if (!last?.skinfolds) return {};
                  const circumFlat: Record<string, number> = {};
                  for (const [k, v] of Object.entries(last.circumferences ?? {})) {
                    if (v) circumFlat[k] = median(v);
                  }
                  const sym = analyzeSymmetry(circumFlat);
                  const result: Partial<Record<MuscleId, number>> = {};
                  for (const sm of sym) {
                    const val = asymmetryToHeatmapValue(sm.diffPct);
                    if (sm.muscleKey === 'arm') { result['biceps_left'] = val; result['biceps_right'] = val; }
                    else if (sm.muscleKey === 'forearm') { result['forearms_left'] = val; result['forearms_right'] = val; }
                    else if (sm.muscleKey === 'thigh') { result['quads_left'] = val; result['quads_right'] = val; result['hamstrings_left'] = val; result['hamstrings_right'] = val; }
                    else if (sm.muscleKey === 'calf') { result['calves_left'] = val; result['calves_right'] = val; }
                  }
                  return result;
                })() as Record<MuscleId, number>}
              />
            </View>
          )}

    </>
  );
}
