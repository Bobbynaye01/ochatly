import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { NetworkStateType, useNetworkState } from 'expo-network';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { useSession } from '@/core/session';
import { useSettings } from '@/core/settings';
import { fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Story, StoryGroup } from '@/data/models';
import { StoryTextLayer } from './StoryTextLayer';
import { timeAgo } from './timeAgo';
import { ViewersSheet } from './ViewersSheet';
import { NATIVE_DRIVER } from '@/core/animation';

const DURATION = 5000;
const QUICK = ['❤️', '😂', '😮', '🔥'];

/**
 * Lecteur plein écran. Toucher à droite : suivante ; à gauche : précédente ;
 * appui long : pause ; glisser vers le bas : fermer. Enchaîne les personnes du fil.
 */
export function StoryViewerScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  useLang();
  const c = useTheme();
  const me = useSession((s) => s.user);
  const { height } = useWindowDimensions();
  const network = useNetworkState();
  const { dataSaver } = useSettings();
  const [groups, setGroups] = useState<StoryGroup[] | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const [g, setG] = useState(0);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState('');
  const [typing, setTyping] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [progress] = useState(() => new Animated.Value(0));
  const [dragY] = useState(() => new Animated.Value(0));
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  const isMine = userId === 'me';
  useEffect(() => {
    let alive = true;
    const load = isMine
      ? repos.stories.mine().then((s): StoryGroup[] => [{ userId: 'me', name: me?.displayName ?? t('myStory'), closeFriend: false, stories: s }])
      : repos.stories.feed();
    load.then(
      (list) => {
        if (!alive) return;
        const start = Math.max(0, list.findIndex((x) => x.userId === userId));
        setGroups(list);
        setG(start);
        // On reprend à la première story non vue de cette personne.
        const firstUnseen = list[start]?.stories.findIndex((s) => !s.seen) ?? 0;
        setI(firstUnseen > 0 ? firstUnseen : 0);
      },
      (e: unknown) => alive && setFailed(e ?? new Error('load')),
    );
    return () => {
      alive = false;
    };
  }, [userId, isMine, me?.displayName]);

  const group = groups?.[g];
  const story: Story | undefined = group?.stories[i];

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  const next = useCallback(() => {
    if (!groups || !group) return;
    if (i < group.stories.length - 1) return setI(i + 1);
    if (!isMine && g < groups.length - 1) {
      setG(g + 1);
      return setI(0);
    }
    close();
  }, [groups, group, i, g, isMine, close]);

  const prev = () => {
    if (i > 0) return setI(i - 1);
    if (g > 0 && groups) {
      setG(g - 1);
      setI(groups[g - 1].stories.length - 1);
    } else {
      progress.setValue(0);
      startFrom(0);
    }
  };

  const startFrom = useCallback(
    (from: number) => {
      anim.current?.stop();
      anim.current = Animated.timing(progress, {
        toValue: 1,
        duration: DURATION * (1 - from),
        easing: Easing.linear,
        useNativeDriver: false,
      });
      anim.current.start(({ finished }) => finished && next());
    },
    [progress, next],
  );

  // Nouvelle story : marquée vue, barre remise à zéro, lecture.
  useEffect(() => {
    if (!story) return;
    if (!story.seen && !isMine) void repos.stories.markSeen(story.id).catch(() => {});
    progress.setValue(0);
    startFrom(0);
    // Story suivante préchargée en Wi-Fi seulement, et jamais en mode économie de données.
    const upcoming = group?.stories[i + 1] ?? groups?.[g + 1]?.stories[0];
    if (upcoming && !dataSaver && network.type !== NetworkStateType.CELLULAR) void Image.prefetch(upcoming.media.uri);
    return () => anim.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);

  // Pause : appui long, saisie d'une réponse, liste des vues ouverte.
  const holding = paused || typing || viewersOpen;
  useEffect(() => {
    if (!story) return;
    if (holding) {
      anim.current?.stop();
    } else {
      progress.stopAnimation((v) => startFrom(v));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 1800);
    return () => clearTimeout(timer);
  }, [toast]);

  // Glisser vers le bas pour fermer.
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, gs) => gs.dy > 12 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderGrant: () => setPaused(true),
      onPanResponderMove: (_e, gs) => dragY.setValue(Math.max(0, gs.dy)),
      onPanResponderRelease: (_e, gs) => {
        if (gs.dy > 120) {
          Animated.timing(dragY, { toValue: height, duration: 180, useNativeDriver: NATIVE_DRIVER }).start(close);
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: NATIVE_DRIVER }).start();
          setPaused(false);
        }
      },
    }),
  );

  if (failed) return <StateView state="error" error={failed} onRetry={() => router.replace({ pathname: '/story/[userId]', params: { userId } })} />;
  if (!groups || !group || !story) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {groups && !story ? <StateView state="empty" title={t('noStories')} /> : <StateView state="loading" />}
      </View>
    );
  }

  const sendReply = async (text: string) => {
    setReply('');
    setTyping(false);
    await repos.stories.reply(story.id, text).catch(() => {});
    setToast(t('replySent'));
  };

  return (
    <Animated.View
      {...pan.panHandlers}
      style={{
        flex: 1,
        backgroundColor: '#000',
        transform: [{ translateY: dragY }, { scale: dragY.interpolate({ inputRange: [0, height], outputRange: [1, 0.85] }) }],
        opacity: dragY.interpolate({ inputRange: [0, height * 0.6], outputRange: [1, 0.4], extrapolate: 'clamp' }),
      }}>
      <Image
        source={{ uri: story.media.uri }}
        placeholder={story.media.blurhash ? { blurhash: story.media.blurhash } : undefined}
        cachePolicy="memory-disk"
        contentFit="cover"
        transition={150}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0000001F' }]} />
      {story.text ? <StoryTextLayer text={story.text} /> : null}

      {/* Zones de toucher : gauche = précédente, droite = suivante, appui long = pause. */}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable
          style={{ flex: 1 }}
          onPress={prev}
          onLongPress={() => setPaused(true)}
          onPressOut={() => paused && setPaused(false)}
          delayLongPress={220}
          accessibilityRole="button"
          accessibilityLabel="Story précédente"
        />
        <Pressable
          style={{ flex: 2 }}
          onPress={next}
          onLongPress={() => setPaused(true)}
          onPressOut={() => paused && setPaused(false)}
          delayLongPress={220}
          accessibilityRole="button"
          accessibilityLabel="Story suivante"
        />
      </View>

      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View pointerEvents="box-none">
          <View style={styles.bars}>
            {group.stories.map((s, k) => (
              <View key={s.id} style={styles.barTrack}>
                <Animated.View
                  style={[
                    styles.barFill,
                    {
                      width:
                        k < i ? '100%' : k > i ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                    },
                  ]}
                />
              </View>
            ))}
          </View>
          <View style={styles.top}>
            <Avatar name={group.name} seed={group.userId} size={36} uri={isMine ? me?.avatarUrl : undefined} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{isMine ? t('myStory') : group.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.time}>{timeAgo(story.createdAt)}</Text>
                {story.audience === 'close' ? (
                  <View style={[styles.close, { backgroundColor: c.online }]}>
                    <Icon name="star" size={10} color="#0D0A17" />
                    <Text style={{ color: '#0D0A17', fontFamily: fonts.bold, fontSize: 10 }}>{t('closeFriendsBadge')}</Text>
                  </View>
                ) : null}
              </View>
            </View>
            {paused ? <Icon name="pause" size={20} color="#fff" /> : null}
            <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')} style={styles.iconBtn}>
              <Icon name="close" size={28} color="#fff" />
            </Pressable>
          </View>
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {isMine ? (
            <Pressable onPress={() => setViewersOpen(true)} style={styles.viewersBtn} accessibilityRole="button">
              <Icon name="eye-outline" size={22} color="#fff" />
              <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>{t('viewers')}</Text>
              <Icon name="chevron-up" size={18} color="#fff" />
            </Pressable>
          ) : (
            <View style={styles.bottom}>
              <TextInput
                value={reply}
                onChangeText={setReply}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                placeholder={t('replyTo', { name: group.name })}
                placeholderTextColor="#FFFFFFB3"
                style={styles.replyInput}
                returnKeyType="send"
                onSubmitEditing={() => reply.trim() && void sendReply(reply.trim())}
              />
              {reply.trim() ? (
                <Pressable onPress={() => void sendReply(reply.trim())} style={[styles.send, { backgroundColor: c.primary }]} accessibilityRole="button" accessibilityLabel={t('send')}>
                  <Icon name="send" size={18} color="#fff" />
                </Pressable>
              ) : (
                QUICK.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => {
                      void repos.stories.react(story.id, e).catch(() => {});
                      setToast(`${e}  ${t('reactionSent')}`);
                    }}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('react')} ${e}`}
                    style={styles.quick}>
                    <Text style={{ fontSize: 24, lineHeight: 30 }}>{e}</Text>
                  </Pressable>
                ))
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {toast ? (
        <View style={styles.toast} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>{toast}</Text>
        </View>
      ) : null}
      {isMine ? (
        <ViewersSheet
          visible={viewersOpen}
          storyId={story.id}
          onClose={() => setViewersOpen(false)}
          onDeleted={() => {
            setViewersOpen(false);
            close();
          }}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingTop: 8 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF59', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#fff' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10 },
  name: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  time: { color: '#FFFFFFCC', fontFamily: fonts.medium, fontSize: 12 },
  close: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingBottom: 12 },
  replyInput: {
    flex: 1,
    minWidth: 0,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FFFFFF99',
    paddingHorizontal: 18,
    color: '#fff',
    fontFamily: fonts.medium,
    fontSize: 15,
    backgroundColor: '#00000033',
    outlineStyle: 'none',
  } as never,
  quick: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  viewersBtn: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, minHeight: 44, marginBottom: 16, borderRadius: 999, backgroundColor: '#00000055' },
  toast: { position: 'absolute', alignSelf: 'center', top: '45%', backgroundColor: '#000000AA', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
});
