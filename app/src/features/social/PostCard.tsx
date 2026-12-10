import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { mediaSrc } from '@/core/config';
import { showError } from '@/core/errors';
import { compact, timeAgo } from '@/core/format';
import { t } from '@/core/i18n';
import { confirm, toast } from '@/core/toast';
import { fonts, radius, useTheme } from '@/core/theme';
import { REACTION_META, REACTIONS, social, type MediaItem, type Post, type PostCore, type PostKind, type Reaction } from '@/data/social';
import { shareLink } from './share';
import { ActionSheet, DemoBadge, UserAvatar, type SheetAction } from './ui';
import { VideoPlayer } from './VideoPlayer';

function MediaGrid({ media }: { media: MediaItem[] }) {
  const c = useTheme();
  if (media.length === 0) return null;
  if (media.length === 1 && media[0].type === 'video') {
    return <VideoPlayer uri={mediaSrc(media[0].url)!} height={300} />;
  }
  const cols = media.length === 1 ? 1 : 2;
  return (
    <View style={[styles.grid, { gap: 4 }]}>
      {media.map((m, i) =>
        m.type === 'video' ? (
          <View key={m.url} style={{ width: cols === 1 ? '100%' : '49.4%' }}>
            <VideoPlayer uri={mediaSrc(m.url)!} height={180} />
          </View>
        ) : (
          <Pressable
            key={m.url}
            onPress={() => Platform.OS === 'web' && window.open(mediaSrc(m.url)!, '_blank', 'noopener')}
            accessibilityRole="image"
            accessibilityLabel={t('photo')}
            style={{ width: cols === 1 ? '100%' : '49.4%' }}
          >
            <Image
              source={{ uri: mediaSrc(m.url)! }}
              style={{ width: '100%', aspectRatio: cols === 1 ? 4 / 3 : media.length === 3 && i === 0 ? 1 : 1, borderRadius: 12, backgroundColor: c.bar }}
              contentFit="cover"
              transition={200}
            />
          </Pressable>
        ),
      )}
    </View>
  );
}

function Header({ p, onMenu }: { p: PostCore; onMenu?: () => void }) {
  const c = useTheme();
  return (
    <View style={styles.header}>
      <Pressable onPress={() => router.push(`/u/${p.author.id}`)} accessibilityRole="link" accessibilityLabel={p.author.displayName}>
        <UserAvatar user={p.author} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }} onPress={() => router.push(`/u/${p.author.id}`)}>
            {p.author.displayName}
          </Text>
          {p.isDemo ? <DemoBadge /> : null}
        </View>
        <Text variant="tiny" tone="muted" numberOfLines={1}>
          {p.club ? (
            <Text variant="tiny" style={{ color: c.primaryLight }} onPress={() => router.push({ pathname: '/club/[id]', params: { id: p.club!.id } })}>
              {p.club.name} ·{' '}
            </Text>
          ) : null}
          {[p.author.headline, timeAgo(p.createdAt)].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {onMenu ? (
        <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('more')} style={{ padding: 4 }}>
          <Icon name="ellipsis-horizontal" size={20} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Action({
  icon,
  label,
  count,
  color,
  onPress,
  active,
}: {
  icon: IconName;
  label: string;
  count?: number;
  color: string;
  onPress: () => void;
  active?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={active}
      hitSlop={4}
      style={({ pressed }) => [styles.action, { backgroundColor: pressed ? c.bar : 'transparent' }]}
    >
      <Icon name={icon} size={20} color={color} />
      {count ? (
        <Text variant="small" style={{ color, fontFamily: fonts.semibold }}>
          {compact(count)}
        </Text>
      ) : null}
    </Pressable>
  );
}

const KIND_LABEL: Record<PostKind, string> = { poll: 'Sondage', article: 'Article', announcement: 'Annonce', news: 'Actualité', creation: 'Création' };

/** Sondage : barres de résultats ; toucher un choix pour voter (modifiable). */
function Poll({ p, onVote }: { p: PostCore; onVote: (i: number) => void }) {
  const c = useTheme();
  const poll = p.poll!;
  const voted = poll.myVote !== null;
  return (
    <View style={{ gap: 8 }}>
      {poll.options.map((o, i) => {
        const pct = poll.total ? Math.round((poll.counts[i] / poll.total) * 100) : 0;
        const mine = poll.myVote === i;
        return (
          <Pressable
            key={i}
            onPress={() => onVote(i)}
            accessibilityRole="button"
            accessibilityLabel={`${o}${voted ? `, ${pct} %` : ''}`}
            aria-checked={mine}
            style={[styles.pollRow, { borderColor: mine ? c.primary : c.border, backgroundColor: c.bg2 }]}
          >
            {voted ? <View style={[styles.pollFill, { width: `${pct}%`, backgroundColor: mine ? `${c.primary}55` : `${c.primary}22` }]} /> : null}
            <Text style={{ flex: 1, fontFamily: mine ? fonts.semibold : fonts.regular }}>{o}</Text>
            {voted ? <Text style={{ color: c.textSecondary, fontFamily: fonts.semibold }}>{pct} %</Text> : null}
          </Pressable>
        );
      })}
      <Text variant="tiny" tone="muted">
        {poll.total} vote{poll.total > 1 ? 's' : ''}
        {voted ? ' · touche un autre choix pour changer' : ''}
      </Text>
    </View>
  );
}

/** Résumé des réactions : 3 émojis les plus fréquents et le total. */
function ReactionSummary({ p }: { p: PostCore }) {
  const top = Object.entries(p.reactions ?? {})
    .filter(([, n]) => (n ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .slice(0, 3)
    .map(([k]) => REACTION_META[k as Reaction].emoji);
  if (!p.likeCount) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ fontSize: 15 }}>{(top.length ? top : ['👍']).join('')}</Text>
      <Text variant="tiny" tone="muted">
        {compact(p.likeCount)}
      </Text>
    </View>
  );
}

/** Publication du fil : auteur, texte, médias, partage intégré, actions (j'aime, commenter, partager). */
export const PostCard = memo(function PostCard({ post, onDeleted, detail = false }: { post: Post; onDeleted?: (id: string) => void; detail?: boolean }) {
  const c = useTheme();
  const [p, setP] = useState(post);
  const [menu, setMenu] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const [scale] = useState(() => new Animated.Value(1));
  const [picker, setPicker] = useState(false);
  const native = Platform.OS !== 'web';

  /** Réagir : `reaction` nul pour retirer. Mise à jour optimiste puis état renvoyé par le serveur. */
  const react = async (reaction: Reaction | null) => {
    setPicker(false);
    const before = p;
    const on = reaction !== null;
    setP((x) => ({ ...x, liked: on, myReaction: reaction, likeCount: x.likeCount + (on && !x.liked ? 1 : !on && x.liked ? -1 : 0) }));
    if (on) {
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.35, useNativeDriver: native, speed: 50 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: native, speed: 30 }),
      ]).start();
    }
    try {
      const r = await social.like(p.id, on, reaction ?? undefined);
      setP((x) => ({ ...x, liked: r.liked, likeCount: r.likeCount, myReaction: r.myReaction, reactions: r.reactions }));
    } catch (e) {
      setP(before);
      showError(e);
    }
  };
  const toggleLike = () => react(p.liked ? null : 'like');

  const vote = async (i: number) => {
    try {
      const r = await social.vote(p.id, i);
      setP((x) => ({ ...x, poll: r.poll }));
    } catch (e) {
      showError(e);
    }
  };

  const toggleSave = async () => {
    const saved = !p.saved;
    setP((x) => ({ ...x, saved }));
    try {
      await social.save(p.id, saved);
      toast(saved ? 'Publication enregistrée' : 'Retirée des enregistrements');
    } catch (e) {
      setP((x) => ({ ...x, saved: !saved }));
      showError(e);
    }
  };

  const repost = async () => {
    try {
      await social.createPost({ repostOfId: p.repostOf?.id ?? p.id });
      setP((x) => (x.repostOf ? x : { ...x, repostCount: x.repostCount + 1 }));
      toast(t('reposted'));
    } catch (e) {
      showError(e);
    }
  };

  const saveAction: SheetAction = {
    label: p.saved ? 'Retirer des enregistrements' : 'Enregistrer',
    icon: p.saved ? 'bookmark' : 'bookmark-outline',
    onPress: () => void toggleSave(),
  };
  const actions: SheetAction[] = p.mine
    ? [
        saveAction,
        {
          label: t('deletePost'),
          icon: 'trash-outline',
          destructive: true,
          onPress: () =>
            void confirm(t('deletePostConfirm'), t('deletePost'), t('cancel')).then(async (ok) => {
              if (!ok) return;
              try {
                await social.deletePost(p.id);
                onDeleted?.(p.id);
              } catch (e) {
                showError(e);
              }
            }),
        },
      ]
    : [
        saveAction,
        {
          label: t('report'),
          icon: 'flag-outline',
          destructive: true,
          onPress: () =>
            void confirm(t('reportConfirm'), t('report'), t('cancel')).then(async (ok) => {
              if (!ok) return;
              try {
                await social.report('POST', p.id);
                toast(t('reported'));
              } catch (e) {
                showError(e);
              }
            }),
        },
      ];

  const open = () => !detail && router.push(`/post/${p.id}`);
  const original = p.repostOf;
  const isPureRepost = !!original && !p.body && p.media.length === 0;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider }]}>
      {isPureRepost ? (
        <View style={styles.repostLine}>
          <Icon name="repeat" size={14} color={c.online} />
          <Text variant="tiny" tone="muted" onPress={() => router.push(`/u/${p.author.id}`)}>
            {t('repostedBy', { name: p.author.displayName })}
          </Text>
        </View>
      ) : null}
      <Header p={isPureRepost ? original : p} onMenu={() => setMenu(true)} />
      <Pressable onPress={open} disabled={detail} accessibilityRole={detail ? undefined : 'link'} accessibilityLabel={t('viewPost')} style={{ gap: 10 }}>
        {!isPureRepost && p.kind ? (
          <View style={[styles.kind, { backgroundColor: `${c.primary}26`, borderColor: `${c.primary}66` }]}>
            <Text variant="tiny" style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>
              {KIND_LABEL[p.kind]}
            </Text>
          </View>
        ) : null}
        {!isPureRepost && p.title ? <Text style={{ fontFamily: fonts.bold, fontSize: 19, lineHeight: 25 }}>{p.title}</Text> : null}
        {!isPureRepost && p.body ? (
          <Text style={{ lineHeight: 23 }} numberOfLines={!detail && p.kind === 'article' ? 8 : undefined}>
            {p.body}
          </Text>
        ) : null}
        {!isPureRepost && p.linkUrl ? (
          <Text
            style={{ color: c.primaryLight, textDecorationLine: 'underline' }}
            numberOfLines={1}
            onPress={() => (Platform.OS === 'web' ? window.open(p.linkUrl!, '_blank', 'noopener') : undefined)}
          >
            {p.linkUrl}
          </Text>
        ) : null}
        {!isPureRepost && p.poll ? <Poll p={p} onVote={(i) => void vote(i)} /> : null}
        {!isPureRepost ? <MediaGrid media={p.media} /> : null}
        {original ? (
          isPureRepost ? (
            <View style={{ gap: 10 }}>
              {original.body ? <Text style={{ lineHeight: 23 }}>{original.body}</Text> : null}
              <MediaGrid media={original.media} />
            </View>
          ) : (
            <Pressable onPress={() => router.push(`/post/${original.id}`)} style={[styles.embed, { borderColor: c.border }]} accessibilityRole="link">
              <Header p={original} />
              {original.body ? (
                <Text variant="callout" numberOfLines={detail ? undefined : 6}>
                  {original.body}
                </Text>
              ) : null}
              <MediaGrid media={original.media} />
            </Pressable>
          )
        ) : null}
      </Pressable>
      <ReactionSummary p={p} />
      {picker ? (
        <View style={[styles.picker, { backgroundColor: c.bg2, borderColor: c.border }]} accessibilityRole="menu">
          {REACTIONS.map((r) => (
            <Pressable
              key={r}
              onPress={() => void react(p.myReaction === r ? null : r)}
              accessibilityRole="menuitem"
              accessibilityLabel={REACTION_META[r].label}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.pickItem,
                (pressed || hovered) && { transform: [{ scale: 1.25 }] },
                p.myReaction === r && { backgroundColor: `${c.primary}33` },
              ]}
            >
              <Text style={{ fontSize: 28 }}>{REACTION_META[r].emoji}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={[styles.actions, { borderTopColor: c.divider }]}>
        <Animated.View style={{ transform: [{ scale }], flexDirection: 'row', alignItems: 'center' }}>
          <Pressable
            onPress={() => void toggleLike()}
            onLongPress={() => setPicker(true)}
            delayLongPress={300}
            accessibilityRole="button"
            accessibilityLabel={p.myReaction ? REACTION_META[p.myReaction].label : t('like')}
            aria-pressed={p.liked}
            style={({ pressed }) => [styles.action, { backgroundColor: pressed ? c.bar : 'transparent' }]}
          >
            {p.myReaction ? (
              <Text style={{ fontSize: 18 }}>{REACTION_META[p.myReaction].emoji}</Text>
            ) : (
              <Icon name="heart-outline" size={20} color={c.textSecondary} />
            )}
            <Text variant="small" style={{ color: p.myReaction ? REACTION_META[p.myReaction].color : c.textSecondary, fontFamily: fonts.semibold }}>
              {p.myReaction ? REACTION_META[p.myReaction].label : 'J’aime'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setPicker((v) => !v)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Choisir une réaction"
            style={{ paddingHorizontal: 4, height: 40, justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 15 }}>😊</Text>
          </Pressable>
        </Animated.View>
        <Action icon="chatbubble-outline" label={t('comment')} count={p.commentCount} color={c.textSecondary} onPress={() => router.push(`/post/${p.id}`)} />
        <Action icon="repeat" label={t('share')} count={(original ?? p).repostCount} color={c.textSecondary} onPress={() => setShareMenu(true)} />
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
      <ActionSheet
        visible={shareMenu}
        onClose={() => setShareMenu(false)}
        title={t('share')}
        actions={[
          { label: t('shareRepost'), icon: 'repeat', onPress: () => void repost() },
          { label: t('shareNative'), icon: 'share-outline', onPress: () => void shareLink(`/post/${(original ?? p).id}`, (original ?? p).body ?? undefined) },
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, paddingBottom: 6, gap: 10, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  repostLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: -2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  embed: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4, marginTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 40, borderRadius: 20 },
  kind: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  pollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  pollFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  picker: { flexDirection: 'row', alignSelf: 'flex-start', gap: 2, padding: 6, borderRadius: 30, borderWidth: 1 },
  pickItem: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
