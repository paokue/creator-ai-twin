import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useI18n } from './i18n';

/** Three dots that rise one after another while an answer is being written. */
export function TypingDots() {
  const { t } = useI18n();
  const [phase] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(phase, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [phase]);

  return (
    <View style={s.row} accessible accessibilityLabel={t.chat.typing} accessibilityLiveRegion="polite">
      {[0, 1, 2].map((i) => {
        const from = i * 0.15;
        const range = [0, from + 0.01, from + 0.2, from + 0.42, 1];
        return (
          <Animated.View
            key={i}
            style={[
              s.dot,
              {
                opacity: phase.interpolate({ inputRange: range, outputRange: [0.35, 0.35, 1, 0.35, 0.35] }),
                transform: [{ translateY: phase.interpolate({ inputRange: range, outputRange: [0, 0, -4, 0, 0] }) }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 5, paddingHorizontal: 16, paddingVertical: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#857b8e' },
});
