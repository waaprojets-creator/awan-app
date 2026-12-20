import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Modal, Alert } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { ds } from '../../utils/storage';
import type { AnthropoProfileLatest } from '../../data/schemas/anthropo/userProfile';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';
import { TextInput } from './inputs';

// ─── ProfileEditorModal ───────────────────────────────────────────────────────

interface ProfileEditorModalProps {
  visible: boolean;
  existing: AnthropoProfileLatest | null;
  onClose: () => void;
  onSave: (entry: AnthropoProfileLatest) => void;
}

export function ProfileEditorModal({ visible, existing, onClose, onSave }: ProfileEditorModalProps) {
  const theme = useTheme();
  const [sex, setSex] = useState<'male' | 'female'>(existing?.sex ?? 'male');
  const [birthDate, setBirthDate] = useState(existing?.birthDate ?? '1990-01-01');
  const [heightCm, setHeightCm] = useState(existing?.heightCm ? String(existing.heightCm) : '');
  const [boneStructure, setBoneStructure] = useState<'small' | 'medium' | 'large' | undefined>(existing?.boneStructure);
  const [armLeft, setArmLeft] = useState(existing?.armLengthCm?.left ? String(existing.armLengthCm.left) : '');
  const [armRight, setArmRight] = useState(existing?.armLengthCm?.right ? String(existing.armLengthCm.right) : '');
  const [legLeft, setLegLeft] = useState(existing?.legLengthCm?.left ? String(existing.legLengthCm.left) : '');
  const [legRight, setLegRight] = useState(existing?.legLengthCm?.right ? String(existing.legLengthCm.right) : '');

  useEffect(() => {
    if (visible) {
      setSex(existing?.sex ?? 'male');
      setBirthDate(existing?.birthDate ?? '1990-01-01');
      setHeightCm(existing?.heightCm ? String(existing.heightCm) : '');
      setBoneStructure(existing?.boneStructure);
      setArmLeft(existing?.armLengthCm?.left ? String(existing.armLengthCm.left) : '');
      setArmRight(existing?.armLengthCm?.right ? String(existing.armLengthCm.right) : '');
      setLegLeft(existing?.legLengthCm?.left ? String(existing.legLengthCm.left) : '');
      setLegRight(existing?.legLengthCm?.right ? String(existing.legLengthCm.right) : '');
    }
  }, [visible, existing]);

  const handleSave = () => {
    const h = parseFloat(heightCm.replace(',', '.'));
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || isNaN(h) || h <= 0) {
      Alert.alert('Erreur', 'Date de naissance (AAAA-MM-JJ) et taille requises');
      return;
    }
    const today = ds();
    const aL = parseFloat(armLeft.replace(',', '.'));
    const aR = parseFloat(armRight.replace(',', '.'));
    const lL = parseFloat(legLeft.replace(',', '.'));
    const lR = parseFloat(legRight.replace(',', '.'));
    const entry: AnthropoProfileLatest = {
      v: 1 as const,
      date: existing?.date ?? today,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      sex,
      birthDate,
      heightCm: h,
      savedAt: Date.now(),
      ...(boneStructure ? { boneStructure } : {}),
      ...((!isNaN(aL) && aL > 0) || (!isNaN(aR) && aR > 0) ? {
        armLengthCm: {
          ...(!isNaN(aL) && aL > 0 ? { left: aL } : {}),
          ...(!isNaN(aR) && aR > 0 ? { right: aR } : {}),
        },
      } : {}),
      ...((!isNaN(lL) && lL > 0) || (!isNaN(lR) && lR > 0) ? {
        legLengthCm: {
          ...(!isNaN(lL) && lL > 0 ? { left: lL } : {}),
          ...(!isNaN(lR) && lR > 0 ? { right: lR } : {}),
        },
      } : {}),
    };
    onSave(entry);
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: Clr.black60 }}>
        <View style={{ backgroundColor: theme.surface, maxHeight: '88%' }}>
          <View style={{ height: 4, width: 40, backgroundColor: Clr.white10, borderRadius: 2, alignSelf: 'center', marginTop: Sp[3], marginBottom: Sp[4] }} />
          <View style={{ paddingHorizontal: Sp[6], paddingBottom: Sp[4], borderBottomWidth: 1, borderBottomColor: Clr.white5 }}>
            <Text style={{ fontSize: Fs.xs, color: theme.selected, letterSpacing: Ls.t1_5, marginBottom: Sp[1] }}>ANTHROPOMÉTRIE</Text>
            <Text style={{ fontSize: Fs.t20, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_4 }}>PROFIL PHYSIQUE</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding: Sp[6], paddingBottom: Sp[8], gap: Sp[5] }}>
            {/* Sexe */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>SEXE</Text>
              <View style={{ flexDirection: 'row', gap: Sp[2] }}>
                {([{ k: 'male', l: 'HOMME' }, { k: 'female', l: 'FEMME' }] as Array<{ k: 'male' | 'female'; l: string }>).map(opt => {
                  const active = sex === opt.k;
                  return (
                    <Touch key={opt.k} onPress={() => setSex(opt.k)} style={{ flex: 1, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? Clr.gold12 : Clr.white5, borderColor: active ? `${theme.selected}66` : Clr.white5 }}>
                      <Text style={{ fontSize: Fs.sm, fontWeight: Fw.value, color: active ? theme.selected : theme.mute }}>{opt.l}</Text>
                    </Touch>
                  );
                })}
              </View>
            </View>
            {/* Date de naissance */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>DATE DE NAISSANCE (AAAA-MM-JJ)</Text>
              <TextInput style={{ height: 48, paddingHorizontal: Sp[4], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={birthDate} onChangeText={setBirthDate} placeholder="1990-01-01" placeholderTextColor={Clr.grey50} keyboardType="numeric" />
            </View>
            {/* Taille */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>TAILLE (CM)</Text>
              <TextInput style={{ height: 48, paddingHorizontal: Sp[4], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={heightCm} onChangeText={setHeightCm} placeholder="175" placeholderTextColor={Clr.grey50} keyboardType="decimal-pad" />
            </View>
            {/* Ossature */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>OSSATURE</Text>
              <View style={{ flexDirection: 'row', gap: Sp[2] }}>
                {([{ k: 'small', l: 'FINE' }, { k: 'medium', l: 'MOYENNE' }, { k: 'large', l: 'LARGE' }] as Array<{ k: 'small' | 'medium' | 'large'; l: string }>).map(opt => {
                  const active = boneStructure === opt.k;
                  return (
                    <Touch key={opt.k} onPress={() => setBoneStructure(active ? undefined : opt.k)} style={{ flex: 1, height: 40, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? Clr.gold12 : Clr.white5, borderColor: active ? `${theme.selected}66` : Clr.white5 }}>
                      <Text style={{ fontSize: Fs.xs, fontWeight: Fw.value, color: active ? theme.selected : theme.mute }}>{opt.l}</Text>
                    </Touch>
                  );
                })}
              </View>
            </View>
            {/* Longueur bras */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>LONGUEUR BRAS (CM)</Text>
              <View style={{ flexDirection: 'row', gap: Sp[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, marginBottom: Sp[1.5] }}>GAUCHE</Text>
                  <TextInput style={{ height: 44, paddingHorizontal: Sp[3], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={armLeft} onChangeText={setArmLeft} placeholder="--" placeholderTextColor={Clr.grey40} keyboardType="decimal-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, marginBottom: Sp[1.5] }}>DROITE</Text>
                  <TextInput style={{ height: 44, paddingHorizontal: Sp[3], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={armRight} onChangeText={setArmRight} placeholder="--" placeholderTextColor={Clr.grey40} keyboardType="decimal-pad" />
                </View>
              </View>
            </View>
            {/* Longueur jambe */}
            <View>
              <Text style={{ fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t1_5, marginBottom: Sp[2] }}>LONGUEUR JAMBE (CM)</Text>
              <View style={{ flexDirection: 'row', gap: Sp[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, marginBottom: Sp[1.5] }}>GAUCHE</Text>
                  <TextInput style={{ height: 44, paddingHorizontal: Sp[3], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={legLeft} onChangeText={setLegLeft} placeholder="--" placeholderTextColor={Clr.grey40} keyboardType="decimal-pad" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: Fs.xs, color: theme.mute, marginBottom: Sp[1.5] }}>DROITE</Text>
                  <TextInput style={{ height: 44, paddingHorizontal: Sp[3], backgroundColor: theme.bg, color: theme.title, fontSize: Fs.md, borderWidth: 1, borderColor: Clr.white10 }} value={legRight} onChangeText={setLegRight} placeholder="--" placeholderTextColor={Clr.grey40} keyboardType="decimal-pad" />
                </View>
              </View>
            </View>
          </ScrollView>
          <View style={{ paddingHorizontal: Sp[6], paddingVertical: Sp[4], borderTopWidth: 1, borderTopColor: Clr.white5, flexDirection: 'row', gap: Sp[3] }}>
            <Touch onPress={onClose} style={{ flex: 1, height: 48, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: Fs.sm, fontWeight: Fw.value, color: theme.mute }}>ANNULER</Text>
            </Touch>
            <Touch onPress={handleSave} style={{ flex: 1, height: 48, backgroundColor: theme.selected, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: Fs.sm, fontWeight: Fw.value, color: Clr.black }}>ENREGISTRER</Text>
            </Touch>
          </View>
        </View>
      </View>
    </Modal>
  );
}
