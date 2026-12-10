import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { at } from '@/core/handle';
import { showError } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { FlameBadge } from '@/core/components/FlameBadge';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';

function Action({ icon, title, body, color, onPress }: { icon: IconName; title: string; body: string; color: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { backgroundColor: c.surface }]}>
      <View style={[styles.actionIcon, { backgroundColor: color }]}>
        <Icon name={icon} size={22} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} color={c.textMuted} />
    </Pressable>
  );
}

/** Nouvelle discussion : nouveau groupe, ajouter des amis, ou écrire à un ami. */
export function NewChatScreen() {
  const c = useTheme();
  useLang();
  const friends = useAsync(() => repos.friends.friends());
  const open = async (userId: string) => {
    try {
      const id = await repos.chats.openDirect(userId);
      router.replace({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      showError(e);
    }
  };
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <Text variant="title" style={{ fontSize: 26 }}>
          {t('newChat')}
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Action icon="people" title={t('newGroup')} body={t('newGroupBody')} color={c.primary} onPress={() => router.push('/group/new')} />
        <Action icon="person-add" title={t('addFriendsAction')} body={t('addFriendsActionBody')} color={c.online} onPress={() => router.push({ pathname: '/friends', params: { tab: 'add' } })} />
        <Text variant="tiny" tone="muted" style={styles.section}>
          {t('writeTo')}
        </Text>
        {friends.status === 'loading' ? (
          <StateView state="loading" />
        ) : friends.status === 'error' ? (
          <StateView state="error" error={friends.error} onRetry={friends.reload} />
        ) : friends.data!.length === 0 ? (
          <StateView state="empty" title={t('noFriendsYet')} body={t('noFriendsYetBody')} />
        ) : (
          [...friends.data!]
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .map((f) => (
              <Pressable key={f.id} onPress={() => void open(f.id)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surface }]}>
                <Avatar name={f.displayName} seed={f.id} size={48} online={f.online} ring={f.closeFriend ? 'close' : null} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {f.displayName}
                    </Text>
                    {f.flame ? <FlameBadge days={f.flame.days} atRisk={f.flame.atRisk} /> : null}
                  </View>
                  <Text variant="small" tone="muted">
                    {at(f.username)}
                  </Text>
                </View>
                <Icon name="chatbubble-outline" size={20} color={c.primaryLight} />
              </Pressable>
            ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 72 },
  actionIcon: { width: 48, height: 48, borderRadius: radius.avatarGroup, alignItems: 'center', justifyContent: 'center' },
  section: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 66 },
});
