import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { applyUpdate, usePwa } from '@/core/pwa';
import { fonts, radius, useTheme } from '@/core/theme';

/** Bandeaux globaux : hors ligne, nouvelle version disponible. */
export function PwaBanners() {
  const c = useTheme();
  useLang();
  const pwa = usePwa();
  const insets = useSafeAreaInsets();
  if (pwa.online && !pwa.updateReady) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      {!pwa.online ? (
        <View style={[styles.pill, { backgroundColor: c.flame }]} role="status" accessibilityLiveRegion="polite">
          <Icon name="cloud-offline-outline" size={16} color="#fff" />
          <Text variant="small" style={{ color: '#fff', fontFamily: fonts.semibold }}>{t('offlineNow')}</Text>
        </View>
      ) : null}
      {pwa.updateReady ? (
        <Pressable onPress={applyUpdate} accessibilityRole="button" style={[styles.pill, { backgroundColor: c.primary }]}>
          <Icon name="refresh" size={16} color="#fff" />
          <Text variant="small" style={{ color: '#fff', fontFamily: fonts.semibold }}>{t('updateAvailable')}</Text>
          <Text variant="small" style={{ color: '#fff', fontFamily: fonts.bold, textDecorationLine: 'underline' }}>{t('updateNow')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8, zIndex: 900 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 38, borderRadius: radius.pill },
});
