import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { NATIVE_DRIVER } from '@/core/animation';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import type { FlameAtRisk } from '@/data/models';

/**
 * Carte « flammes à sauver » : bordure dégradée orange-rose, flamme qui pulse.
 * La partie gauche ouvre « Mes flammes » ; « Envoyer » ouvre la première discussion en danger.
 * (Deux boutons côte à côte, jamais l'un dans l'autre.)
 */
export function FlamesCard({ flames, onSend, onOpen }: { flames: FlameAtRisk[]; onSend: () => void; onOpen: () => void }) {
  const c = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  if (flames.length === 0) return null;
  return (
    <LinearGradient
      colors={[c.flameFrom, c.flameTo]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: radius.card + 2, padding: 1.5, marginHorizontal: 16 }}>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.card, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={t('myFlames')}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Animated.View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: `${c.flameTo}22`,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
            }}>
            <Icon name="flame" size={24} color={c.flame} />
          </Animated.View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="bodyStrong">{flames.length > 1 ? t('flamesAtRisk', { n: flames.length }) : t('flameAtRisk')}</Text>
            <Text variant="small" tone="secondary" numberOfLines={1}>
              {flames.map((f) => `${f.name} · ${t('days', { n: f.days })}`).join('  ·  ')}
            </Text>
            <Text variant="tiny" tone="alert">
              {t('flamesAtRiskBody')}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={onSend} accessibilityRole="button" accessibilityLabel={t('send')}>
          <LinearGradient
            colors={[c.flameFrom, c.flameTo]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ paddingHorizontal: 14, minHeight: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 13 }}>{t('send')}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </LinearGradient>
  );
}
