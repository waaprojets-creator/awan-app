import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Modal, Alert } from 'react-native';
import { X } from 'lucide-react-native';
import { Touch } from '../../components/ui/Touch';
import type { MealEntryLatest } from '../../data/schemas/nutrition/mealEntry';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { calcMacros } from './helpers';
import { MacroPreview } from './AddMealModal';
import { sn } from './styles';

interface EditModalProps {
 visible: boolean;
 entry: MealEntryLatest | null;
 onClose: () => void;
 onUpdate: (entry: MealEntryLatest, grams: number, timeHHMM: string | undefined) => void;
}

export function EditMealModal({ visible, entry, onClose, onUpdate }: EditModalProps) {
 const theme = useTheme();
 const [grams, setGrams] = useState('');
 const [time, setTime] = useState('');

 useEffect(() => {
 if (entry) {
 setGrams(String(entry.grams ?? 100));
 setTime(entry.timeHHMM ?? '');
 }
 }, [entry]);

 if (!entry) {
 return (
 <Modal visible={visible} transparent animationType="fade">
 <View />
 </Modal>
 );
 }

 const gramsNum = parseFloat(grams);
 const base100 = entry.grams && entry.grams > 0
 ? { kcal: (entry.kcal / entry.grams) * 100, p: (entry.p / entry.grams) * 100, c: (entry.c / entry.grams) * 100, f: (entry.f / entry.grams) * 100 }
 : { kcal: entry.kcal, p: entry.p, c: entry.c, f: entry.f };
 const preview = gramsNum > 0 ? calcMacros(base100, gramsNum) : null;
 const timeValid = !time.trim() || /^\d{2}:\d{2}$/.test(time.trim());

 const handleSubmit = () => {
 if (!gramsNum || gramsNum <= 0) { Alert.alert('Erreur', 'Grammes invalides'); return; }
 if (!timeValid) { Alert.alert('Erreur', 'Heure invalide (format HH:MM)'); return; }
 const t = time.trim() ? time.trim() : undefined;
 onUpdate(entry, gramsNum, t);
 };

 return (
 <Modal visible={visible} transparent animationType="fade">
 <View style={[sn.sheetOverlay, { backgroundColor: theme.overlay }]}>
 <View style={[sn.sheet, { backgroundColor: theme.surface }]}>
 <View style={sn.grabberWrap}><View style={sn.grabber} /></View>

 <View style={[sn.rowBetween, { paddingHorizontal: Sp[6], paddingBottom: Sp[4], borderBottomWidth: 1, borderBottomColor: Clr.white5 }]}>
 <View>
 <Text style={[sn.label, { color: theme.selected, marginBottom: Sp[1] }]}>MODIFIER ENTRÉE</Text>
 <Text style={{ fontSize: Fs.t20, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_4 }}>{entry.name}</Text>
 </View>
 <Touch onPress={onClose} style={{ width: 40, height: 40, backgroundColor: Clr.white5, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Clr.white10 }}>
 <X size={18} color={theme.mute} />
 </Touch>
 </View>

 <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ padding: Sp[6], paddingBottom: Sp[8] }}>
 <View style={{ gap: Sp[4] }}>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>QUANTITÉ (G)</Text>
 <TextInput style={[sn.field, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="100" placeholderTextColor={Clr.stone} value={grams} onChangeText={setGrams} keyboardType="decimal-pad" />
 </View>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>HEURE (OPTIONNEL)</Text>
 <TextInput style={[sn.field, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="13:30" placeholderTextColor={Clr.stone} value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" />
 </View>
 {preview && <MacroPreview preview={preview} />}
 </View>
 </ScrollView>

 <View style={{ paddingHorizontal: Sp[6], paddingVertical: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white5 }}>
 <Touch onPress={handleSubmit} style={{ height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.md, { color: Clr.black }]}>METTRE À JOUR</Text>
 </Touch>
 </View>
 </View>
 </View>
 </Modal>
 );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
