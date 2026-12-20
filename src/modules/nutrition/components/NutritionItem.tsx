import { Sp, Fs, Ls, Fw, Clr } from '../../../theme/tokens';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { useTheme } from '../../../hooks/useTheme';
import { AnimatedPressable } from '../../../components/Animated';
import { Ingredient } from '../types';

interface NutritionItemProps {
  ingredient: Ingredient;
  onAdd: (ingredient: Ingredient) => void;
}

export function NutritionItem({ ingredient, onAdd }: NutritionItemProps) {
  const theme = useTheme();
  const s = React.useMemo(() => makeStyles(theme), [theme]);
  const [showInfo, setShowInfo] = useState(false);

  return (
    <>
      <AnimatedPressable style={s.container} onPress={() => onAdd(ingredient)}>
        <View style={s.imagePlaceholder}>
          <Text style={s.imageText}>IMG</Text>
        </View>
        
        <View style={s.content}>
          <Text style={s.name} numberOfLines={1}>{ingredient.name}</Text>
          <Text style={s.macros}>
            {ingredient.macros.calories} kcal • P: {ingredient.macros.protein}g • G: {ingredient.macros.carbs}g • L: {ingredient.macros.fat}g
          </Text>
        </View>

        <TouchableOpacity 
          style={s.infoButton} 
          onPress={() => setShowInfo(true)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={s.infoIcon}>i</Text>
        </TouchableOpacity>
      </AnimatedPressable>

      <Modal visible={showInfo} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>{ingredient.name}</Text>
            
            <View style={s.tokenList}>
              {ingredient.certifications.map(cert => (
                <View key={cert} style={s.token}><Text style={s.tokenText}>{cert.toUpperCase()}</Text></View>
              ))}
            </View>

            <View style={s.modalSection}>
              <Text style={s.sectionTitle}>Additifs & Traçabilité</Text>
              {ingredient.additives.length === 0 ? (
                <Text style={s.sectionText}>Aucun additif signalé. (Sain)</Text>
              ) : (
                ingredient.additives.map(a => (
                  <Text key={a.code} style={s.sectionText}>• {a.code} : {a.status}</Text>
                ))
              )}
            </View>

            <TouchableOpacity style={s.closeButton} onPress={() => setShowInfo(false)}>
              <Text style={s.closeText}>FERMER</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (theme: any) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.text,
    borderRadius: 14,
    padding: Sp[3],
    marginBottom: Sp[2.5],
  },
  imagePlaceholder: {
    width: 40, height: 40,
    borderRadius: 8,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Sp[3],
  },
  imageText: { color: theme.text, fontSize: Fs.md },
  content: { flex: 1 },
  name: { fontSize: Fs.body, color: theme.title, fontWeight: Fw.label, marginBottom: Sp[1] },
  macros: { fontSize: Fs.lg, color: theme.text, letterSpacing: Ls.t0_5 },
  infoButton: {
    width: 28, height: 28,
    borderRadius: 14,
    backgroundColor: theme.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  infoIcon: { color: theme.title, fontSize: Fs.t12, fontWeight: Fw.value, fontStyle: 'italic' },
  
  modalOverlay: {
    flex: 1,
    backgroundColor: Clr.black60,
    alignItems: 'center', justifyContent: 'center',
    padding: Sp[5],
  },
  modalContent: {
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 16,
    padding: Sp[5],
    borderWidth: 1,
    borderColor: theme.text,
  },
  modalTitle: { fontSize: Fs.base, color: theme.title, fontWeight: Fw.value, marginBottom: Sp[3], textAlign: 'center' },
  tokenList: { flexDirection: 'row', flexWrap: 'wrap', gap: Sp[1.5], marginBottom: Sp[4], justifyContent: 'center' },
  token: { backgroundColor: theme.surface, paddingHorizontal: Sp[2.5], paddingVertical: Sp[1], borderRadius: 12 },
  tokenText: { color: theme.text, fontSize: Fs.md, letterSpacing: Ls.t1 },
  modalSection: { marginBottom: Sp[5] },
  sectionTitle: { fontSize: Fs.t12, color: theme.title, marginBottom: Sp[1.5], letterSpacing: Ls.t1 },
  sectionText: { fontSize: Fs.t12, color: theme.text, lineHeight: 18 },
  closeButton: { backgroundColor: theme.surface, padding: Sp[3], borderRadius: 10, alignItems: 'center' },
  closeText: { color: theme.title, fontSize: Fs.t12, fontWeight: Fw.label, letterSpacing: Ls.md_02 },
});
