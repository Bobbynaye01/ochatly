import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Winker } from '@/core/components/Mascot';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { blueShadow, useTheme } from '@/core/theme';
import { NATIVE_DRIVER } from '@/core/animation';

/**
 * Écran de lancement : logo qui rebondit (0,7 s), titre et accroche qui montent en fondu,
 * clin d'œil à 1,5 s (gardé), puis `onDone` vers 2,5 s.
 */
export function LaunchScreen({ onDone }: { onDone: () => void }) {
  const c = useTheme();
  const [logo] = useState(() => new Animated.Value(0));
  const [text] = useState(() => new Animated.Value(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logo, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.8)), useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(text, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }),
    ]).start();
    const timer = setTimeout(() => done.current(), 2500);
    return () => clearTimeout(timer);
  }, [logo, text]);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, zIndex: 10 }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="g" cx="50%" cy="42%" r="70%">
            <Stop offset="0" stopColor="#1D2A58" />
            <Stop offset="0.55" stopColor="#0F1630" />
            <Stop offset="1" stopColor="#0D0A17" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#g)" />
      </Svg>
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.logo,
            blueShadow(1.2),
            {
              opacity: logo.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
            },
          ]}>
          <Winker kind="logo" size={148} winkAt={1500} />
        </Animated.View>
        <Animated.View
          style={{
            alignItems: 'center',
            gap: 8,
            opacity: text,
            transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}>
          <Text variant="title" style={{ fontSize: 34, lineHeight: 40 }}>
            {t('appName')}
          </Text>
          <Text variant="callout" tone="secondary">
            {t('launchTagline')}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  logo: { width: 148, height: 148, borderRadius: 34, overflow: 'hidden' },
});
