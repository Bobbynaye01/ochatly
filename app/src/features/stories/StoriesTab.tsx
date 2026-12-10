import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { useSession } from '@/core/session';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { StoryGroup } from '@/data/models';
import { timeAgo } from './timeAgo';

function StoryCard({ group }: { group: StoryGroup }) {
  const c = useTheme();
  const last = group.stories[group.stories.length - 1];
  const seen = group.stories.every((s) => s.seen);
  const ring = seen ? c.border : group.closeFriend ? c.online : c.primary;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/story/[userId]', params: { userId: group.userId } })}
      accessibilityRole="button"
      accessibilityLabel={group.name}
      style={[styles.card, { borderColor: ring }]}>
      <Image
        source={{ uri: last.media.uri }}
        placeholder={last.media.blurhash ? { blurhash: last.media.blurhash } : undefined}
        cachePolicy="memory-disk"
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: seen ? '#0D0A1780' : '#0D0A1733' }]} />
      <View style={styles.cardTop}>
        <Avatar name={group.name} seed={group.userId} size={34} ring={seen ? 'seen' : group.closeFriend ? 'close' : 'unseen'} />
        {group.stories.length > 1 ? (
          <View style={styles.count}>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 11 }}>{group.stories.length}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.cardBottom}>
        <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 14 }} numberOfLines={1}>
          {group.name}
        </Text>
        <Text style={{ color: '#FFFFFFCC', fontFamily: fonts.medium, fontSize: 11 }}>{timeAgo(last.createdAt)}</Text>
      </View>
    </Pressable>
  );
}

/** Onglet Stories : ma story, puis les nouvelles et celles déjà vues. */
export function StoriesTab() {
  const c = useTheme();
  useLang();
  const me = useSession((s) => s.user);
  const data = useAsync(() => Promise.all([repos.stories.mine(), repos.stories.feed()]));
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
  const [mine, feed] = data.data ?? [[], []];
  const fresh = feed.filter((g) => g.stories.some((s) => !s.seen));
  const seen = feed.filter((g) => g.stories.every((s) => s.seen));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <Text variant="title">{t('stories')}</Text>
        <Pressable
          onPress={() => router.push('/story/create')}
          accessibilityRole="button"
          accessibilityLabel={t('createStory')}
          style={[styles.round, { backgroundColor: c.primary }, blueShadow(0.6)]}>
          <Icon name="add" size={24} color="#fff" />
        </Pressable>
      </View>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
          <Pressable
            onPress={() => router.push(mine.length ? { pathname: '/story/[userId]', params: { userId: 'me' } } : '/story/create')}
            accessibilityRole="button"
            style={[styles.mine, { backgroundColor: c.surface, borderColor: c.divider }]}>
            <Avatar name={me?.displayName ?? '?'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={56} ring={mine.length ? 'unseen' : null} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{mine.length ? t('myStory') : t('addToStory')}</Text>
              <Text variant="small" tone="secondary">
                {mine.length ? timeAgo(mine[mine.length - 1].createdAt) : t('addToStoryBody')}
              </Text>
            </View>
            <Icon name={mine.length ? 'eye-outline' : 'camera-outline'} size={22} color={c.primaryLight} />
          </Pressable>

          {feed.length === 0 ? <StateView state="empty" title={t('noStories')} body={t('noStoriesBody')} /> : null}
          {fresh.length ? (
            <>
              <Text variant="tiny" tone="muted" style={styles.section}>
                {t('newStories')}
              </Text>
              <View style={styles.grid}>{fresh.map((g) => <StoryCard key={g.userId} group={g} />)}</View>
            </>
          ) : null}
          {seen.length ? (
            <>
              <Text variant="tiny" tone="muted" style={styles.section}>
                {t('seenStories')}
              </Text>
              <View style={styles.grid}>{seen.map((g) => <StoryCard key={g.userId} group={g} />)}</View>
            </>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.card, borderWidth: 1 },
  section: { textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '31.5%', aspectRatio: 9 / 15, borderRadius: 16, overflow: 'hidden', borderWidth: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', padding: 6 },
  count: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#0D0A17AA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  cardBottom: { position: 'absolute', left: 8, right: 8, bottom: 8 },
});
