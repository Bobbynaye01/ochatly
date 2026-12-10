import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { t } from '../i18n';
import { fonts, useTheme } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';
import { NATIVE_DRIVER } from '@/core/animation';

/** Flamme + nombre de jours. Rose et clignotante si elle risque de s'éteindre aujourd'hui. */
export function FlameBadge({ days, atRisk = false }: { days: number; atRisk?: boolean }) {
  const c = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!atRisk) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.35, duration: 650, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [atRisk, opacity]);
  const color = atRisk ? c.alert : c.flame;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }} accessibilityLabel={`${days} jours de flamme`}>
      <Animated.View style={{ opacity }}>
        <Icon name="flame" size={14} color={color} />
      </Animated.View>
      <Text style={{ color, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 }}>{t('days', { n: days })}</Text>
    </View>
  );
}
