import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { useSession } from '@/core/session';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { DATA_MODE, repos } from '@/data';
import type { ChatPreview } from '@/data/models';
import { ChatRow } from './ChatRow';
import { FlamesCard } from './FlamesCard';
import { StoriesRow } from './StoriesRow';

type Filter = 'all' | 'unread' | 'close' | 'groups';

function greeting(name: string) {
  const h = new Date().getHours();
  const first = name.split(' ')[0] ?? name;
  if (h >= 5 && h < 12) return t('goodMorning', { name: first });
  if (h >= 12 && h < 18) return t('goodAfternoon', { name: first });
  return t('goodEvening', { name: first });
}

function RoundButton({ icon, label, primary, onPress }: { icon: 'search-outline' | 'create-outline'; label: string; primary?: boolean; onPress?: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.round, primary ? [{ backgroundColor: c.primary }, blueShadow(0.6)] : { backgroundColor: c.surface }]}>
      <Icon name={icon} size={21} color={primary ? '#fff' : c.text} />
    </Pressable>
  );
}

export function ChatsScreen() {
  const c = useTheme();
  useLang();
  const me = useSession((s) => s.user);
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const data = useAsync(() =>
    Promise.all([
      repos.chats.conversations(),
      repos.stories.feed().catch(() => []),
      repos.chats.flamesAtRisk().catch(() => []),
      repos.stories.mine().catch(() => []),
    ]),
  );
  // Valeurs par défaut champ par champ : robuste même si une donnée manque (ex. rechargement à chaud).
  const [chats = [], stories = [], flames = [], myStories = []] = data.data ?? [];
  // Retour sur l'écran : on rafraîchit sans écran de chargement (non-lus remis à zéro).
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

  const unreadCount = chats.filter((x) => x.unread > 0).length;
  const filtered = useMemo(() => {
    const keep: Record<Filter, (x: ChatPreview) => boolean> = {
      all: () => true,
      unread: (x) => x.unread > 0,
      close: (x) => x.closeFriend,
      groups: (x) => x.type !== 'DIRECT',
    };
    return chats.filter(keep[filter]);
  }, [chats, filter]);
  const pinned = filtered.filter((x) => x.pinned);
  const recent = filtered.filter((x) => !x.pinned);

  const filters: { id: Filter; label: string; count?: number }[] = [
    { id: 'all', label: t('filterAll') },
    { id: 'unread', label: t('filterUnread'), count: unreadCount },
    { id: 'close', label: t('filterClose') },
    { id: 'groups', label: t('filterGroups') },
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <Avatar name={me?.displayName ?? 'Moi'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={44} online />
        <View style={{ flex: 1 }}>
          <Text variant="small" tone="secondary">
            {greeting(me?.displayName ?? '')}
          </Text>
          <Text variant="title" style={{ fontSize: 26, lineHeight: 31 }}>
            {t('chats')}
          </Text>
        </View>
        <RoundButton icon="search-outline" label={t('search')} onPress={() => router.push('/search')} />
        <RoundButton icon="create-outline" label={t('newChat')} primary onPress={() => router.push('/new')} />
      </View>

      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: 140, gap: 14 }}
          refreshControl={
            <RefreshControl
              tintColor={c.primary}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                data.reload();
                setTimeout(() => setRefreshing(false), 700);
              }}
            />
          }>
          {DATA_MODE === 'mock' ? <StoriesRow me={me} mine={myStories} groups={stories} /> : null}
          <FlamesCard
            flames={flames}
            onOpen={() => router.push('/flames')}
            onSend={() => flames[0] && router.push({ pathname: '/chat/[id]', params: { id: flames[0].conversationId } })}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {filters.map((f) => {
              const active = filter === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setFilter(f.id)}
                  accessibilityRole="tab"
                  aria-selected={active}
                  style={[styles.filter, { backgroundColor: active ? c.primary : c.surface, borderColor: active ? c.primary : c.border }]}>
                  <Text variant="small" style={{ color: active ? '#fff' : c.textSecondary, fontFamily: fonts.semibold }}>
                    {f.label}
                  </Text>
                  {f.count ? (
                    <View style={[styles.count, { backgroundColor: active ? '#ffffff33' : c.alert }]}>
                      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 }}>{f.count}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
          {chats.length === 0 ? (
            <StateView state="empty" title={t('emptyChats')} body={t('emptyChatsBody')} />
          ) : filtered.length === 0 ? (
            <StateView state="empty" title={t('emptyFilter')} />
          ) : (
            <View>
              {pinned.length > 0 ? (
                <>
                  <Section icon="pin-outline" label={t('pinned')} />
                  {pinned.map((x) => <ChatRow key={x.id} chat={x} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: x.id } })} />)}
                </>
              ) : null}
              {recent.length > 0 ? (
                <>
                  <Section label={t('recent')} />
                  {recent.map((x) => <ChatRow key={x.id} chat={x} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: x.id } })} />)}
                </>
              ) : null}
            </View>
          )}
        </ScrollView>
      )}
      {/* Dégradé du bas : la liste passe sous la barre flottante. */}
      <LinearGradient pointerEvents="none" colors={['transparent', c.bg]} style={styles.fade} />
    </SafeAreaView>
  );
}

function Section({ label, icon }: { label: string; icon?: 'pin-outline' }) {
  const c = useTheme();
  return (
    <View style={styles.section}>
      {icon ? <Icon name={icon} size={14} color={c.textMuted} /> : null}
      <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 36, borderRadius: radius.pill, borderWidth: 1 },
  count: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
});
