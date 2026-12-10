import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { NATIVE_DRIVER } from '../animation';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

/**
 * Palier de flamme atteint (7, 30, 100 jours…) : la flamme arrive avec un rebond
 * et deux anneaux s'élargissent. Animation courte et légère.
 */
export function FlameCelebration({ days, name, onClose }: { days: number | null; name: string; onClose: () => void }) {
  const c = useTheme();
  const [pop] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (days === null) return;
    pop.setValue(0);
    ring.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 70, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(ring, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  }, [days, pop, ring]);
  if (days === null) return null;
  const ringStyle = (delay: number) => ({
    opacity: ring.interpolate({ inputRange: [0, delay, 1], outputRange: [0, 0.7, 0] }),
    transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.9 + delay] }) }],
  });
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: '#0D0A17F7' }]} onPress={onClose} accessibilityLabel={t('close')} />
      <View style={styles.center} pointerEvents="box-none" accessibilityLiveRegion="assertive">
        <View style={styles.flameWrap}>
          <Animated.View style={[styles.ring, { borderColor: c.flameFrom }, ringStyle(0.2)]} />
          <Animated.View style={[styles.ring, { borderColor: c.flameTo }, ringStyle(0.45)]} />
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <LinearGradient colors={[c.flameFrom, c.flameTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.flame}>
              <Icon name="flame" size={72} color="#fff" />
            </LinearGradient>
          </Animated.View>
        </View>
        <Text variant="title" style={{ textAlign: 'center', fontSize: 30, lineHeight: 38, color: c.flame }}>
          {t('milestoneTitle', { n: days })}
        </Text>
        <Text variant="callout" tone="secondary" style={{ textAlign: 'center' }}>
          {t('milestoneBody', { name })}
        </Text>
        <Button title={t('great')} onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 12 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  flameWrap: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  ring: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 3 },
  flame: { width: 130, height: 130, borderRadius: 65, alignItems: 'center', justifyContent: 'center' },
});
