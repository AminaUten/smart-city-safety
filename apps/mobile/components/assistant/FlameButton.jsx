import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useTheme, shadow } from '../../styles/theme.js';
import { LogoMark } from '../ui/Icon.jsx';
import { haptic } from '../../services/platform.js';
import { useT } from '@jaryq/shared';

/** The glowing AI flame — same recipe (size, glow, pulse) as the web FlameButton. */
export function FlameButton({ onPress, style }) {
  const theme = useTheme();
  const t = useT();
  const r = theme.components.flame;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: theme.motion.flamePulse / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: theme.motion.flamePulse / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, theme.motion.flamePulse]);

  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const flameScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, r.pulseScale] });

  return (
    <Pressable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={t('assistant.open')}
      style={[{ width: r.size, height: r.size }, style]}
    >
      <Animated.View pointerEvents="none" style={[styles.glow, {
        width: r.size + r.glowRadius * 2, height: r.size + r.glowRadius * 2, borderRadius: (r.size + r.glowRadius * 2) / 2,
        left: -r.glowRadius, top: -r.glowRadius, backgroundColor: theme.colors.flameGlow,
        opacity: glowOpacity, transform: [{ scale: glowScale }],
      }]} />
      <View style={[styles.core, {
        width: r.size, height: r.size, borderRadius: r.size / 2, backgroundColor: theme.colors[r.background], borderColor: theme.colors.border,
        ...shadow(theme, 'high'), shadowColor: theme.colors.flameOuter, shadowOpacity: 0.45,
      }]}>
        <Animated.View style={{ transform: [{ scale: flameScale }] }}>
          <LogoMark size={Math.round(r.size * r.iconScale)} colors={theme.colors} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  core: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
