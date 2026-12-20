import { View, Text } from 'react-native';
import type { CircumferenceKey } from '../../data/schemas/anthropo/measurement';
import { BodyMeasureSvg, BODY_MEASURES } from '../../components/BodyMeasureSvg';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { median } from './helpers';
import { s } from './styles';
import type { MensurationState } from './useMensuration';

export function BodyMapSection({ m }: { m: MensurationState }) {
  const { theme, selectedPart, setSelectedPart, inputValue, setInputValue, todayStr, selectedDate, shiftDate, currentEntry, handlePartPress, saveMeasurement } = m;
  return (
    <>
          {/* ─── CARTOGRAPHIE CORPORELLE ─── */}
          <View style={{ marginBottom: Sp[10] }}>
            {/* Date selector */}
            <View style={[s.rowBetween, { marginBottom: Sp[5], paddingHorizontal: Sp[1] }]}>
              <Heading level={4} mono subtitle="Cliquer une ligne pour saisir" style={{ marginBottom: 0 }}>MENSURATIONS</Heading>
              <View style={[s.row, { gap: Sp[2], backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[2], paddingVertical: Sp[1] }]}>
                <Touch onPress={() => shiftDate(-1)} style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                  <ChevronLeft size={14} color={theme.mute} />
                </Touch>
                <Text style={[s.monoSm, { color: theme.selected }]}>{selectedDate === todayStr ? 'AUJOURD\'HUI' : selectedDate.split('-').slice(1).join('/')}</Text>
                <Touch onPress={() => shiftDate(1)} style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center', opacity: selectedDate === todayStr ? 0.2 : 1 }}>
                  <ChevronRight size={14} color={theme.mute} />
                </Touch>
              </View>
            </View>

            {/* SVG body + inline input panel */}
            <View style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white8, padding: Sp[4], marginBottom: Sp[4] }}>
              <BodyMeasureSvg
                measurements={Object.fromEntries(
                  Object.entries(currentEntry.circumferences ?? {}).map(([k, v]) => [k, v ? median(v) : 0])
                )}
                selectedKey={selectedPart}
                onSelect={handlePartPress}
              />
            </View>

            {/* Inline input panel — shows when a line is selected */}
            {selectedPart && (() => {
              const measure = BODY_MEASURES.find(m => m.key === selectedPart);
              return (
                <View style={{ borderWidth: 1, borderColor: Clr.gold30, backgroundColor: Clr.gold5, padding: Sp[5], marginBottom: Sp[4] }}>
                  <View style={[s.row, { gap: Sp[4] }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.xsLabel, { color: theme.selected, letterSpacing: Ls.md_03, marginBottom: Sp[1] }]}>{measure?.label ?? selectedPart}</Text>
                      <View style={s.baselineRow}>
                        <TextInput
                          style={{ fontSize: Fs.t36, fontWeight: Fw.display, color: theme.selected, fontFamily: FontMono, flex: 1 }}
                          autoFocus
                          keyboardType="decimal-pad"
                          value={inputValue}
                          onChangeText={setInputValue}
                          placeholder="00.0"
                          placeholderTextColor={Clr.gold20}
                          onSubmitEditing={saveMeasurement}
                        />
                        <Text style={{ fontSize: Fs.body, fontWeight: Fw.display, color: theme.selected, fontFamily: FontMono, opacity: 0.6 }}>CM</Text>
                      </View>
                    </View>
                    <View style={{ gap: Sp[2] }}>
                      <Touch onPress={saveMeasurement} style={{ width: 48, height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: Fs.sm, fontWeight: Fw.display, color: Clr.black, fontFamily: FontMono }}>OK</Text>
                      </Touch>
                      <Touch onPress={() => setSelectedPart(null)} style={{ width: 48, height: 48, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
                        <X size={14} color={theme.mute} />
                      </Touch>
                    </View>
                  </View>
                </View>
              );
            })()}

            {/* Measurement chips — quick overview */}
            <View style={s.grid3}>
              {BODY_MEASURES.map(({ key, label }) => {
                const triple = currentEntry.circumferences?.[key as CircumferenceKey];
                const val = triple ? median(triple) : undefined;
                const active = selectedPart === key;
                const hasVal = val !== undefined && val > 0;
                return (
                  <Touch
                    key={key}
                    onPress={() => handlePartPress(key)}
                    style={[s.grid3Item, { padding: Sp[3], borderWidth: 1, borderColor: active ? theme.selected : hasVal ? Clr.white10 : Clr.white5, backgroundColor: active ? Clr.gold10 : hasVal ? Clr.white3 : 'transparent' }]}
                  >
                    <Text style={[s.xxsLabel, { color: active ? theme.selected : theme.mute, marginBottom: Sp[1] }]}>{label}</Text>
                    <Text style={{ fontSize: Fs.base, fontWeight: Fw.display, fontFamily: FontMono, color: active ? theme.selected : hasVal ? theme.title : Clr.white15 }}>
                      {hasVal ? `${val}` : '--'}<Text style={{ fontSize: Fs.xs, opacity: 0.6 }}> cm</Text>
                    </Text>
                  </Touch>
                );
              })}
            </View>
          </View>

    </>
  );
}
