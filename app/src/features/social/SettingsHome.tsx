import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { NavRow, Segmented, SettingsGroup } from '@/core/components/Settings';
import { Text } from '@/core/components/Text';
import { t, useLang, type Lang } from '@/core/i18n';
import { useMe } from '@/core/me';
import { devicePlatform, promptInstall, usePwa } from '@/core/pwa';
import { session } from '@/core/session';
import { settings, useSettings } from '@/core/settings';
import { fonts, useTheme } from '@/core/theme';
import { InstallSheet } from './InstallScreen';
import { PushCard } from './NotificationsScreen';
import { Screen } from './ui';

const LANGS: { value: Lang; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' },
];

export function SettingsHomeScreen() {
  const c = useTheme();
  useLang();
  const prefs = useSettings();
  const me = useMe();
  const pwa = usePwa();
  const web = Platform.OS === 'web';
  const [help, setHelp] = useState(false);
  return (
    <Screen title={t('settings')} scroll>
      <View style={{ gap: 18, paddingTop: 6 }}>
        <View style={{ gap: 8 }}>
          <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
            {t('languageTitle')}
          </Text>
          <Segmented
            value={prefs.lang}
            onChange={(lang) => {
              const { needsRestart } = settings.update({ lang });
              if (needsRestart) router.replace('/');
              // La langue du compte sert aux notifications push et aux e-mails.
              if (me && !me.isDemo) void import('@/data/social').then(({ social }) => social.updateMe({ lang }).catch(() => {}));
            }}
            options={LANGS}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
            {t('appearance')}
          </Text>
          <Segmented
            value={prefs.theme}
            onChange={(theme) => settings.update({ theme })}
            options={[
              { value: 'dark', label: t('themeDark') },
              { value: 'light', label: t('themeLight') },
              { value: 'system', label: t('themeSystem') },
            ]}
          />
        </View>
        {web ? <PushCard /> : null}
        {web && !pwa.installed ? (
          <SettingsGroup title={t('installApp')} note={t('installAppBody')}>
            <NavRow
              first
              icon="download-outline"
              label={t('installApp')}
              onPress={() => (pwa.canInstall && devicePlatform() !== 'ios' ? void promptInstall() : setHelp(true))}
            />
          </SettingsGroup>
        ) : null}
        <InstallSheet visible={help} onClose={() => setHelp(false)} />
        <SettingsGroup title={t('settings')}>
          <NavRow first icon="person-outline" label={t('editProfile')} onPress={() => router.push('/profile/edit')} />
          <NavRow icon="lock-closed-outline" label={t('privacy')} body={t('privacyBody')} onPress={() => router.push('/settings/privacy')} />
          <NavRow icon="cellular-outline" color={c.online} label={t('dataSaver')} body={t('dataSaverBody')} onPress={() => router.push('/settings/data')} />
          <NavRow icon="person-circle-outline" color={c.textSecondary} label={t('account')} body={t('accountSettingsBody')} onPress={() => router.push('/settings/account')} />
        </SettingsGroup>
        {me?.role === 'ADMIN' ? (
          <SettingsGroup title={t('moderation')}>
            <NavRow first icon="shield-checkmark-outline" color={c.flame} label={t('moderation')} body={t('moderationBody')} onPress={() => router.push('/moderation')} />
          </SettingsGroup>
        ) : null}
        <Button title={t('logout')} variant="ghost" icon="log-out-outline" onPress={() => void session.logout()} />
        <Text variant="tiny" tone="muted" style={{ textAlign: 'center' }}>
          Ochatly {Constants.expoConfig?.version ?? '1.0.0'} · {pwa.installed ? 'app' : Platform.OS}
        </Text>
      </View>
    </Screen>
  );
}
