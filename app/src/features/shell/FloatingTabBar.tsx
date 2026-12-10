import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { useIsWide } from '@/core/layout';
import { blueShadow, fonts, radius, useTheme, useThemeMode } from '@/core/theme';

const TABS: Record<string, { icon: IconName; active: IconName; label: () => string }> = {
  index: { icon: 'home-outline', active: 'home', label: () => t('tabHome') },
  discover: { icon: 'compass-outline', active: 'compass', label: () => t('tabDiscover') },
  messages: { icon: 'chatbubbles-outline', active: 'chatbubbles', label: () => t('tabMessages') },
  profile: { icon: 'person-circle-outline', active: 'person-circle', label: () => t('tabProfile') },
};

/**
 * Barre flottante arrondie (rayon 34, fond flouté) : l'onglet actif est une pastille avec libellé,
 * le bouton « Publier » bleu est au centre. Masquée sur grand écran (barre latérale).
 */
export function FloatingTabBar({ state, navigateToTab, insets, onCamera }: BottomTabBarProps & { onCamera: () => void }) {
  const c = useTheme();
  const mode = useThemeMode();
  useLang();
  const wide = useIsWide();
  if (wide) return null;
  const routes = state.routes.filter((r) => r.name in TABS);
  const half = Math.ceil(routes.length / 2);
  const item = (route: (typeof routes)[number]) => {
    const def = TABS[route.name];
    const focused = state.routes[state.index]?.key === route.key;
    return (
      <Pressable
        key={route.key}
        onPress={() => navigateToTab(route.key)}
        accessibilityRole="tab"
        aria-selected={focused}
        accessibilityLabel={def.label()}
        style={[styles.item, focused && [styles.active, { backgroundColor: `${c.primary}2E` }]]}>
        <Icon name={focused ? def.active : def.icon} size={22} color={focused ? c.primaryLighter : c.textMuted} />
        {focused ? (
          <Text numberOfLines={1} style={{ color: c.primaryLighter, fontFamily: fonts.bold, fontSize: 12 }}>
            {def.label()}
          </Text>
        ) : null}
      </Pressable>
    );
  };
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, { borderColor: c.border }]}>
        <BlurView intensity={40} tint={mode} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'web' ? `${c.bar}E6` : `${c.bar}CC` }]} />
        {routes.slice(0, half).map(item)}
        <Pressable
          onPress={onCamera}
          accessibilityRole="button"
          accessibilityLabel={t('tabCreate')}
          style={[styles.camera, { backgroundColor: c.primary }, blueShadow(1)]}>
          <Icon name="add" size={30} color="#fff" />
        </Pressable>
        {routes.slice(half).map(item)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 68,
    width: '100%',
    maxWidth: 520,
    borderRadius: radius.bar,
    borderWidth: 1,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  item: { minWidth: 44, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  active: { flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  camera: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
