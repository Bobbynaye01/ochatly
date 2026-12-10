import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { CONTENT_MAX, useIsWide } from '@/core/layout';
import { meStore, useMe, useUnread } from '@/core/me';
import { fonts, radius, useTheme } from '@/core/theme';
import { social, type Post } from '@/data/social';
import { InstallCard } from './InstallCard';
import { PostCard } from './PostCard';
import { RightRail } from './RightRail';
import { usePaged } from './usePaged';
import { Column, IconButton, PostSkeleton, UserAvatar } from './ui';

const logo = require('../../../assets/brand/logo_256.png');

function Tabs({ value, onChange }: { value: 'foryou' | 'following'; onChange: (v: 'foryou' | 'following') => void }) {
  const c = useTheme();
  return (
    <View style={[styles.tabs, { backgroundColor: c.surface }]} role="tablist">
      {(['foryou', 'following'] as const).map((v) => {
        const active = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            role="tab"
            aria-selected={active}
            style={[styles.tab, active && { backgroundColor: c.primary }]}>
            <Text variant="small" style={{ color: active ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
              {v === 'foryou' ? t('forYou') : t('followingTab')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Composer() {
  const c = useTheme();
  const me = useMe();
  if (!me) return null;
  return (
    <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.divider }]}>
      <UserAvatar user={me} size={40} />
      <Pressable
        onPress={() => router.push('/post/new')}
        accessibilityRole="button"
        style={[styles.composerInput, { backgroundColor: c.bg, borderColor: c.border }]}>
        <Text tone="muted" numberOfLines={1}>
          {t('composerPrompt', { name: me.displayName.split(' ')[0] })}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => router.push('/ai')}
        accessibilityRole="button"
        accessibilityLabel={t('aiTitle')}
        style={[styles.aiBtn, { backgroundColor: `${c.primary}26` }]}>
        <Icon name="sparkles" size={20} color={c.primaryLighter} />
      </Pressable>
    </View>
  );
}

export function FeedScreen() {
  const c = useTheme();
  useLang();
  const wide = useIsWide();
  const { width } = useWindowDimensions();
  const unread = useUnread();
  const [tab, setTab] = useState<'foryou' | 'following'>('foryou');
  const feed = usePaged<Post>((cursor) => social.feed(tab, cursor), tab);
  const showRail = width >= 1280;

  useFocusEffect(
    useCallback(() => {
      void meStore.refreshUnread();
    }, []),
  );

  const header = (
    <Column style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 12 }}>
      {!wide ? (
        <View style={styles.top}>
          <Image source={logo} style={{ width: 34, height: 34, borderRadius: 10 }} accessibilityLabel="Ochatly" />
          <Text style={{ flex: 1, fontFamily: fonts.extrabold, fontSize: 24, letterSpacing: -0.6, color: c.text }}>Ochatly</Text>
          <IconButton icon="search" label={t('search')} onPress={() => router.push('/search')} />
          <IconButton icon="notifications-outline" label={t('notifications')} badge={unread} onPress={() => router.push('/notifications')} />
        </View>
      ) : null}
      <InstallCard />
      <Composer />
      <Tabs value={tab} onChange={setTab} />
    </Column>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center' }}>
        <View style={{ flex: 1, maxWidth: showRail ? CONTENT_MAX + 32 : undefined }}>
          {feed.status === 'error' ? (
            <>
              {header}
              <StateView state="error" error={feed.error} onRetry={feed.reload} />
            </>
          ) : (
            <FlatList
              data={feed.status === 'loading' ? [] : feed.items}
              keyExtractor={(p) => p.id}
              ListHeaderComponent={header}
              contentContainerStyle={{ paddingTop: wide ? 16 : 0, paddingBottom: 140 }}
              renderItem={({ item }) => (
                <Column style={{ paddingHorizontal: 16 }}>
                  <PostCard post={item} onDeleted={(id) => feed.setItems((xs) => xs.filter((x) => x.id !== id))} />
                </Column>
              )}
              ListEmptyComponent={
                feed.status === 'loading' ? (
                  <Column style={{ paddingHorizontal: 16 }}>
                    <PostSkeleton />
                    <PostSkeleton />
                    <PostSkeleton />
                  </Column>
                ) : (
                  <StateView state="empty" title={t('emptyFeed')} body={t('emptyFeedBody')} />
                )
              }
              ListFooterComponent={
                feed.status === 'ready' && feed.items.length > 0 ? (
                  feed.hasMore ? (
                    <Column style={{ paddingHorizontal: 16 }}>
                      <PostSkeleton />
                    </Column>
                  ) : (
                    <Text tone="muted" variant="small" style={{ textAlign: 'center', padding: 20 }}>
                      {t('endOfFeed')}
                    </Text>
                  )
                ) : undefined
              }
              onEndReached={feed.more}
              onEndReachedThreshold={0.6}
              refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={feed.refresh} tintColor={c.primary} />}
            />
          )}
        </View>
        {showRail ? <RightRail /> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 6 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  tab: { paddingHorizontal: 18, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.card, borderWidth: 1 },
  composerInput: { flex: 1, height: 44, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 16 },
  aiBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
