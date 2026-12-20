import React, { useState } from 'react';
import { View, Text, Modal } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { sp } from './styles';

export function EventModal({ visible, initial, defaultDate, categories, onClose, onSave }: any) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState('perso');
  const [time, setTime] = useState('12:00');
  const [reminder, setReminder] = useState(0);
  React.useEffect(() => { if (visible) { setTitle(initial?.title || ''); setCat(initial?.category || 'perso'); setTime(initial?.time || '12:00'); setReminder(initial?.reminder || 0); } }, [visible, initial]);
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={{ flex: 1, backgroundColor: Clr.black70, justifyContent: 'flex-end' }}>
        <View style={[sp.sheet, { backgroundColor: theme.surface }]}>
          <View style={{ width: 48, height: 1, alignSelf: 'center', marginBottom: Sp[6], backgroundColor: theme.border }} />
          <Heading level={2} subtitle="Paramètres du Segment" style={{ alignItems: 'center', marginBottom: Sp[12] }}>PLANIFICATION</Heading>
          <View style={{ gap: Sp[8] }}>
            <View>
              <Text style={[sp.fieldLabel, { color: theme.mute }]}>Identifiant de Mission</Text>
              <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, padding: Sp[5], color: theme.title, fontWeight: Fw.value, fontSize: Fs.base }} value={title} onChangeText={setTitle} placeholder="TITRE DE L'OPÉRATION..." placeholderTextColor={theme.mute} />
            </View>
            <View style={[sp.row, { gap: Sp[6], alignItems: 'flex-start' }]}>
              <View style={{ flex: 1 }}>
                <Text style={[sp.fieldLabel, { color: theme.mute }]}>Heure de Lancement</Text>
                <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, padding: Sp[5], color: theme.title, fontFamily: FontMono, textAlign: 'center', fontSize: Fs.t18 }} value={time} onChangeText={setTime} placeholder="12:00" placeholderTextColor={theme.mute} keyboardType="numbers-and-punctuation" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[sp.fieldLabel, { color: theme.mute }]}>Anticipation</Text>
                <Touch style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, height: 64, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: theme.selected, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>{reminder > 0 ? `${reminder}M` : 'OFF'}</Text></Touch>
              </View>
            </View>
            <View>
              <Text style={[sp.fieldLabel, { color: theme.mute, marginBottom: Sp[4] }]}>Classification Stratégique</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Sp[2] }}>
                {Object.entries(categories).map(([k, c]: [any, any]) => (
                  <Touch key={k} style={{ paddingHorizontal: Sp[4], paddingVertical: Sp[2], borderWidth: 1, borderColor: cat === k ? `${theme.title}4D` : 'transparent', opacity: cat === k ? 1 : 0.4, backgroundColor: cat === k ? Clr.white6 : theme.surface }} onPress={() => setCat(k)}>
                    <View style={[sp.row, { gap: Sp[2] }]}>
                      <View style={{ width: 8, height: 8, backgroundColor: c.c }} />
                      <Text style={{ fontSize: Fs.xs, fontWeight: Fw.display, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.xs_02, fontFamily: FontMono }}>{c.l}</Text>
                    </View>
                  </Touch>
                ))}
              </View>
            </View>
            <View style={[sp.row, { gap: Sp[4], paddingTop: Sp[4] }]}>
              <Touch onPress={onClose} style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>Abandonner</Text></Touch>
              <Touch onPress={() => onSave({ title, date: defaultDate, category: cat, time, reminder })} style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.selected }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: Clr.black, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>Initialiser</Text></Touch>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
