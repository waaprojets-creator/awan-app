import { View, ScrollView } from 'react-native';
import { Sp } from '../theme/tokens';
import { ProfileEditorModal } from './mensuration/ProfileEditorModal';
import { useMensuration } from './mensuration/useMensuration';
import { HeaderSection, StatsSection } from './mensuration/HeaderSections';
import { ProfileShortcutSection, WeightEvolutionSection, GoalsSection, WeightLogSection } from './mensuration/WeightSections';
import { IndicesSection, QuickLogSection, DigitalTwinSection } from './mensuration/IndicesSections';
import { BodyMapSection } from './mensuration/BodyMapSection';
import { BilateralSection } from './mensuration/BilateralSection';
import { SkinfoldSection, SkinfoldMatrixSection } from './mensuration/SkinfoldSections';

export default function MensurationScreen() {
  const m = useMensuration();
  const { theme, anthropoStore, showProfileEditor, setShowProfileEditor } = m;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <HeaderSection m={m} />
      <StatsSection m={m} />

      <ProfileEditorModal
        visible={showProfileEditor}
        existing={anthropoStore.latest}
        onClose={() => setShowProfileEditor(false)}
        onSave={(entry) => { void anthropoStore.save(entry); setShowProfileEditor(false); }}
      />

      <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ paddingBottom: Sp[30] }}>
        <View style={{ padding: Sp[6] }}>
          <ProfileShortcutSection m={m} />
          <WeightEvolutionSection m={m} />
          <GoalsSection m={m} />
          <WeightLogSection m={m} />
          <IndicesSection m={m} />
          <QuickLogSection m={m} />
          <DigitalTwinSection m={m} />
          <BodyMapSection m={m} />
          <BilateralSection m={m} />
          <SkinfoldSection m={m} />
          <SkinfoldMatrixSection m={m} />
        </View>
      </ScrollView>
    </View>
  );
}


