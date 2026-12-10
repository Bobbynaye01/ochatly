import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { NATIVE_DRIVER } from '@/core/animation';

/** Bulle « … » animée quand quelqu'un écrit. */
export function TypingBubble({ name }: { name?: string }) {
  const c = useTheme();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1100, useNativeDriver: NATIVE_DRIVER }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ paddingHorizontal: 12, marginVertical: 4, alignItems: 'flex-start', gap: 4 }} accessibilityLabel={t('typingShort')}>
      {name ? (
        <Text variant="tiny" tone="muted">
          {t('typingName', { name })}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          gap: 5,
          backgroundColor: c.surface,
          borderColor: c.divider,
          borderWidth: 1,
          borderRadius: 20,
          borderBottomStartRadius: 6,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}>
        {[0, 1, 2].map((i) => (
          <Animated.View
            key={i}
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: c.textSecondary,
              opacity: v.interpolate({ inputRange: [i, i + 0.5, i + 1, 3.01], outputRange: [0.35, 1, 0.35, 0.35], extrapolate: 'clamp' }),
            }}
          />
        ))}
      </View>
    </View>
  );
}
