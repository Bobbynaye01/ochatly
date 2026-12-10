import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { ChoiceGroup, NavRow, SettingsGroup, ToggleRow } from '@/core/components/Settings';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { session } from '@/core/session';
import { settings, useSettings } from '@/core/settings';
import { useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { NotificationSettings, PrivacySettings } from '@/data/models';
import { timeAgo } from '../stories/timeAgo';

function Page({ title, children }: { title: string; children: ReactNode }) {
  const c = useTheme();
  useLang();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 6 }}>
        <BackButton />
        <Text variant="title" style={{ fontSize: 24 }}>
          {title}
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 48 }}>{children}</ScrollView>
    </SafeAreaView>
  );
}

/** Réglages enregistrés côté compte : mise à jour immédiate à l'écran, puis envoi au serveur. */
function useRemote<T>(load: () => Promise<T>, save: (patch: Partial<T>) => Promise<T>) {
  const data = useAsync(load);
  const update = (patch: Partial<T>) => {
    void save(patch).then(
      () => data.refresh(),
      (e: unknown) => {
        showError(e);
        data.refresh(); // l'écran revient à la valeur du serveur
      },
    );
  };
  return { ...data, update };
}

export function PrivacyScreen() {
  const s = useRemote<PrivacySettings>(repos.profile.privacy, repos.profile.setPrivacy);
  if (s.status !== 'ready') return <Page title={t('privacy')}>{s.status === 'error' ? <StateView state="error" error={s.error} onRetry={s.reload} /> : <StateView state="loading" />}</Page>;
  const p = s.data!;
  const three = [
    { value: 'everyone' as const, label: t('vis_everyone') },
    { value: 'friends' as const, label: t('vis_friends') },
    { value: 'nobody' as const, label: t('vis_nobody') },
  ];
  return (
    <Page title={t('privacy')}>
      <ChoiceGroup title={t('whoCanMessageMe')} options={three} value={p.whoCanMessage} onChange={(whoCanMessage) => s.update({ whoCanMessage })} />
      <ChoiceGroup
        title={t('whoSeesStories')}
        options={[
          { value: 'friends', label: t('vis_friends') },
          { value: 'close', label: t('vis_close') },
        ]}
        value={p.whoSeesStories}
        onChange={(whoSeesStories) => s.update({ whoSeesStories })}
      />
      <ChoiceGroup title={t('whoSeesOnline')} options={three} value={p.whoSeesOnline} onChange={(whoSeesOnline) => s.update({ whoSeesOnline })} />
      <ChoiceGroup title={t('whoSeesFlames')} options={three} value={p.whoSeesFlames} onChange={(whoSeesFlames) => s.update({ whoSeesFlames })} />
      <SettingsGroup note={t('readReceiptsBody')}>
        <ToggleRow first icon="checkmark-done-outline" label={t('readReceipts')} value={p.readReceipts} onChange={(readReceipts) => s.update({ readReceipts })} />
      </SettingsGroup>
      <SettingsGroup>
        <NavRow first icon="ban-outline" label={t('blockedUsers')} onPress={() => router.push('/friends')} />
      </SettingsGroup>
    </Page>
  );
}

export function NotificationsScreen() {
  const c = useTheme();
  const s = useRemote<NotificationSettings>(repos.profile.notifications, repos.profile.setNotifications);
  const mine = useAsync(() => repos.communities.mine());
  if (s.status !== 'ready') return <Page title={t('notifications')}>{s.status === 'error' ? <StateView state="error" error={s.error} onRetry={s.reload} /> : <StateView state="loading" />}</Page>;
  const n = s.data!;
  const withAlias = (mine.data ?? []).filter((m) => m.alias);
  return (
    <Page title={t('notifications')}>
      <SettingsGroup>
        <ToggleRow first icon="chatbubble-outline" label={t('notifMessages')} value={n.messages} onChange={(messages) => s.update({ messages })} />
        <ToggleRow icon="people-outline" label={t('notifGroups')} value={n.groups} onChange={(groups) => s.update({ groups })} />
        <ToggleRow icon="at" color={c.primaryLighter} label={t('notifMentions')} body={t('notifMentionsBody')} value={n.mentions} onChange={(mentions) => s.update({ mentions })} />
        <ToggleRow icon="flame-outline" color={c.flame} label={t('notifStreaks')} body={t('notifStreaksBody')} value={n.streaks} onChange={(streaks) => s.update({ streaks })} />
        <ToggleRow icon="aperture-outline" color={c.online} label={t('notifStories')} value={n.closeStories} onChange={(closeStories) => s.update({ closeStories })} />
        <ToggleRow icon="eye-outline" label={t('notifPreview')} body={t('notifPreviewBody')} value={n.preview} onChange={(preview) => s.update({ preview })} />
      </SettingsGroup>
      {n.mentions && withAlias.length ? (
        <SettingsGroup title={t('mutedCommunities')}>
          {withAlias.map((m, i) => {
            const on = !n.mutedMentionCommunities.includes(m.community.id);
            return (
              <ToggleRow
                key={m.community.id}
                first={i === 0}
                label={`@${m.alias}`}
                body={m.community.name}
                value={on}
                onChange={(v) =>
                  s.update({
                    mutedMentionCommunities: v
                      ? n.mutedMentionCommunities.filter((x) => x !== m.community.id)
                      : [...n.mutedMentionCommunities, m.community.id],
                  })
                }
              />
            );
          })}
        </SettingsGroup>
      ) : null}
    </Page>
  );
}

export function DataSaverScreen() {
  const c = useTheme();
  const prefs = useSettings();
  return (
    <Page title={t('dataSaver')}>
      <SettingsGroup>
        <ToggleRow
          first
          icon="leaf-outline"
          color={c.online}
          label={t('dataSaverMode')}
          body={t('dataSaverModeBody')}
          value={prefs.dataSaver}
          onChange={(dataSaver) => settings.update({ dataSaver })}
        />
      </SettingsGroup>
      <ChoiceGroup
        title={t('autoDownload')}
        note={t('videoNote')}
        options={[
          { value: 'always', label: t('dl_always') },
          { value: 'wifi', label: t('dl_wifi') },
          { value: 'never', label: t('dl_never') },
        ]}
        value={prefs.autoDownload}
        onChange={(autoDownload) => settings.update({ autoDownload })}
      />
    </Page>
  );
}

export function AccountScreen() {
  const c = useTheme();
  const devices = useAsync(() => repos.profile.devices());
  const remove = () => {
    const go = () => void repos.profile.deleteAccount().then(() => session.logout(), showError);
    if (Platform.OS === 'web') return globalThis.confirm?.(t('deleteAccountConfirm')) && go();
    Alert.alert(t('deleteAccount'), t('deleteAccountConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('deleteAccount'), style: 'destructive', onPress: go },
    ]);
  };
  return (
    <Page title={t('account')}>
      <SettingsGroup title={t('devices')}>
        {devices.status === 'loading' ? (
          <StateView state="loading" />
        ) : devices.status === 'error' ? (
          <StateView state="error" error={devices.error} onRetry={devices.reload} />
        ) : (
          devices.data!.map((d, i) => (
            <View
              key={d.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.divider }}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{d.current ? t('thisDevice') : d.name}</Text>
                <Text variant="small" tone={d.current ? 'online' : 'muted'}>
                  {d.current ? t('online') : t('lastActive', { when: timeAgo(d.lastActiveAt) })}
                </Text>
              </View>
              {!d.current ? (
                <Button title={t('disconnect')} variant="secondary" onPress={() => void repos.profile.revokeDevice(d.id).then(devices.refresh, showError)} style={{ height: 40 }} />
              ) : null}
            </View>
          ))
        )}
      </SettingsGroup>
      <Button title={t('logout')} variant="secondary" icon="log-out-outline" onPress={() => void session.logout()} />
      <SettingsGroup>
        <NavRow first danger icon="trash-outline" label={t('deleteAccount')} onPress={remove} />
      </SettingsGroup>
    </Page>
  );
}
