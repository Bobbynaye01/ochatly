import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { useMe } from '@/core/me';
import { fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { ChatPreview } from '@/data/models';
import { storiesApi, storyNav, type StoryGroupItem } from '@/data/stories';
import { createMenu } from './createMenu';
import { Badge, Chips, Face, FlameCount, SearchField, SectionHeader, TopHeader } from './kit';
import { listTime, duration } from './time';

type Filter = 'all' | 'unread' | 'groups';

/** Bulle « Ma story » : ma photo (anneau violet) si j'ai une story, sinon « + ». */
function MyStory({ group }: { group: StoryGroupItem | null }) {
  const c = useTheme();
  const me = useMe();
  return (
    <Pressable
      style={styles.storyItem}
      accessibilityRole="button"
      accessibilityLabel={group ? 'Voir ma story' : 'Ajouter une story'}
      onPress={() => {
        if (group) {
          storyNav.set([group]);
          router.push({ pathname: '/story/[userId]', params: { userId: group.user.id } });
        } else router.push('/lens?for=story');
      }}>
      {group ? (
        <View>
          <Face name={me?.displayName ?? '·'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={58} ring="violet" />
          <View style={[styles.plusDot, { backgroundColor: c.primary, borderColor: c.bg }]}>
            <Glyph name="plus" size={12} color="#fff" weight={2.6} />
          </View>
        </View>
      ) : (
        <View style={[styles.addStory, { borderColor: c.primary, backgroundColor: c.surface }]}>
          <Glyph name="plus" size={26} color={c.primary} weight={2.2} />
        </View>
      )}
      <Text numberOfLines={1} style={[styles.storyName, { color: c.textSecondary }]}>
        Ma story
      </Text>
    </Pressable>
  );
}

function ChatRow({ chat, onPress }: { chat: ChatPreview; onPress: () => void }) {
  const c = useTheme();
  const unread = chat.unread > 0;
  const last = chat.lastMessage;
  const isGroup = chat.type !== 'DIRECT';
  const icon = last?.kind === 'voice' ? 'mic' : last?.kind === 'photo' ? 'image' : last?.kind === 'video' ? 'video' : null;
  const text = last
    ? `${last.senderName && isGroup && !last.mine ? `${last.senderName.split(' ')[0]} : ` : last.mine ? 'Vous : ' : ''}${
        last.kind === 'voice' && last.durationSec ? `Message vocal · ${duration(last.durationSec)}` : last.text
      }`
    : 'Nouvelle discussion';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${chat.title}${unread ? `, ${chat.unread} non lus` : ''}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: `${c.surface}80` }]}>
      <View style={[styles.unreadDot, { backgroundColor: unread ? c.primary : 'transparent' }]} />
      {isGroup ? (
        <View style={[styles.groupFace, { backgroundColor: c.primary }]}>
          <Glyph name="clubs" size={24} color="#fff" weight={1.9} />
        </View>
      ) : (
        <Face name={chat.title} seed={chat.peerId ?? chat.id} uri={chat.avatarUrl} size={52} />
      )}
      <View style={[styles.rowBody, { borderBottomColor: c.divider }]}>
        <View style={styles.rowTop}>
          <View style={styles.nameWrap}>
            <Text numberOfLines={1} style={styles.name}>
              {chat.title}
            </Text>
            {chat.flame ? <FlameCount days={chat.flame.days} atRisk={chat.flame.atRisk} size={15} /> : null}
          </View>
          <Text style={[styles.time, { color: c.textSecondary }]}>{chat.updatedAt ? listTime(chat.updatedAt) : ''}</Text>
        </View>
        <View style={styles.rowBottom}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            {icon ? <Glyph name={icon} size={16} color={c.textSecondary} /> : null}
            <Text numberOfLines={1} style={[styles.preview, { color: unread ? c.text : c.textSecondary }]}>
              {text}
            </Text>
          </View>
          {unread ? <Badge n={chat.unread} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

export function ChatsHome() {
  const c = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const data = useAsync(() => Promise.all([repos.chats.conversations(), storiesApi.feed().catch(() => ({ mine: null, friends: [] }))]));
  const [chats = [], stories = { mine: null, friends: [] }] = data.data ?? [];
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
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter(
      (x) =>
        (filter === 'all' || (filter === 'unread' ? x.unread > 0 : x.type !== 'DIRECT')) &&
        (!q || x.title.toLowerCase().includes(q) || (x.username ?? '').toLowerCase().includes(q.replace(/^@/, ''))),
    );
  }, [chats, filter, query]);

  const header = (
    <View style={{ gap: 14, paddingBottom: 4 }}>
      <TopHeader onPlus={createMenu.open} />
      <View style={{ paddingHorizontal: 16 }}>
        <SectionHeader title="Stories" action="Tout afficher" onAction={() => router.navigate('/stories')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4 }}>
        <MyStory group={stories.mine} />
        {stories.friends.map((g, i) => (
          <Pressable
            key={g.user.id}
            style={styles.storyItem}
            accessibilityRole="button"
            accessibilityLabel={`Story de ${g.user.displayName}`}
            onPress={() => {
              storyNav.set(stories.friends.slice(i));
              router.push({ pathname: '/story/[userId]', params: { userId: g.user.id } });
            }}>
            <Face name={g.user.displayName} seed={g.user.id} uri={g.user.avatarUrl} size={58} ring={g.allSeen ? 'seen' : 'story'} />
            <Text numberOfLines={1} style={[styles.storyName, { color: c.text }]}>
              {g.user.displayName.split(' ')[0]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher une discussion..." />
        <SectionHeader title="Messages" action="Tout afficher" onAction={() => router.push('/friends')} />
        <Chips<Filter>
          items={[
            { key: 'all', label: 'Tous' },
            { key: 'unread', label: 'Non lus', badge: unreadCount || undefined },
            { key: 'groups', label: 'Groupes' },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={list}
        keyExtractor={(x) => x.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => <ChatRow chat={item} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })} />}
        contentContainerStyle={{ paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.primary}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.resolve(refresh()).finally(() => setRefreshing(false));
            }}
          />
        }
        ListEmptyComponent={
          data.status === 'loading' ? (
            <View style={{ alignItems: 'center', paddingTop: 40 }}>
              <Mascot size={90} mood="idle" label="Chargement" />
            </View>
          ) : data.status === 'error' ? (
            <View style={styles.empty}>
              <Mascot size={110} mood="sad" />
              <Text style={styles.emptyTitle}>Connexion impossible</Text>
              <Text style={{ color: c.textSecondary, textAlign: 'center' }}>Vérifie ta connexion, puis réessaie.</Text>
              <Pressable onPress={refresh} style={[styles.emptyBtn, { backgroundColor: c.primary }]} accessibilityRole="button">
                <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Réessayer</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.empty}>
              <Mascot size={120} mood="invite" />
              <Text style={styles.emptyTitle}>{query || filter !== 'all' ? 'Rien par ici' : 'Ta messagerie est vide'}</Text>
              <Text style={{ color: c.textSecondary, textAlign: 'center' }}>
                {query || filter !== 'all' ? 'Aucune discussion ne correspond.' : 'Ajoute un ami par son @username pour commencer à discuter.'}
              </Text>
              <Pressable onPress={() => router.push('/friends')} style={[styles.emptyBtn, { backgroundColor: c.primary }]} accessibilityRole="button">
                <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Ajouter un ami</Text>
              </Pressable>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  storyItem: { width: 74, alignItems: 'center', gap: 6 },
  storyName: { fontFamily: fonts.medium, fontSize: 12, maxWidth: 72 },
  addStory: { width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  plusDot: { position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, borderRadius: 11, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 16, gap: 10 },
  unreadDot: { width: 7, height: 7, borderRadius: 4 },
  groupFace: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, minWidth: 0, paddingVertical: 12, gap: 3, borderBottomWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nameWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21, flexShrink: 1 },
  time: { fontFamily: fonts.regular, fontSize: 12 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  preview: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, flexShrink: 1 },
  empty: { alignItems: 'center', gap: 8, paddingHorizontal: 28, paddingTop: 24 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17, marginTop: 4 },
  emptyBtn: { marginTop: 6, height: 42, paddingHorizontal: 22, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
