import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Alert, DevSettings, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { at } from '@/core/handle';
import { Avatar } from '@/core/components/Avatar';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { NavRow, Segmented, SettingsGroup } from '@/core/components/Settings';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang, type Lang } from '@/core/i18n';
import { session } from '@/core/session';
import { settings, useSettings } from '@/core/settings';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';

function Stat({ icon, color, value, label, onPress }: { icon: IconName; color: string; value: number; label: string; onPress?: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.stat, { backgroundColor: pressed ? c.bar : c.surface, borderColor: c.divider }]}>
      <Icon name={icon} size={18} color={color} />
      <Text style={{ color: c.text, fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 24 }}>{value}</Text>
      <Text variant="tiny" tone="muted" numberOfLines={1} style={{ fontSize: 11, letterSpacing: -0.2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Changement de langue : sur téléphone, le sens droite-à-gauche demande un redémarrage. */
export function changeLanguage(lang: Lang) {
  const { needsRestart } = settings.update({ lang });
  if (!needsRestart) return;
  Alert.alert(t('restartForRtl'), undefined, [
    { text: t('restartLater'), style: 'cancel' },
    // En développement : rechargement immédiat. En production, l'utilisateur relance l'app.
    ...(__DEV__ ? [{ text: t('restartNow'), onPress: () => DevSettings.reload() }] : []),
  ]);
}

export function ProfileTab() {
  const c = useTheme();
  useLang();
  const prefs = useSettings();
  const data = useAsync(() => repos.profile.overview());
  const first = useRef(true);
  const { refresh } = data;
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      refresh();
    }, [refresh]),
  );

  if (data.status === 'loading') return <StateView state="loading" />;
  if (data.status === 'error') return <StateView state="error" error={data.error} onRetry={data.reload} />;
  const o = data.data!;
  const u = o.user;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <LinearGradient colors={[`${c.primary}40`, c.bg]} style={styles.banner}>
          <View style={styles.topRow}>
            <Text variant="title" style={{ flex: 1 }}>
              {t('tabProfile')}
            </Text>
            <Pressable
              onPress={() => router.push({ pathname: '/friends/qr', params: { mode: 'mine' } })}
              accessibilityRole="button"
              accessibilityLabel={t('myQr')}
              style={[styles.round, { backgroundColor: c.surface }]}>
              <Icon name="qr-code-outline" size={20} color={c.text} />
            </Pressable>
          </View>
          <Avatar name={u.displayName} seed={u.id} uri={u.avatarUrl} size={96} ring="unseen" />
          <Text variant="title" style={{ fontSize: 24, marginTop: 8 }}>
            {u.displayName}
          </Text>
          <Text tone="secondary">{at(u.username)}</Text>
          {u.status ? (
            <View style={[styles.status, { backgroundColor: `${c.online}1F` }]}>
              <View style={[styles.dot, { backgroundColor: c.online }]} />
              <Text variant="small" style={{ color: c.online, fontFamily: fonts.semibold }}>
                {u.status}
              </Text>
            </View>
          ) : null}
          {u.bio ? (
            <Text variant="callout" tone="secondary" style={{ textAlign: 'center', paddingHorizontal: 24 }}>
              {u.bio}
            </Text>
          ) : null}
          <Button title={t('editProfile')} variant="secondary" icon="pencil-outline" onPress={() => router.push('/profile/edit')} style={{ marginTop: 8, minWidth: 220 }} />
        </LinearGradient>

        <View style={styles.stats}>
          <Stat icon="people-outline" color={c.primaryLight} value={o.friends} label={t('statFriends')} onPress={() => router.push('/friends')} />
          <Stat icon="flame" color={c.flame} value={o.flames} label={t('statFlames')} onPress={() => router.push('/flames')} />
          <Stat icon="trophy-outline" color={c.flameTo} value={o.bestFlame} label={t('statRecord')} onPress={() => router.push('/flames')} />
          <Stat icon="school-outline" color={c.online} value={o.communities} label={t('statCommunities')} onPress={() => router.push('/clubs')} />
        </View>

        <View style={{ paddingHorizontal: 16, gap: 18 }}>
          <View style={{ gap: 8 }}>
            <Text variant="tiny" tone="muted" style={styles.title}>
              {t('languageTitle')}
            </Text>
            <Segmented
              value={prefs.lang}
              onChange={changeLanguage}
              options={[
                { value: 'fr', label: 'Français' },
                { value: 'ar', label: 'العربية' },
              ]}
            />
          </View>
          <View style={{ gap: 8 }}>
            <Text variant="tiny" tone="muted" style={styles.title}>
              {t('theme')}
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
          <SettingsGroup title={t('settings')}>
            <NavRow first icon="lock-closed-outline" label={t('privacy')} body={t('privacyBody')} onPress={() => router.push('/settings/privacy')} />
            <NavRow icon="notifications-outline" color={c.flame} label={t('notifications')} body={t('notificationsBody')} onPress={() => router.push('/settings/notifications')} />
            <NavRow
              icon="cellular-outline"
              color={c.online}
              label={t('dataSaver')}
              body={t('dataSaverBody')}
              value={prefs.dataSaver ? 'ON' : undefined}
              onPress={() => router.push('/settings/data')}
            />
            <NavRow icon="person-circle-outline" color={c.textSecondary} label={t('account')} body={t('accountSettingsBody')} onPress={() => router.push('/settings/account')} />
          </SettingsGroup>
          <Button title={t('logout')} variant="ghost" icon="log-out-outline" onPress={() => void session.logout()} />
          <Text variant="tiny" tone="muted" style={{ textAlign: 'center' }}>
            {t('version', { v: Constants.expoConfig?.version ?? '1.0.0' })} · {Platform.OS}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  banner: { alignItems: 'center', paddingBottom: 20, gap: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stats: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 20 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, borderRadius: radius.card, borderWidth: 1 },
  title: { textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold, paddingHorizontal: 4 },
});
