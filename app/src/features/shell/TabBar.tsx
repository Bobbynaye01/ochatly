import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { NATIVE_DRIVER } from '@/core/animation';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { useIsWide } from '@/core/layout';
import { fonts, useTheme } from '@/core/theme';

const TABS: Record<string, { icon: GlyphName; label: string }> = {
  index: { icon: 'chats', label: 'Chats' },
  stories: { icon: 'stories', label: 'Stories' },
  lens: { icon: 'lens', label: 'Lens' },
  clubs: { icon: 'clubs', label: 'Clubs' },
  pulse: { icon: 'pulse', label: 'Pulse' },
};

function Tab({ name, focused, onPress }: { name: string; focused: boolean; onPress: () => void }) {
  const c = useTheme();
  const def = TABS[name];
  const [s] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    Animated.spring(s, { toValue: focused ? 1 : 0, friction: 6, tension: 160, useNativeDriver: NATIVE_DRIVER }).start();
  }, [focused, s]);
  const color = focused ? c.primary : c.textSecondary;
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" aria-selected={focused} accessibilityLabel={def.label} style={styles.tab}>
      <Animated.View style={{ transform: [{ scale: s.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
        <Glyph name={def.icon} size={24} color={color} weight={1.8} />
      </Animated.View>
      <Text style={[styles.label, { color, fontFamily: focused ? fonts.semibold : fonts.medium }]}>{def.label}</Text>
    </Pressable>
  );
}

/**
 * Barre de navigation fixe à cinq onglets (maquettes) : Chats, Stories, Lens, Clubs, Pulse.
 * Lens est un bouton violet rond, surélevé. Masquée sur grand écran (barre latérale).
 */
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const c = useTheme();
  const wide = useIsWide();
  if (wide) return null;
  const current = state.routes[state.index]?.name;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8), backgroundColor: current === 'lens' ? `${c.bg}F2` : c.bg, borderTopColor: c.divider }]}>
      {state.routes
        .filter((r) => r.name in TABS)
        .map((route) => {
          const focused = state.routes[state.index]?.key === route.key;
          if (route.name === 'lens') {
            return (
              <Pressable
                key={route.key}
                onPress={() => navigateToTab(route.key)}
                accessibilityRole="tab"
                aria-selected={focused}
                accessibilityLabel="Lens, caméra"
                style={styles.tab}>
                <View style={[styles.lens, { backgroundColor: c.primary }, glow]}>
                  <Glyph name="lens" size={26} color="#fff" weight={2} />
                </View>
                <Text style={[styles.label, { color: focused ? c.primary : c.textSecondary, fontFamily: fonts.semibold, marginTop: 2 }]}>Lens</Text>
              </Pressable>
            );
          }
          return <Tab key={route.key} name={route.name} focused={focused} onPress={() => navigateToTab(route.key)} />;
        })}
    </View>
  );
}

const glow = Platform.select({
  web: { boxShadow: '0 6px 26px rgba(133,69,239,.55), inset 0 1px 0 rgba(255,255,255,.25)' } as object,
  default: { shadowColor: '#8545EF', shadowOpacity: 0.6, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, minHeight: 48 },
  label: { fontSize: 11, lineHeight: 14 },
  lens: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: -22 },
});
