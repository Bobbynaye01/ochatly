import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { devicePlatform, promptInstall, usePwa } from '@/core/pwa';
import { radius, useTheme } from '@/core/theme';
import { InstallSheet } from './InstallScreen';

const KEY = 'ochatly.installCard.dismissed';
const dismissedAlready = () => Platform.OS === 'web' && typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';

/** Invitation à installer la PWA (navigateur seulement, masquée une fois installée ou refusée). */
export function InstallCard() {
  const c = useTheme();
  const pwa = usePwa();
  const [hidden, setHidden] = useState(dismissedAlready);
  const [help, setHelp] = useState(false);
  if (Platform.OS !== 'web' || pwa.installed || hidden) return null;
  const ios = devicePlatform() === 'ios';
  if (!pwa.canInstall && !ios) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, '1');
    setHidden(true);
  };
  return (
    <View style={[styles.card, { backgroundColor: `${c.primary}1F`, borderColor: `${c.primary}55` }]}>
      <Icon name="phone-portrait-outline" size={26} color={c.primaryLighter} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{t('installApp')}</Text>
        <Text variant="small" tone="secondary">
          {t('installAppBody')}
        </Text>
      </View>
      <Button
        title={ios ? t('more') : t('installApp').split(' ')[0]}
        onPress={() => (ios ? setHelp(true) : void promptInstall())}
        style={{ height: 40, paddingHorizontal: 14 }}
      />
      <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={t('close')} hitSlop={10}>
        <Icon name="close" size={18} color={c.textMuted} />
      </Pressable>
      <InstallSheet visible={help} onClose={() => setHelp(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1 },
});
