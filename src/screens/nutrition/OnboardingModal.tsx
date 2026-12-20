import { useState } from 'react';
import { View, Text, ScrollView, Modal, Alert } from 'react-native';
import { CheckCircle } from 'lucide-react-native';
import { Touch } from '../../components/ui/Touch';
import { useTheme } from '../../hooks/useTheme';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';
import { type Activity, type Goal, type NutritionProfile, computeProfile, saveProfile } from './profile';
import { sn } from './styles';

interface OnboardingProps {
 onComplete: (profile: NutritionProfile) => void;
}

export function OnboardingModal({ onComplete }: OnboardingProps) {
 const theme = useTheme();
 const [step, setStep] = useState<1 | 2 | 3>(1);
 const [weight, setWeight] = useState('75');
 const [height, setHeight] = useState('175');
 const [age, setAge] = useState('25');
 const [sex, setSex] = useState<'male' | 'female'>('male');
 const [activity, setActivity] = useState<Activity>('moderate');
 const [goal, setGoal] = useState<Goal>('maintain');

 const handleSubmit = () => {
 const w = parseFloat(weight);
 const h = parseFloat(height);
 const a = parseInt(age, 10);
 if (!w || !h || !a) {
 Alert.alert('Erreur', 'Valeurs invalides');
 return;
 }
 const profile = computeProfile(w, h, a, activity, goal, sex);
 saveProfile(profile);
 onComplete(profile);
 };

 const canNext1 = !!weight && !!height && !!age;

 return (
 <Modal visible={true} transparent animationType="fade">
 <View style={[sn.sheetOverlay, { backgroundColor: theme.overlay }]}>
 <View style={[sn.sheet, { backgroundColor: theme.surface }]}>
 <View style={sn.grabberWrap}><View style={sn.grabber} /></View>

 <View style={{ paddingHorizontal: Sp[6], paddingBottom: Sp[4], borderBottomWidth: 1, borderBottomColor: Clr.white5 }}>
 <Text style={[sn.label, { color: theme.selected, marginBottom: Sp[1] }]}>CALIBRATION MÉTABOLIQUE · ÉTAPE {step}/3</Text>
 <Text style={{ fontSize: Fs.t20, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_4 }}>
 {step === 1 && 'PROFIL BIOMÉTRIQUE'}
 {step === 2 && "NIVEAU D'ACTIVITÉ"}
 {step === 3 && "OBJECTIF ÉNERGÉTIQUE"}
 </Text>
 </View>

 <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ padding: Sp[6], paddingBottom: Sp[8] }}>
 {step === 1 && (
 <View style={{ gap: Sp[4] }}>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>SEXE</Text>
 <View style={{ flexDirection: 'row', gap: Sp[2] }}>
 {([{ k: 'male', l: 'HOMME' }, { k: 'female', l: 'FEMME' }] as Array<{ k: 'male' | 'female'; l: string }>).map(opt => {
 const active = sex === opt.k;
 return (
 <Touch key={opt.k} onPress={() => setSex(opt.k)} style={{ flex: 1, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? Clr.gold12 : Clr.white5, borderColor: active ? `${theme.selected}66` : Clr.white5 }}>
 <Text style={[sn.md, { color: active ? theme.selected : theme.mute }]}>{opt.l}</Text>
 </Touch>
 );
 })}
 </View>
 </View>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>POIDS (KG)</Text>
 <TextInput style={[sn.field, { backgroundColor: theme.bg, color: theme.title }]} placeholder="75" placeholderTextColor={Clr.stone} value={weight} onChangeText={setWeight} keyboardType="numeric" />
 </View>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>TAILLE (CM)</Text>
 <TextInput style={[sn.field, { backgroundColor: theme.bg, color: theme.title }]} placeholder="175" placeholderTextColor={Clr.stone} value={height} onChangeText={setHeight} keyboardType="numeric" />
 </View>
 <View>
 <Text style={[sn.label, { color: theme.mute, marginBottom: Sp[2] }]}>ÂGE (ANS)</Text>
 <TextInput style={[sn.field, { backgroundColor: theme.bg, color: theme.title }]} placeholder="25" placeholderTextColor={Clr.stone} value={age} onChangeText={setAge} keyboardType="numeric" />
 </View>
 </View>
 )}

 {step === 2 && (
 <View style={{ gap: Sp[3] }}>
 {([
 { k: 'sedentary', l: 'SÉDENTAIRE', d: "Peu ou pas d'exercice" },
 { k: 'light', l: 'LÉGER', d: '1-3 sessions / semaine' },
 { k: 'moderate', l: 'MODÉRÉ', d: '3-5 sessions / semaine' },
 { k: 'active', l: 'ACTIF', d: '6-7 sessions / semaine' },
 { k: 'veryActive', l: 'TRÈS ACTIF', d: 'Quotidien + physique' },
 ] as Array<{ k: Activity; l: string; d: string }>).map((opt) => {
 const active = activity === opt.k;
 return (
 <Touch key={opt.k} onPress={() => setActivity(opt.k)} style={{ padding: Sp[4], borderWidth: 1, backgroundColor: active ? Clr.gold12 : Clr.white5, borderColor: active ? `${theme.selected}66` : Clr.white5 }}>
 <View style={sn.rowBetween}>
 <View>
 <Text style={[sn.md, { color: active ? theme.selected : theme.mute, marginBottom: Sp[1] }]}>{opt.l}</Text>
 <Text style={{ fontSize: Fs.t12, fontWeight: Fw.value, color: theme.title, opacity: 0.8 }}>{opt.d}</Text>
 </View>
 {active && <CheckCircle size={18} color={theme.selected} />}
 </View>
 </Touch>
 );
 })}
 </View>
 )}

 {step === 3 && (
 <View style={{ gap: Sp[3] }}>
 {([
 { k: 'lose', l: 'PERTE', d: '−300 kcal / jour' },
 { k: 'maintain', l: 'MAINTIEN', d: 'TDEE équilibré' },
 { k: 'gain', l: 'PRISE', d: '+300 kcal / jour' },
 ] as Array<{ k: Goal; l: string; d: string }>).map((opt) => {
 const active = goal === opt.k;
 return (
 <Touch key={opt.k} onPress={() => setGoal(opt.k)} style={{ padding: Sp[4], borderWidth: 1, backgroundColor: active ? Clr.gold12 : Clr.white5, borderColor: active ? `${theme.selected}66` : Clr.white5 }}>
 <View style={sn.rowBetween}>
 <View>
 <Text style={[sn.md, { color: active ? theme.selected : theme.mute, marginBottom: Sp[1] }]}>{opt.l}</Text>
 <Text style={{ fontSize: Fs.t12, fontWeight: Fw.value, color: theme.title, opacity: 0.8 }}>{opt.d}</Text>
 </View>
 {active && <CheckCircle size={18} color={theme.selected} />}
 </View>
 </Touch>
 );
 })}
 </View>
 )}
 </ScrollView>

 <View style={{ paddingHorizontal: Sp[6], paddingVertical: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white5, flexDirection: 'row', gap: Sp[3] }}>
 {step > 1 && (
 <Touch onPress={() => setStep((step - 1) as 1 | 2 | 3)} style={{ flex: 1, height: 48, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.md, { color: theme.mute }]}>RETOUR</Text>
 </Touch>
 )}
 {step < 3 ? (
 <Touch onPress={() => { if (step === 1 && !canNext1) return; setStep((step + 1) as 1 | 2 | 3); }} style={{ flex: 1, height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.md, { color: Clr.black }]}>CONTINUER</Text>
 </Touch>
 ) : (
 <Touch onPress={handleSubmit} style={{ flex: 1, height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
 <Text style={[sn.md, { color: Clr.black }]}>CALCULER & CONTINUER</Text>
 </Touch>
 )}
 </View>
 </View>
 </View>
 </Modal>
 );
}

// ─── Add / Edit Modal ─────────────────────────────────────────────────────────
