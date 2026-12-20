import { useState, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, Modal, Alert } from 'react-native';
import { X, Plus, Search } from 'lucide-react-native';
import { Card } from '../../components/ui/Card';
import { Touch } from '../../components/ui/Touch';
import { L } from '../../constants/labels';
import { saveCustomFood, searchFoods, getRecentFoods, type FoodEntry } from '../../utils/nutritionData';
import { useTheme } from '../../hooks/useTheme';
import { FontMono } from '../../constants/typography';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput, FlatList } from './inputs';
import { calcMacros } from './helpers';
import { sn } from './styles';

interface AddModalProps {
 visible: boolean;
 mealLabel?: string | undefined;
 foodsReady: boolean;
 onClose: () => void;
 onAdd: (food: FoodEntry, grams: number, timeHHMM: string | undefined) => void;
}

export function MacroPreview({ preview }: { preview: { kcal: number; p: number; c: number; f: number } }) {
 const theme = useTheme();
 const cells: Array<[string, number, boolean]> = [
 ['KCAL', preview.kcal, true],
 ['P', preview.p, false],
 ['G', preview.c, false],
 ['L', preview.f, false],
 ];
 return (
 <Card style={{ backgroundColor: Clr.white5, borderColor: Clr.gold20, padding: Sp[5] }}>
 <Text style={[sn.label, { color: theme.selected, marginBottom: Sp[3] }]}>APERÇU MACROS</Text>
 <View style={{ flexDirection: 'row', gap: Sp[2] }}>
 {cells.map(([k, v, gold]) => (
 <View key={k} style={[sn.macroBox, { backgroundColor: theme.surface }]}>
 <Text style={[sn.xs, { color: gold ? theme.selected : theme.mute, marginBottom: Sp[1] }]}>{k}</Text>
 <Text style={{ fontSize: Fs.body, fontFamily: FontMono, fontWeight: Fw.value, color: theme.title }}>{v}</Text>
 </View>
 ))}
 </View>
 </Card>
 );
}

export function AddMealModal({ visible, mealLabel: _mealLabel, foodsReady, onClose, onAdd }: AddModalProps) {
 const theme = useTheme();
 const [query, setQuery] = useState('');
 const [selected, setSelected] = useState<FoodEntry | null>(null);
 const [grams, setGrams] = useState('100');
 const [time, setTime] = useState('');
 const [customMode, setCustomMode] = useState(false);
 const [customName, setCustomName] = useState('');
 const [customKcal, setCustomKcal] = useState('');
 const [customP, setCustomP] = useState('');
 const [customC, setCustomC] = useState('');
 const [customF, setCustomF] = useState('');

 useEffect(() => {
 if (!visible) {
 setQuery('');
 setSelected(null);
 setGrams('100');
 setTime('');
 setCustomMode(false);
 setCustomName(''); setCustomKcal(''); setCustomP(''); setCustomC(''); setCustomF('');
 }
 }, [visible]);

 const results = useMemo<FoodEntry[]>(() => {
 if (!foodsReady) return [];
 if (!query.trim()) return getRecentFoods().slice(0, 10);
 return searchFoods(query).slice(0, 30);
 }, [query, foodsReady]);

 const gramsNum = parseFloat(grams);
 const preview = selected && gramsNum > 0 ? calcMacros(selected, gramsNum) : null;
 const timeValid = !time.trim() || /^\d{2}:\d{2}$/.test(time.trim());

 const handleSubmit = () => {
 if (!selected) return;
 if (!gramsNum || gramsNum <= 0) { Alert.alert('Erreur', 'Grammes invalides'); return; }
 if (!timeValid) { Alert.alert('Erreur', 'Heure invalide (format HH:MM)'); return; }
 const t = time.trim() ? time.trim() : undefined;
 onAdd(selected, gramsNum, t);
 };

 const handleCustomSubmit = () => {
 const kcalNum = parseFloat(customKcal);
 if (!customName.trim() || isNaN(kcalNum) || kcalNum <= 0) { Alert.alert('Erreur', 'Nom et kcal requis'); return; }
 const pNum = parseFloat(customP) || 0;
 const cNum = parseFloat(customC) || 0;
 const fNum = parseFloat(customF) || 0;
 const customFood: FoodEntry = {
 id: `custom-${Date.now()}`,
 n: customName.trim().toUpperCase(),
 kcal: Math.round(kcalNum),
 p: Math.round(pNum * 10) / 10,
 c: Math.round(cNum * 10) / 10,
 f: Math.round(fNum * 10) / 10,
 halal: true,
 };
 const t = time.trim() ? time.trim() : undefined;
 void saveCustomFood(customFood);
 onAdd(customFood, 100, t);
 };

 const mealLabel = _mealLabel ?? 'REPAS';

 return (
 <Modal visible={visible} transparent animationType="fade">
 <View style={[sn.sheetOverlay, { backgroundColor: theme.overlay }]}>
 <View style={[sn.sheet, { backgroundColor: theme.surface }]}>
 <View style={sn.grabberWrap}><View style={sn.grabber} /></View>

 <View style={[sn.rowBetween, { paddingHorizontal: Sp[6], paddingBottom: Sp[4], borderBottomWidth: 1, borderBottomColor: Clr.white5 }]}>
 <View>
 <Text style={[sn.label, { color: theme.selected, marginBottom: Sp[1] }]}>AJOUTER · {mealLabel}</Text>
 <Text style={{ fontSize: Fs.t20, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_4 }}>{selected ? selected.n : 'CHOISIR ALIMENT'}</Text>
 </View>
 <Touch onPress={onClose} style={{ width: 40, height: 40, backgroundColor: Clr.white5, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Clr.white10 }}>
 <X size={18} color={theme.mute} />
 </Touch>
 </View>

 {!selected ? (
 <View style={{ padding: Sp[6] }}>
 {/* N2: Custom aliment toggle */}
 <View style={{ flexDirection: 'row', gap: Sp[2], marginBottom: Sp[4] }}>
 <Touch onPress={() => setCustomMode(false)} style={{ flex: 1, paddingVertical: Sp[2], borderWidth: 1, alignItems: 'center', backgroundColor: !customMode ? Clr.gold12 : Clr.white5, borderColor: !customMode ? theme.selected : Clr.white5 }}>
 <Text style={[sn.xs, { color: !customMode ? theme.selected : theme.mute }]}>CATALOGUE</Text>
 </Touch>
 <Touch onPress={() => setCustomMode(true)} style={{ flex: 1, paddingVertical: Sp[2], borderWidth: 1, alignItems: 'center', backgroundColor: customMode ? Clr.gold12 : Clr.white5, borderColor: customMode ? theme.selected : Clr.white5 }}>
 <Text style={[sn.xs, { color: customMode ? theme.selected : theme.mute }]}>ALIMENT CUSTOM</Text>
 </Touch>
 </View>
 {customMode ? (
 <View style={{ gap: Sp[3] }}>
 <TextInput style={[sn.fieldSm, { backgroundColor: theme.bg, color: theme.title }]} placeholder="NOM DE L'ALIMENT" placeholderTextColor={Clr.white20} value={customName} onChangeText={setCustomName} />
 <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Sp[2] }}>
 <TextInput style={[sn.fieldSm, sn.half, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="KCAL /100G" placeholderTextColor={Clr.white20} value={customKcal} onChangeText={setCustomKcal} keyboardType="decimal-pad" />
 <TextInput style={[sn.fieldSm, sn.half, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="PROTÉINES G" placeholderTextColor={Clr.white20} value={customP} onChangeText={setCustomP} keyboardType="decimal-pad" />
 <TextInput style={[sn.fieldSm, sn.half, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="GLUCIDES G" placeholderTextColor={Clr.white20} value={customC} onChangeText={setCustomC} keyboardType="decimal-pad" />
 <TextInput style={[sn.fieldSm, sn.half, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="LIPIDES G" placeholderTextColor={Clr.white20} value={customF} onChangeText={setCustomF} keyboardType="decimal-pad" />
 </View>
 <TextInput style={[sn.fieldSm, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]} placeholder="HEURE (OPTIONNEL, ex: 13:30)" placeholderTextColor={Clr.white20} value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" />
 <Touch onPress={handleCustomSubmit} style={{ height: 56, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.label, { color: Clr.black }]}>AJOUTER ALIMENT CUSTOM</Text>
 </Touch>
 </View>
 ) : (
 <>
 <View style={[sn.row, { gap: Sp[3], backgroundColor: theme.bg, borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[4], paddingVertical: Sp[3], marginBottom: Sp[4] }]}>
 <Search size={16} color={theme.mute} />
 <TextInput style={{ flex: 1, fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, backgroundColor: 'transparent' }} placeholder="RECHERCHER ALIMENT..." placeholderTextColor={Clr.white20} value={query} onChangeText={setQuery} autoFocus />
 </View>

 {!foodsReady && (
 <View style={{ alignItems: 'center', paddingVertical: Sp[8] }}>
 <Text style={[sn.md, { color: theme.mute }]}>CHARGEMENT BASE...</Text>
 </View>
 )}

 {foodsReady && !query.trim() && results.length > 0 && (
 <View style={{ marginBottom: Sp[2] }}>
 <Text style={[sn.xs, { color: theme.selected, marginBottom: Sp[1] }]}>RÉCENTS</Text>
 </View>
 )}
 {foodsReady && !query.trim() && results.length === 0 && (
 <View style={{ alignItems: 'center', paddingVertical: Sp[8] }}>
 <Text style={[sn.md, { color: theme.mute }]}>TAPEZ POUR RECHERCHER</Text>
 </View>
 )}
 {foodsReady && query.trim() && results.length === 0 && (
 <View style={{ alignItems: 'center', paddingVertical: Sp[8] }}>
 <Text style={[sn.md, { color: theme.mute }]}>AUCUN RÉSULTAT</Text>
 </View>
 )}

 <FlatList
 data={results}
 keyExtractor={(item: FoodEntry) => item.id}
 style={{ maxHeight: 360 }}
 renderItem={({ item }: { item: FoodEntry }) => (
 <Touch onPress={() => setSelected(item)} style={{ width: '100%', marginBottom: Sp[2] }}>
 <View style={[sn.rowBetween, { backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5, paddingHorizontal: Sp[4], paddingVertical: Sp[3] }]}>
 <View style={{ flex: 1 }}>
 <Text style={{ fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_35 }}>{item.n}</Text>
 <Text style={[sn.sm, { color: theme.mute, marginTop: Sp[1], fontFamily: FontMono, fontWeight: Fw.display }]}>{item.kcal} KCAL · P{item.p} · G{item.c} · L{item.f} / 100G</Text>
 </View>
 <View style={{ width: 32, height: 32, backgroundColor: Clr.gold12, borderWidth: 1, borderColor: Clr.gold20, alignItems: 'center', justifyContent: 'center' }}>
 <Plus size={16} color={theme.selected} />
 </View>
 </View>
 </Touch>
 )}
 />
 </>
 )}
 </View>
 ) : (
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
 <Touch onPress={() => setSelected(null)} style={{ height: 40, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.sm, { color: theme.mute }]}>← CHANGER D'ALIMENT</Text>
 </Touch>
 </View>
 </ScrollView>
 )}

 {selected && (
 <View style={{ paddingHorizontal: Sp[6], paddingVertical: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white5 }}>
 <Touch onPress={handleSubmit} style={{ height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.md, { color: Clr.black }]}>AJOUTER</Text>
 </Touch>
 </View>
 )}
 </View>
 </View>
 </Modal>
 );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────
