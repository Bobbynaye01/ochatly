import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { devicePlatform, promptInstall, usePwa } from '@/core/pwa';
import { radius, useTheme } from '@/core/theme';

/** Instructions d'installation (iPhone, Android, ordinateur), la plateforme actuelle en premier. */
export function InstallSteps() {
  const c = useTheme();
  const pwa = usePwa();
  const current = devicePlatform();
  const all = [
    { p: 'ios', icon: 'logo-apple', title: t('installIosTitle'), steps: t('installIosSteps') },
    { p: 'android', icon: 'logo-android', title: t('installAndroidTitle'), steps: t('installAndroidSteps') },
    { p: 'desktop', icon: 'desktop-outline', title: t('installDesktopTitle'), steps: t('installDesktopSteps') },
  ] as const;
  const sorted = [...all].sort((a, b) => (a.p === current ? -1 : b.p === current ? 1 : 0));
  return (
    <View style={{ gap: 14 }}>
      <Text tone="secondary">{t('installBody')}</Text>
      {pwa.installed ? <Text tone="online">{t('installed')}</Text> : null}
      {pwa.canInstall ? <Button title={t('installApp')} icon="download-outline" onPress={() => void promptInstall()} /> : null}
      {sorted.map((x) => (
        <View key={x.p} style={{ padding: 16, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: x.p === current ? c.primary : c.divider, backgroundColor: c.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={x.icon} size={20} color={c.text} />
            <Text variant="heading">{x.title}</Text>
          </View>
          <Text tone="secondary" style={{ lineHeight: 24 }}>
            {x.steps}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function InstallSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(5,8,20,0.6)' }} onPress={onClose} accessibilityLabel={t('close')} />
      <View
        style={{
          position: 'absolute',
          alignSelf: 'center',
          top: insets.top + 40,
          bottom: insets.bottom + 40,
          width: 480,
          maxWidth: '92%',
          borderRadius: 24,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.bg,
          overflow: 'hidden',
        }}
        role="dialog"
        aria-modal>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 10 }}>
          <Text variant="heading" style={{ flex: 1 }}>
            {t('installApp')}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('close')} hitSlop={10}>
            <Icon name="close" size={24} color={c.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0 }}>
          <InstallSteps />
        </ScrollView>
      </View>
    </Modal>
  );
}
