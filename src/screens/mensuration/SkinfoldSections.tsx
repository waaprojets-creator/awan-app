import { View, Text } from 'react-native';
import type { SkinfoldKey } from '../../data/schemas/anthropo/measurement';
import { BiometricsService } from '../../services/biometricsService';
import { X } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { median } from './helpers';
import { SKINFOLD_SITES, JP7_SITES, DW4_SITES, ALL13_SITES } from './constants';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function SkinfoldSection({ m }: { m: MensurationState }) {
  const { theme, profileSex, profileAge, currentEntry, updateSkinfold } = m;
  return (
    <>
          {/* A2 — Protocole 13 plis (caliper requis) */}
          <View style={{ marginBottom: Sp[10] }}>
            <Heading level={4} mono subtitle="Protocole Haute Densité — Caliper requis (~25–50€)" style={{ marginBottom: Sp[4] }}>PLIS CUTANÉS 13 SITES</Heading>
            <View style={{ marginBottom: Sp[4], paddingHorizontal: Sp[4], paddingVertical: Sp[3], borderWidth: 1, borderColor: Clr.white10, backgroundColor: Clr.white3 }}>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, lineHeight: Math.round(Fs.xs * 1.6) }}>
                Saisir les plis en mm, côté droit, à jeun. Pince appliquée à 1 cm du point marqué. Trois formules calculées en parallèle : 13 plis (modèle haute densité), JP7 (profils athlétiques) et DW4 (population générale).
              </Text>
            </View>
            <View style={[s.grid2, { marginBottom: Sp[6] }]}>
              {SKINFOLD_SITES.map(({ key, label, note }) => {
                const val = currentEntry.skinfolds?.[key as SkinfoldKey]?.[0] ?? 0;
                const isInJP7 = (JP7_SITES as readonly string[]).includes(key);
                const isInDW4 = (DW4_SITES as readonly string[]).includes(key);
                return (
                  <Card key={key} variant="flat" style={[s.cardFlat, s.grid2Item, { padding: Sp[4] }]}>
                    <View style={[s.rowBetween, { alignItems: 'flex-start', marginBottom: Sp[2] }]}>
                      <Text style={[s.xxsLabel, { color: theme.selected }]}>{label}</Text>
                      <View style={[s.row, { gap: Sp[1] }]}>
                        {isInJP7 && <Text style={[s.badge, { backgroundColor: Clr.gold12, color: theme.selected }]}>JP7</Text>}
                        {isInDW4 && <Text style={[s.badge, { backgroundColor: Clr.white8, color: theme.mute }]}>DW4</Text>}
                      </View>
                    </View>
                    <Text style={{ fontSize: Fs.sm, color: theme.mute, marginBottom: Sp[2], lineHeight: Math.round(Fs.sm * 1.3) }}>{note}</Text>
                    <View style={s.baselineRow}>
                      <TextInput
                        style={[s.mediumValue, { color: theme.title, flex: 1 }]}
                        keyboardType="decimal-pad"
                        placeholder="0.0"
                        placeholderTextColor={Clr.white12}
                        value={val > 0 ? String(val) : ''}
                        onChangeText={(v: string) => updateSkinfold(key, v)}
                      />
                      <Text style={[s.unit, { fontSize: Fs.xs, color: theme.mute }]}>mm</Text>
                    </View>
                  </Card>
                );
              })}
            </View>

            {/* Matrice de suivi 3 formules */}
            {(() => {
              const sk = currentEntry.skinfolds ?? {};
              const a = profileAge;
              const sex = profileSex;
              const s13Total = ALL13_SITES.every(k => sk[k as SkinfoldKey] != null)
                ? ALL13_SITES.reduce((sum, k) => sum + median(sk[k as SkinfoldKey]!), 0) : 0;
              const bf13 = s13Total > 0 ? BiometricsService.skinfolds13(s13Total, a, sex) : null;
              const bfJP7 = JP7_SITES.every(k => sk[k as SkinfoldKey] != null)
                ? BiometricsService.jacksonPollock7(median(sk['pectoral']!), median(sk['axillaire']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['abdominal']!), median(sk['suprailiac']!), median(sk['thigh_anterior']!), a, sex) : null;
              const bfDW4 = DW4_SITES.every(k => sk[k as SkinfoldKey] != null)
                ? BiometricsService.durninWomersley4(median(sk['biceps']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['suprailiac']!), a, sex) : null;
              const vals = [bf13, bfJP7, bfDW4].filter((v): v is number => v !== null);
              const ecartMax = vals.length >= 2 ? parseFloat((Math.max(...vals) - Math.min(...vals)).toFixed(1)) : null;
              const hasAny = vals.length > 0;
              if (!hasAny) return null;
              return (
                <Card variant="flat" style={{ padding: Sp[4], borderWidth: 1, borderColor: Clr.gold20, backgroundColor: Clr.gold3 }}>
                  <Text style={[s.xsLabel, { color: theme.selected, marginBottom: Sp[4] }]}>MATRICE DE SUIVI</Text>
                  <View style={[s.row, { marginBottom: Sp[2] }]}>
                    {(['S13', '%G 13P', '%G JP7', '%G DW4'] as const).map(h => (
                      <Text key={h} style={[s.smLabel, { color: theme.mute, flex: 1, textAlign: 'center' }]}>{h}</Text>
                    ))}
                  </View>
                  <View style={[s.row, { borderTopWidth: 1, borderTopColor: Clr.white5, paddingTop: Sp[2] }]}>
                    <Text style={[s.matrixVal, { color: theme.title }]}>{s13Total > 0 ? s13Total : '–'}</Text>
                    <Text style={[s.matrixVal, { color: bf13 !== null ? theme.selected : theme.mute }]}>{bf13 !== null ? `${bf13}%` : '–'}</Text>
                    <Text style={[s.matrixVal, { color: bfJP7 !== null ? theme.title : theme.mute }]}>{bfJP7 !== null ? `${bfJP7}%` : '–'}</Text>
                    <Text style={[s.matrixVal, { color: bfDW4 !== null ? theme.title : theme.mute }]}>{bfDW4 !== null ? `${bfDW4}%` : '–'}</Text>
                  </View>
                  {ecartMax !== null && (
                    <View style={[s.rowBetween, { marginTop: Sp[3], paddingTop: Sp[3], borderTopWidth: 1, borderTopColor: Clr.white5 }]}>
                      <Text style={[s.xsLabel, { color: theme.mute }]}>ÉCART MAX</Text>
                      <Text style={[s.monoBold, { color: ecartMax > 3 ? theme.statusWarn : theme.statusOk }]}>{ecartMax}%</Text>
                    </View>
                  )}
                </Card>
              );
            })()}
          </View>

    </>
  );
}

export function SkinfoldMatrixSection({ m }: { m: MensurationState }) {
  const { theme, measureStore, getWeightKg, handleDeleteMeasurement } = m;
  return (
    <>
          <View style={{ marginBottom: Sp[10] }}>
            <Heading level={4} mono subtitle="Récupération Chrono" style={{ marginBottom: Sp[6] }}>HISTORIQUE DES CAPTURES</Heading>
            <View style={{ gap: Sp[3] }}>
              {measureStore.history.slice(-5).reverse().map((h) => (
                <Card key={h.date} variant="flat" style={[s.row, s.cardFlat, { gap: Sp[3], padding: Sp[4] }]}>
                  <View style={{ width: 40, height: 40, borderRadius: 9999, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[s.monoSm, { color: theme.mute }]}>{h.date.split('-').slice(1).join('/')}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={s.baselineRow}>
                      <Text style={{ fontSize: Fs.t20, fontWeight: Fw.display, color: theme.title, fontFamily: FontMono }}>{getWeightKg(h.date) || '—'}</Text>
                      <Text style={[s.unit, { fontSize: Fs.sm, color: theme.mute }]}>KG</Text>
                    </View>
                  </View>
                  <View style={{ width: 1, height: 32, backgroundColor: Clr.white5 }} />
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <View style={s.baselineRow}>
                      <Text style={{ fontSize: Fs.t20, fontWeight: Fw.display, color: theme.selected, fontFamily: FontMono }}>{h.body_fat_pct}</Text>
                      <Text style={[s.unit, { fontSize: Fs.sm, color: theme.mute }]}>%</Text>
                    </View>
                  </View>
                  <Touch onPress={() => handleDeleteMeasurement(h.date)} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
                    <X size={14} color={theme.mute} />
                  </Touch>
                </Card>
              ))}
            </View>
          </View>
    </>
  );
}
