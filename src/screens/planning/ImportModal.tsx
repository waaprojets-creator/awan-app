import { useState } from 'react';
import { View, Text, Modal } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Heading } from '../../components/ui/Heading';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { sp } from './styles';

export function ImportModal({ visible, onClose, onImport }: any) {
  const theme = useTheme();
  const [json, setJson] = useState('');
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: Clr.black80, justifyContent: 'flex-end' }}>
        <View style={[sp.sheet, { backgroundColor: theme.surface }]}>
          <View style={{ width: 48, height: 1, alignSelf: 'center', marginBottom: Sp[6], backgroundColor: theme.border }} />
          <Heading level={2} subtitle="Base de Données Routines" style={{ alignItems: 'center', marginBottom: Sp[12] }}>IMPORTATION</Heading>
          <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.white5, padding: Sp[6], color: theme.title, fontFamily: FontMono, fontSize: Fs.t12, marginBottom: Sp[10], minHeight: 200, textAlignVertical: 'top' }} multiline value={json} onChangeText={setJson} placeholder="[{'name': 'Routine'}]" placeholderTextColor={theme.mute} />
          <View style={[sp.row, { gap: Sp[4] }]}>
            <Touch onPress={onClose} style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>Annuler</Text></Touch>
            <Touch onPress={() => onImport(json)} style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.selected }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: Clr.black, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>Exécuter Import</Text></Touch>
          </View>
        </View>
      </View>
    </Modal>
  );
}
