import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { timeAgo } from '@/core/format';
import { t, useLang, type TKey } from '@/core/i18n';
import { meStore } from '@/core/me';
import { enablePush, pushPermission, type PushResult } from '@/core/pwa';
import { fonts, radius, useTheme } from '@/core/theme';
import { social, type AppNotification, type NotificationType } from '@/data/social';
import { usePaged } from './usePaged';
import { Column, Screen, UserAvatar } from './ui';

const ICON: Record<NotificationType, { icon: IconName; color: string }> = {
  FOLLOW: { icon: 'person-add', color: '#8545EF' },
  LIKE: { icon: 'heart', color: '#FF5C7A' },
  COMMENT: { icon: 'chatbubble', color: '#1FB98A' },
  REPOST: { icon: 'repeat', color: '#8B5CF6' },
  MESSAGE: { icon: 'mail', color: '#FF8A3D' },
  SYSTEM: { icon: 'megaphone', color: '#F5B700' },
};

const PUSH_MSG: Record<PushResult, TKey> = {
  enabled: 'pushEnabled',
  denied: 'pushDenied',
  unsupported: 'pushUnsupported',
  'ios-install': 'pushIosHint',
  'not-configured': 'pushNotConfigured',
};

function target(n: AppNotification): Href | null {
  if (n.type === 'MESSAGE' && n.ref) return { pathname: '/chat/[id]', params: { id: n.ref } };
  if (n.postId) return `/post/${n.postId}`;
  if (n.actor) return `/u/${n.actor.id}`;
  return null;
}

/** Bloc « Activer les notifications push » (navigateur). */
export function PushCard() {
  const c = useTheme();
  const [perm, setPerm] = useState(pushPermission());
  const [msg, setMsg] = useState<TKey | null>(null);
  const [busy, setBusy] = useState(false);
  if (perm === 'granted' && !msg) return null;
  return (
    <View style={[styles.push, { backgroundColor: c.surface, borderColor: c.divider }]}>
      <Icon name="notifications-circle-outline" size={30} color={c.primaryLighter} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="bodyStrong">{t('enablePush')}</Text>
        <Text variant="small" tone="secondary">
          {msg ? t(msg) : t('enablePushBody')}
        </Text>
      </View>
      {!msg || msg !== 'pushEnabled' ? (
        <Button
          title="OK"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            try {
              const r = await enablePush();
              setMsg(PUSH_MSG[r]);
              setPerm(pushPermission());
            } catch {
              setMsg('pushUnsupported');
            } finally {
              setBusy(false);
            }
          }}
          style={{ height: 40, paddingHorizontal: 16 }}
        />
      ) : null}
    </View>
  );
}

export function NotificationsScreen() {
  const c = useTheme();
  useLang();
  const list = usePaged<AppNotification>((before) => social.notifications(before), 'n');
  useEffect(() => {
    // Ouvrir la liste les marque comme lues (la pastille disparaît).
    void social.markAllRead().then(() => meStore.setUnread(0)).catch(() => {});
  }, []);

  return (
    <Screen title={t('notifications')}>
      {list.status === 'loading' ? (
        <StateView state="loading" />
      ) : list.status === 'error' ? (
        <StateView state="error" error={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(n) => n.id}
          ListHeaderComponent={
            <Column style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              <PushCard />
            </Column>
          }
          renderItem={({ item: n }) => {
            const href = target(n);
            const ic = ICON[n.type];
            return (
              <Column style={{ paddingHorizontal: 8 }}>
                <Pressable
                  onPress={() => href && router.push(href)}
                  disabled={!href}
                  style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface : !n.read ? `${c.primary}14` : 'transparent' }]}>
                  <View>
                    {n.actor ? <UserAvatar user={n.actor} size={46} /> : <View style={{ width: 46 }} />}
                    <View style={[styles.icon, { backgroundColor: ic.color, borderColor: c.bg }]}>
                      <Icon name={ic.icon} size={11} color="#fff" />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="callout">
                      {n.actor ? <Text variant="callout" style={{ fontFamily: fonts.bold }}>{n.actor.displayName} </Text> : null}
                      {t(`n_${n.type}`)}
                    </Text>
                    <Text variant="tiny" tone="muted">
                      {timeAgo(n.createdAt)}
                    </Text>
                  </View>
                  {!n.read ? <View style={[styles.dot, { backgroundColor: c.primary }]} /> : null}
                </Pressable>
              </Column>
            );
          }}
          ListEmptyComponent={<StateView state="empty" title={t('noNotifications')} body={t('noNotificationsBody')} />}
          onEndReached={list.more}
          contentContainerStyle={{ paddingBottom: 120 }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  push: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16 },
  icon: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
