import { View, Text } from 'react-native';
import Svg from 'react-native-svg';
import { ds } from '../../utils/storage';
import { Card } from '../../components/ui/Card';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { SvgPolyline, SvgCircle } from './helpers';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function ProfileShortcutSection({ m }: { m: MensurationState }) {
  const { theme, anthropoStore, setShowProfileEditor, profileAge } = m;
  return (
    <>
          {/* Profil anthropométrique — raccourci édition */}
          <View style={{ marginBottom: Sp[8] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Sp[3] }}>
              <Heading level={4} mono subtitle="Données fixes" style={{ marginBottom: 0 }}>PROFIL</Heading>
              <Touch onPress={() => setShowProfileEditor(true)} style={{ paddingHorizontal: Sp[3], paddingVertical: Sp[1.5], borderWidth: 1, borderColor: theme.selected, backgroundColor: Clr.gold12 }}>
                <Text style={{ fontSize: Fs.xs, fontWeight: Fw.value, color: theme.selected, letterSpacing: Ls.t1 }}>ÉDITER</Text>
              </Touch>
            </View>
            {anthropoStore.latest ? (
              <Card variant="flat" style={{ padding: Sp[4], flexDirection: 'row', flexWrap: 'wrap', gap: Sp[3] }}>
                <View style={{ minWidth: 80 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1 }}>SEXE</Text>
                  <Text style={{ fontSize: Fs.md, fontWeight: Fw.value, color: theme.title }}>{anthropoStore.latest.sex === 'male' ? 'HOMME' : 'FEMME'}</Text>
                </View>
                <View style={{ minWidth: 80 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1 }}>ÂGE</Text>
                  <Text style={{ fontSize: Fs.md, fontWeight: Fw.value, color: theme.title }}>{profileAge} ans</Text>
                </View>
                <View style={{ minWidth: 80 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1 }}>TAILLE</Text>
                  <Text style={{ fontSize: Fs.md, fontWeight: Fw.value, color: theme.title }}>{anthropoStore.latest.heightCm} cm</Text>
                </View>
                {anthropoStore.latest.boneStructure && (
                  <View style={{ minWidth: 80 }}>
                    <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1 }}>OSSATURE</Text>
                    <Text style={{ fontSize: Fs.md, fontWeight: Fw.value, color: theme.title }}>{anthropoStore.latest.boneStructure === 'small' ? 'FINE' : anthropoStore.latest.boneStructure === 'medium' ? 'MOYENNE' : 'LARGE'}</Text>
                  </View>
                )}
              </Card>
            ) : (
              <Touch onPress={() => setShowProfileEditor(true)} style={{ padding: Sp[4], borderWidth: 1, borderColor: Clr.white10, backgroundColor: Clr.white5, alignItems: 'center' }}>
                <Text style={{ fontSize: Fs.sm, color: theme.mute }}>Aucun profil — Appuyer pour créer</Text>
              </Touch>
            )}
          </View>

    </>
  );
}

export function WeightEvolutionSection({ m }: { m: MensurationState }) {
  const { theme, weightFilter, setWeightFilter, weightSeries, weeklyTrend } = m;
  return (
    <>
          {/* S2.1 — Évolution du poids (SVG inline) */}
          <View style={{ marginBottom: Sp[10] }}>
            <View style={[s.rowBetween, { alignItems: 'flex-end', marginBottom: Sp[4], paddingHorizontal: Sp[1] }]}>
              <Heading level={4} mono subtitle="Courbe temporelle" style={{ marginBottom: 0 }}>ÉVOLUTION DU POIDS</Heading>
              <View style={[s.filterBox, { backgroundColor: theme.surface, borderColor: Clr.white5 }]}>
                {([30, 90, 365] as const).map(d => (
                  <Touch key={d} onPress={() => setWeightFilter(d)} style={[s.filterBtn, weightFilter === d && { backgroundColor: theme.selected }]}>
                    <Text style={[s.smLabel, { color: weightFilter === d ? Clr.black : theme.mute }]}>{d === 365 ? '1AN' : `${d}J`}</Text>
                  </Touch>
                ))}
              </View>
            </View>
            <Card variant="flat" style={[s.cardFlat, { padding: Sp[5] }]}>
              {weightSeries.length < 2 ? (
                <View style={{ height: 100, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={[s.mdLabel, { color: theme.mute }]}>Pas assez de données</Text>
                </View>
              ) : (() => {
                const ws = weightSeries;
                const xs = ws.map(e => new Date(e.date).getTime());
                const ys = ws.map(e => e.weight ?? 0);
                const minX = Math.min(...xs);
                const maxX = Math.max(...xs);
                const minY = Math.min(...ys);
                const maxY = Math.max(...ys);
                const rangeX = maxX - minX || 1;
                const rangeY = maxY - minY || 1;
                const points = ws.map((e, i) => {
                  const x = ((xs[i]! - minX) / rangeX) * 290 + 5;
                  const y = 90 - ((ys[i]! - minY) / rangeY) * 80;
                  return { x, y, v: ys[i]!, date: e.date };
                });
                const polyline = points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
                return (
                  <View>
                    <View style={[s.rowBetween, { alignItems: 'baseline', marginBottom: Sp[2] }]}>
                      <Text style={[s.monoSm, { color: theme.mute }]}>MIN {minY.toFixed(1)} KG</Text>
                      <Text style={[s.monoSm, { color: theme.mute }]}>MAX {maxY.toFixed(1)} KG</Text>
                    </View>
                    <View style={{ width: '100%', height: 100 }}>
                      <Svg width="100%" height={100} viewBox="0 0 300 100" preserveAspectRatio="none">
                        <SvgPolyline fill="none" stroke={theme.selected} strokeOpacity={0.7} strokeWidth={1.5} points={polyline} />
                        {points.map((p, i) => (
                          <SvgCircle key={i} cx={p.x} cy={p.y} r={3} fill={theme.selected} />
                        ))}
                      </Svg>
                    </View>
                    {/* S2.2 — Tendance hebdomadaire */}
                    {weeklyTrend && (
                      <View style={[s.rowBetween, { marginTop: Sp[4], paddingTop: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white5 }]}>
                        <Text style={[s.smLabel, { color: theme.mute }]}>Tendance 7J</Text>
                        {(() => {
                          const d = weeklyTrend.delta;
                          if (d === 0) {
                            return <Text style={[s.monoBold, { color: theme.mute }]}>→ Stable</Text>;
                          }
                          const isUp = d > 0;
                          const arrow = isUp ? '▲' : '▼';
                          const sign = isUp ? '+' : '−';
                          const color = isUp ? theme.danger : theme.statusOk;
                          return <Text style={[s.monoBold, { color }]}>{arrow} {sign}{Math.abs(d).toFixed(1)} kg</Text>;
                        })()}
                      </View>
                    )}
                  </View>
                );
              })()}
            </Card>
          </View>

    </>
  );
}

export function GoalsSection({ m }: { m: MensurationState }) {
  const { theme, targetWeightKg, setTargetWeightKg, targetBodyFatPct, setTargetBodyFatPct, goalProgress } = m;
  return (
    <>
          {/* S2.3 — Objectifs configurables */}
          <View style={{ marginBottom: Sp[10] }}>
            <Heading level={4} mono subtitle="Cibles opératives" style={{ marginBottom: Sp[6] }}>OBJECTIFS</Heading>
            <View style={[s.grid2, { marginBottom: Sp[4] }]}>
              <Card variant="flat" style={[s.cardWhite5, s.grid2Item, { padding: Sp[4] }]}>
                <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[2] }]}>Poids cible</Text>
                <View style={s.baselineRow}>
                  <TextInput style={[s.mediumInput, { color: theme.title, flex: 1 }]} keyboardType="numeric" value={targetWeightKg} onChangeText={setTargetWeightKg} placeholder="00.0" placeholderTextColor={Clr.grey50} />
                  <Text style={[s.unit, { color: theme.mute }]}>KG</Text>
                </View>
              </Card>
              <Card variant="flat" style={[s.cardWhite5, s.grid2Item, { padding: Sp[4] }]}>
                <Text style={[s.smLabel, { color: theme.selected, marginBottom: Sp[2] }]}>% Graisse cible</Text>
                <View style={s.baselineRow}>
                  <TextInput style={[s.mediumInput, { color: theme.title, flex: 1 }]} keyboardType="numeric" value={targetBodyFatPct} onChangeText={setTargetBodyFatPct} placeholder="00.0" placeholderTextColor={Clr.grey50} />
                  <Text style={[s.unit, { color: theme.mute }]}>%</Text>
                </View>
              </Card>
            </View>
            {goalProgress && (
              <Card variant="flat" style={[s.cardFlat, { padding: Sp[4] }]}>
                <View style={[s.rowBetween, { alignItems: 'baseline', marginBottom: Sp[2] }]}>
                  <Text style={[s.smLabel, { color: theme.mute }]}>Progression poids</Text>
                  <Text style={[s.monoBold, { color: theme.title }]}>{goalProgress.current.toFixed(1)} / {goalProgress.target.toFixed(1)} KG</Text>
                </View>
                <View style={{ height: 4, backgroundColor: Clr.white5, overflow: 'hidden' }}>
                  <View style={{ height: 4, width: `${goalProgress.pct}%`, backgroundColor: goalProgress.status === 'ok' ? theme.statusOk : goalProgress.status === 'warn' ? theme.statusWarn : theme.danger }} />
                </View>
                <Text style={[s.monoBold, { fontSize: Fs.xs, marginTop: Sp[2], textTransform: 'uppercase', letterSpacing: Ls.xs_02, color: goalProgress.status === 'ok' ? theme.statusOk : goalProgress.status === 'warn' ? theme.statusWarn : theme.danger }]}>Δ {goalProgress.diff.toFixed(1)} KG</Text>
              </Card>
            )}
          </View>

    </>
  );
}

export function WeightLogSection({ m }: { m: MensurationState }) {
  const { theme, weightStore, weightInput, setWeightInput } = m;
  return (
    <>
          {/* Log poids quotidien */}
          <View style={{ marginBottom: Sp[10] }}>
            <Heading level={4} mono subtitle="Suivi quotidien" style={{ marginBottom: Sp[6] }}>POIDS DU JOUR</Heading>
            <Card variant="flat" style={[s.cardFlat, { padding: Sp[5] }]}>
              <View style={[s.row, { gap: Sp[4], marginBottom: Sp[4] }]}>
                <TextInput style={[s.bigInput, { color: theme.title, width: 96 }]} keyboardType="numeric" value={weightInput} onChangeText={setWeightInput} placeholder={weightStore.todayEntry ? String(weightStore.todayEntry.weight) : '00.0'} placeholderTextColor={Clr.white20} />
                <Text style={[s.unit, { color: theme.mute }]}>KG</Text>
                <Touch
                  onPress={async () => {
                    const w = parseFloat(weightInput.replace(',', '.'));
                    if (isNaN(w) || w <= 0) return;
                    const today = ds(new Date());
                    const existing = weightStore.todayEntry;
                    const entry = existing
                      ? { ...existing, weight: w, savedAt: Date.now() }
                      : { v: 3 as const, date: today, savedAt: Date.now(), weight: w, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
                    await weightStore.add(entry);
                    setWeightInput('');
                  }}
                  style={{ backgroundColor: theme.selected, paddingHorizontal: Sp[4], paddingVertical: Sp[2] }}
                >
                  <Text style={[s.mdLabel, { color: Clr.black }]}>ENREGISTRER</Text>
                </Touch>
              </View>
              {weightStore.avg7d != null && (
                <View style={{ paddingTop: Sp[3], borderTopWidth: 1, borderTopColor: Clr.white5 }}>
                  <View style={s.rowBetween}>
                    <Text style={[s.smLabel, { color: theme.mute }]}>Moyenne 7j</Text>
                    <Text style={[s.monoBold, { color: theme.title }]}>{weightStore.avg7d.toFixed(1)} kg</Text>
                  </View>
                </View>
              )}
            </Card>
          </View>

    </>
  );
}
