import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { showError } from '@/core/errors';
import { compact, shortDate } from '@/core/format';
import { t, useLang } from '@/core/i18n';
import { useMe } from '@/core/me';
import { confirm, toast } from '@/core/toast';
import { fonts, radius, useTheme } from '@/core/theme';
import { social, type Post, type Profile } from '@/data/social';
import { FollowButton } from './FollowButton';
import { PostCard } from './PostCard';
import { shareLink } from './share';
import { usePaged } from './usePaged';
import { ActionSheet, Chip, Column, DemoBadge, IconButton, PostSkeleton, UserAvatar } from './ui';

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', minWidth: 70 }}>
      <Text style={{ fontFamily: fonts.extrabold, fontSize: 20 }}>{compact(value)}</Text>
      <Text variant="tiny" tone="muted">
        {label}
      </Text>
    </View>
  );
}

function ProfileHeader({ p, onFollowChange }: { p: Profile; onFollowChange: (following: boolean, n: number) => void }) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const openChat = async () => {
    setBusy(true);
    try {
      const id = await social.openDirect(p.id);
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <LinearGradient colors={[`${c.primary}44`, `${c.primary}00`]} style={{ height: 90, borderRadius: radius.card }} />
      <View style={{ paddingHorizontal: 4, marginTop: -48, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={[styles.avatarRing, { borderColor: c.bg }]}>
            <UserAvatar user={p} size={92} />
          </View>
          <View style={{ flex: 1 }} />
          {p.isMe ? (
            <Button title={t('editProfile')} variant="secondary" icon="pencil-outline" onPress={() => router.push('/profile/edit')} style={{ height: 42 }} />
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title={t('message')} variant="secondary" icon="chatbubble-outline" loading={busy} onPress={() => void openChat()} style={{ height: 42 }} />
              <FollowButton userId={p.id} initial={p.following} onChange={onFollowChange} />
            </View>
          )}
        </View>
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text variant="title" style={{ fontSize: 24 }} role="heading" aria-level={1}>
              {p.displayName}
            </Text>
            {p.isDemo ? <DemoBadge /> : null}
          </View>
          <Text tone="muted">
            {p.username ? `@${p.username}` : ''}
            {p.followsMe && !p.isMe ? `  ·  ${t('followsYou')}` : ''}
          </Text>
        </View>
        {p.headline ? <Text variant="bodyStrong">{p.headline}</Text> : null}
        {p.bio ? <Text tone="secondary">{p.bio}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {p.city ? (
            <View style={styles.meta}>
              <Icon name="location-outline" size={15} color={c.textMuted} />
              <Text variant="small" tone="muted">{p.city}</Text>
            </View>
          ) : null}
          {p.website ? (
            <View style={styles.meta}>
              <Icon name="link-outline" size={15} color={c.textMuted} />
              <Text variant="small" tone="primary" onPress={() => void Linking.openURL(p.website!.startsWith('http') ? p.website! : `https://${p.website}`)}>
                {p.website.replace(/^https?:\/\//, '')}
              </Text>
            </View>
          ) : null}
          <View style={styles.meta}>
            <Icon name="calendar-outline" size={15} color={c.textMuted} />
            <Text variant="small" tone="muted">{t('memberSince', { date: shortDate(p.createdAt) })}</Text>
          </View>
        </View>
        <View style={[styles.stats, { backgroundColor: c.surface, borderColor: c.divider }]}>
          <Stat value={p.postCount} label={t('postsCount')} />
          <Stat value={p.followerCount} label={t('followers')} />
          <Stat value={p.followingCount} label={t('followingCount')} />
        </View>
        {p.skills.length || p.interests.length || p.goals.length ? (
          <View style={{ gap: 10 }}>
            {p.goals.length ? (
              <View style={styles.chips}>
                {p.goals.map((g) => (
                  <Chip key={g} label={t(`goal_${g}`)} icon="flag-outline" />
                ))}
              </View>
            ) : null}
            {p.skills.length ? (
              <View style={styles.chips}>
                {p.skills.map((s) => (
                  <Chip key={s} label={s} icon="construct-outline" />
                ))}
              </View>
            ) : null}
            {p.interests.length ? (
              <View style={styles.chips}>
                {p.interests.map((s) => (
                  <Chip key={s} label={s} icon="heart-outline" />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold, marginTop: 12 }}>
          {t('posts')}
        </Text>
      </View>
    </View>
  );
}

function ProfileView({ refId, mine }: { refId: string; mine?: boolean }) {
  const c = useTheme();
  useLang();
  const data = useAsync(() => social.profile(refId), refId);
  const [profile, setProfile] = useState<Profile | null>(null);
  const p = profile ?? data.data ?? null;
  const posts = usePaged<Post>((before) => (p ? social.authorPosts(p.id, before) : Promise.resolve({ items: [], next: null })), p?.id);
  const [menu, setMenu] = useState(false);

  if (data.status === 'loading') return <StateView state="loading" />;
  if (data.status === 'error' || !p) return <StateView state="error" error={data.error} onRetry={data.reload} />;

  const block = async () => {
    if (!(await confirm(t('blockConfirm', { name: p.displayName }), t('block'), t('cancel')))) return;
    try {
      await social.block(p.id);
      toast(t('blockedDone'));
      router.back();
    } catch (e) {
      showError(e);
    }
  };
  const report = async () => {
    if (!(await confirm(t('reportConfirm'), t('report'), t('cancel')))) return;
    try {
      await social.report('USER', p.id);
      toast(t('reported'));
    } catch (e) {
      showError(e);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <Column style={styles.top}>
        {!mine ? <IconButton icon="arrow-back" label={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
        <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>
          {mine ? t('tabProfile') : p.displayName}
        </Text>
        <IconButton icon="share-outline" label={t('shareProfile')} onPress={() => void shareLink(`/u/${p.username ?? p.id}`, p.displayName)} />
        {mine ? (
          <IconButton icon="settings-outline" label={t('settings')} onPress={() => router.push('/settings')} />
        ) : (
          <IconButton icon="ellipsis-horizontal" label={t('more')} onPress={() => setMenu(true)} />
        )}
      </Column>
      <FlatList
        data={posts.status === 'loading' ? [] : posts.items}
        keyExtractor={(x) => x.id}
        ListHeaderComponent={
          <Column style={{ paddingHorizontal: 16 }}>
            <ProfileHeader p={p} onFollowChange={(following, followerCount) => setProfile({ ...p, following, followerCount })} />
          </Column>
        }
        renderItem={({ item }) => (
          <Column style={{ paddingHorizontal: 16 }}>
            <PostCard post={item} onDeleted={(id) => posts.setItems((xs) => xs.filter((x) => x.id !== id))} />
          </Column>
        )}
        ListEmptyComponent={
          posts.status === 'loading' ? (
            <Column style={{ paddingHorizontal: 16, paddingTop: 8 }}>
              <PostSkeleton />
            </Column>
          ) : (
            <View style={{ padding: 24, alignItems: 'center', gap: 12 }}>
              <Text tone="muted">{t('noPostsYet')}</Text>
              {p.isMe ? <Button title={t('newPost')} icon="add" onPress={() => router.push('/post/new')} /> : null}
            </View>
          )
        }
        contentContainerStyle={{ paddingBottom: 140, paddingTop: 8 }}
        onEndReached={posts.more}
        onEndReachedThreshold={0.6}
      />
      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        actions={[
          { label: t('report'), icon: 'flag-outline', onPress: () => void report() },
          { label: t('block'), icon: 'ban-outline', destructive: true, onPress: () => void block() },
        ]}
      />
    </SafeAreaView>
  );
}

export function MyProfileScreen() {
  const me = useMe();
  if (!me) return <StateView state="loading" />;
  return <ProfileView refId={me.id} mine />;
}

export function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfileView refId={id} />;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  avatarRing: { borderWidth: 4, borderRadius: 60 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 14, borderRadius: radius.card, borderWidth: 1, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
