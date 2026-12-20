import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, runOnJS } from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { Zap } from 'lucide-react-native';
import { Touch } from '../../components/ui/Touch';
import { Fs, Fw, Ls, Clr, Sp } from '../../theme/tokens';

export const DraggableEvent = React.memo(({ ev, hourHeight, handleEventDragEnd, setEditEv, setShowEvModal, categories }: any) => {
  const theme = useTheme();
  const sd = StyleSheet.create({
    evAbsolute: { position: 'absolute', left: 0, right: 0, backgroundColor: Clr.white3, borderLeftWidth: 4, borderRadius: 12, padding: Sp[2], overflow: 'hidden', borderWidth: 1, borderColor: theme.borderSoft },
    evAbsTitle: { fontSize: Fs.md, fontWeight: Fw.display, letterSpacing: Ls.tn0_2, textTransform: 'uppercase' },
  });

  const translateY = useSharedValue(0);
  const dragging = useSharedValue(0);

  const [hh, mm] = (ev.time || '00:00').split(':').map(Number);
  const top = (hh + mm / 60) * hourHeight;
  const height = hourHeight;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: dragging.value ? 0.9 : 1,
    zIndex: 10,
  }));

  // Long-press (500ms) puis drag vertical → snap-to-origin, mise à jour de l'heure au drop.
  const pan = Gesture.Pan()
    .activateAfterLongPress(500)
    .onStart(() => { dragging.value = 1; })
    .onUpdate((e) => { translateY.value = e.translationY; })
    .onEnd((e) => {
      runOnJS(handleEventDragEnd)(ev, { offset: { y: e.translationY } }, hourHeight);
      translateY.value = withSpring(0);
      dragging.value = 0;
    })
    .onFinalize(() => { dragging.value = 0; });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ position: 'absolute', top, left: 2, right: 2 }, animStyle]}>
        <Touch
          style={StyleSheet.flatten([sd.evAbsolute, { height, borderLeftColor: ev.color || categories[ev.category]?.c || theme.title, position: 'relative', top: 0, left: 0, right: 0 }])}
          onPress={() => !ev.isRt && (setEditEv(ev), setShowEvModal(true))}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Sp[1] }}>
             {ev.isRt && <Zap size={6} color={theme.mute} />}
             <Text style={[sd.evAbsTitle, { color: theme.title }]} numberOfLines={hourHeight === 20 ? 1 : 2}>{hourHeight === 20 ? ev.title : `${ev.time} - ${ev.title}`}</Text>
          </View>
        </Touch>
      </Animated.View>
    </GestureDetector>
  );
});
