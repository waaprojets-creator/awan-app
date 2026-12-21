import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Mic, MicOff } from 'lucide-react-native';
import {
  ExpoSpeechRecognitionModule, useSpeechRecognitionEvent, supportsOnDeviceRecognition, isRecognitionAvailable,
} from 'expo-speech-recognition';
import { Touch } from './ui/Touch';
import { useToast } from './ui/Toast';
import { useTheme } from '../hooks/useTheme';
import { useAppStore } from '../data/store/appStore';
import { parseCommand } from '../modules/voice/commands';
import { VoiceCommandService } from '../services/voiceCommandService';
import { ds } from '../utils/storage';
import { Sp, Clr, Br } from '../theme/tokens';
import { IS_NATIVE } from '../platform/platform';

/**
 * Bouton micro global (jalon vocal). Reconnaissance Android, sur l'appareil par
 * défaut ; en ligne (service Google) seulement si autorisé dans les Réglages.
 * Le texte reconnu est analysé localement (modules/voice/commands.ts).
 */
export function VoiceButton(props: { onNavigate: (route: string) => void }): React.ReactElement | null {
  // Sur ordinateur, le moteur web enverrait la voix à un service en ligne : masqué.
  return IS_NATIVE ? <NativeVoiceButton {...props} /> : null;
}

function NativeVoiceButton({ onNavigate }: { onNavigate: (route: string) => void }): React.ReactElement {
  const theme = useTheme();
  const { toast } = useToast();
  const online = useAppStore((st) => st.voiceOnline);
  const [listening, setListening] = useState(false);

  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    if (e.error === 'aborted' || e.error === 'no-speech') return;
    const hint = e.error === 'language-not-supported'
      ? 'français non installé pour la reconnaissance hors ligne'
      : e.error === 'not-allowed' ? 'micro refusé' : e.message;
    toast(`Vocal : ${hint}`, 'error');
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!e.isFinal) return;
    const text = e.results[0]?.transcript ?? '';
    VoiceCommandService.execute(parseCommand(text), ds(new Date()))
      .then((out) => {
        toast(out.message, out.ok ? 'success' : 'error');
        if (out.route) onNavigate(out.route);
      })
      .catch((err) => { console.error('[Voice] execute failed:', err); toast('Vocal : erreur', 'error'); });
  });

  const press = async () => {
    if (listening) { ExpoSpeechRecognitionModule.stop(); return; }
    if (!isRecognitionAvailable()) { toast('Reconnaissance vocale indisponible sur ce téléphone', 'error'); return; }
    const onDevice = supportsOnDeviceRecognition();
    if (!onDevice && !online) {
      toast('Reconnaissance hors ligne indisponible ici. Réglages > Vocal pour autoriser le service en ligne.', 'error');
      return;
    }
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) { toast('Vocal : micro refusé', 'error'); return; }
    setListening(true);
    ExpoSpeechRecognitionModule.start({ lang: 'fr-FR', interimResults: false, maxAlternatives: 1, requiresOnDeviceRecognition: onDevice });
  };

  return (
    <Touch
      onPress={() => void press()}
      accessibilityLabel={listening ? 'Arrêter l’écoute' : 'Commande vocale'}
      style={[s.btn, { backgroundColor: listening ? theme.selected : theme.surface, borderColor: listening ? theme.selected : Clr.white10 }]}
    >
      {listening ? <MicOff size={20} color={theme.bg} /> : <Mic size={20} color={theme.selected} />}
    </Touch>
  );
}

const s = StyleSheet.create({
  btn: {
    position: 'absolute', right: Sp[6], bottom: Sp[25], width: Sp[14], height: Sp[14],
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: Br.full,
  },
});
