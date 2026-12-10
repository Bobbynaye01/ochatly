import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NATIVE_DRIVER } from '@/core/animation';
import { Glyph } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { mediaSrc } from '@/core/config';
import { showError } from '@/core/errors';
import { useMe } from '@/core/me';
import { useReducedMotion } from '@/core/motion';
import { confirm, toast } from '@/core/toast';
import { fonts } from '@/core/theme';
import { social } from '@/data/social';
import { storiesApi, storyNav, type StoryGroupItem, type StoryViewerItem } from '@/data/stories';
import { Face } from './kit';
import { agoLong } from './time';

const PHOTO_MS = 5500;
const QUICK = ['😍', '😂', '🔥', '👏', '😮', '😢'];

/** Vidéo plein écran (web : balise <video> ; la durée pilote la barre de progression). */
function StoryVideo({ uri, paused, onDuration, onEnd }: { uri: string; paused: boolean; onDuration: (ms: number) => void; onEnd: () => void }) {
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (!el) return;
    if (paused) el.pause();
    else void el.play().catch(() => {});
  }, [paused, uri, el]);
  if (Platform.OS !== 'web') return null;
  return createElement('video', {
    ref: setEl,
    src: uri,
    playsInline: true,
    autoPlay: true,
    muted: false,
    onLoadedMetadata: (e: { currentTarget: HTMLVideoElement }) => onDuration(e.currentTarget.duration * 1000),
    onEnded: onEnd,
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' },
  });
}

/**
 * Lecteur de stories plein écran (maquette 03) : barres de progression, auteur et heure,
 * texte et lieu, réponse privée, réaction, partage. Toucher à droite/gauche : suivante/précédente ;
 * appui long : pause ; glisser vers le bas : fermer. Mes stories : liste des spectateurs, suppression.
 */
export function StoryPlayer() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const me = useMe();
  const reduce = useReducedMotion();
  const [groups] = useState<StoryGroupItem[]>(() => storyNav.get());
  const [gi, setGi] = useState(() => Math.max(0, groups.findIndex((g) => g.user.id === userId)));
  const group = groups[gi];
  const firstUnseen = group ? group.stories.findIndex((s) => !s.seen) : 0;
  const [si, setSi] = useState(firstUnseen > 0 ? firstUnseen : 0);
  const story = group?.stories[si];
  const mine = !!story && story.userId === me?.id;
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState('');
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerItem[] | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [heart] = useState(() => new Animated.Value(0));
  const [videoMs, setVideoMs] = useState<number | null>(null);
  const elapsed = useRef(0);

  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/stories')), []);
  const next = useCallback(() => {
    if (!group) return close();
    elapsed.current = 0;
    setVideoMs(null);
    if (si < group.stories.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) {
      setGi(gi + 1);
      setSi(0);
    } else close();
  }, [group, groups.length, gi, si, close]);
  const prev = () => {
    elapsed.current = 0;
    setVideoMs(null);
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(0);
    }
  };

  // Vue enregistrée (le serveur ignore mes propres stories).
  useEffect(() => {
    if (story && !mine && !story.seen) void storiesApi.view(story.id).catch(() => {});
  }, [story, mine]);

  // Progression : 5,5 s par photo, durée réelle pour une vidéo ; pause pendant la saisie et les menus.
  const holding = paused || typing || menu || viewers !== null;
  const total = story?.isVideo ? (videoMs ?? 15000) : PHOTO_MS;
  useEffect(() => {
    if (!story || holding) return;
    progress.setValue(elapsed.current / total);
    const start = Date.now() - elapsed.current;
    const a = Animated.timing(progress, { toValue: 1, duration: Math.max(0, total - elapsed.current), easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => {
      if (finished && !(story.isVideo && Platform.OS === 'web')) next();
    });
    return () => {
      a.stop();
      elapsed.current = Math.min(total, Date.now() - start);
    };
  }, [story, holding, total, progress, next]);

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 120) close();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: NATIVE_DRIVER }).start();
      },
    }),
  );

  if (!group || !story) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ color: '#fff' }}>Cette story n’est plus disponible.</Text>
        <Pressable onPress={close} style={{ marginTop: 16 }}>
          <Text style={{ color: '#AD75FF' }}>Fermer</Text>
        </Pressable>
      </View>
    );
  }

  const sendReply = async (text: string) => {
    const body = text.trim();
    if (!body) return;
    setReply('');
    setTyping(false);
    try {
      await storiesApi.reply(story.id, body);
      toast('Réponse envoyée dans votre discussion');
    } catch (e) {
      showError(e);
    }
  };
  const like = async () => {
    setLiked((l) => ({ ...l, [story.id]: true }));
    if (!reduce) {
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, friction: 4, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(heart, { toValue: 0, duration: 300, delay: 350, useNativeDriver: NATIVE_DRIVER }),
      ]).start();
    }
    await storiesApi.react(story.id, '❤️').catch(showError);
  };
  const share = async () => {
    const url = mediaSrc(story.mediaUrl)!;
    const nav = globalThis.navigator as Navigator | undefined;
    if (Platform.OS === 'web' && nav?.share) await nav.share({ title: `Story de ${group.user.displayName}`, url }).catch(() => {});
    else if (Platform.OS === 'web' && nav?.clipboard) {
      await nav.clipboard.writeText(url);
      toast('Lien copié');
    }
  };
  const meta = story.meta ?? {};
  const uri = mediaSrc(story.mediaUrl)!;

  return (
    <Animated.View
      {...pan.panHandlers}
      style={[
        styles.root,
        {
          transform: [{ translateY: drag }, { scale: drag.interpolate({ inputRange: [0, 400], outputRange: [1, 0.88], extrapolate: 'clamp' }) }],
          borderRadius: drag.interpolate({ inputRange: [0, 60], outputRange: [0, 28], extrapolate: 'clamp' }),
        },
      ]}>
      {story.isVideo ? (
        <StoryVideo uri={uri} paused={holding} onDuration={setVideoMs} onEnd={next} />
      ) : (
        <>
          {/* Fond flouté de la même photo, puis la photo entière par-dessus : rien n'est coupé (tête, cadrage). */}
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} accessible={false} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} pointerEvents="none" />
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={180} accessibilityLabel={story.caption ?? `Story de ${group.user.displayName}`} />
        </>
      )}
      <LinearGradient colors={['rgba(8,5,16,0.65)', 'transparent']} style={styles.topShade} pointerEvents="none" />
      <LinearGradient colors={['transparent', 'rgba(8,5,16,0.75)']} style={styles.bottomShade} pointerEvents="none" />

      {/* Zones tactiles : gauche = précédente, droite = suivante, appui long = pause. */}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable style={{ flex: 1 }} onPress={prev} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={200} accessibilityLabel="Story précédente" />
        <Pressable style={{ flex: 2 }} onPress={next} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={200} accessibilityLabel="Story suivante" />
      </View>

      <SafeAreaView edges={['top', 'bottom']} style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.bars} pointerEvents="none">
          {group.stories.map((s, i) => (
            <View key={s.id} style={styles.track}>
              <Animated.View
                style={[
                  styles.fill,
                  {
                    width: i < si ? '100%' : i > si ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                  },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.head}>
          <Pressable onPress={() => router.push({ pathname: '/u/[id]', params: { id: group.user.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }} accessibilityRole="button">
            <Face name={group.user.displayName} seed={group.user.id} uri={group.user.avatarUrl} size={56} ring="violet" />
            <View>
              <Text style={styles.name}>{mine ? 'Ma story' : group.user.displayName}</Text>
              <Text style={styles.ago}>{agoLong(story.createdAt)}</Text>
            </View>
          </Pressable>
          <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Options" style={styles.headBtn}>
            <Glyph name="more" size={26} color="#fff" />
          </Pressable>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fermer" style={styles.headBtn}>
            <Glyph name="close" size={30} color="#fff" weight={2.2} />
          </Pressable>
        </View>

        <View style={[styles.center, { top: `${Math.round((meta.y ?? 0.3) * 100)}%` }]} pointerEvents="none">
          {story.caption ? (
            <View style={[styles.caption, meta.background === false && { backgroundColor: 'transparent' }]}>
              <Text style={[styles.captionText, meta.color ? { color: meta.color } : null]}>{story.caption}</Text>
            </View>
          ) : null}
          {story.location ? (
            <View style={styles.place}>
              <Glyph name="pin" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 16, fontFamily: fonts.medium }}>{story.location}</Text>
            </View>
          ) : null}
        </View>

        <Animated.View pointerEvents="none" style={[styles.bigHeart, { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.15] }) }] }]}>
          <Text style={{ fontSize: 110 }}>❤️</Text>
        </Animated.View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.footerWrap} pointerEvents="box-none">
          {typing && !mine ? (
            <View style={styles.quick}>
              {QUICK.map((e) => (
                <Pressable key={e} onPress={() => void storiesApi.react(story.id, e).then(() => toast(`${e} envoyé`), showError)} accessibilityLabel={`Réagir ${e}`}>
                  <Text style={{ fontSize: 34 }}>{e}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {mine ? (
            <Pressable onPress={() => void storiesApi.viewers(story.id).then(setViewers, showError)} style={styles.viewersBtn} accessibilityRole="button">
              <Glyph name="eye" size={22} color="#fff" />
              <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 16 }}>Spectateurs</Text>
            </Pressable>
          ) : (
            <View style={styles.footer}>
              <Pressable onPress={() => router.push('/lens?for=story')} style={styles.cam} accessibilityRole="button" accessibilityLabel="Répondre avec la caméra">
                <Glyph name="camera" size={26} color="#fff" />
              </Pressable>
              <TextInput
                value={reply}
                onChangeText={setReply}
                onFocus={() => setTyping(true)}
                onBlur={() => !reply && setTyping(false)}
                onSubmitEditing={() => void sendReply(reply)}
                placeholder={`Répondre à ${group.user.displayName.split(' ')[0]}`}
                placeholderTextColor="rgba(255,255,255,0.75)"
                style={styles.replyInput}
                returnKeyType="send"
                accessibilityLabel="Réponse privée"
              />
              {reply.trim() ? (
                <Pressable onPress={() => void sendReply(reply)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Envoyer">
                  <Glyph name="send" size={30} color="#fff" />
                </Pressable>
              ) : (
                <>
                  <Pressable onPress={() => void like()} hitSlop={8} accessibilityRole="button" accessibilityLabel="J’aime">
                    {liked[story.id] ? <Text style={{ fontSize: 28 }}>❤️</Text> : <Glyph name="heart" size={32} color="#fff" />}
                  </Pressable>
                  <Pressable onPress={() => void share()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Partager">
                    <Glyph name="send" size={30} color="#fff" />
                  </Pressable>
                </>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={styles.scrim} onPress={() => setMenu(false)}>
          <View style={styles.sheet}>
            {mine ? (
              <>
                <MenuItem icon="eye" label="Voir les spectateurs" onPress={() => (setMenu(false), void storiesApi.viewers(story.id).then(setViewers, showError))} />
                <MenuItem
                  icon="trash"
                  label="Supprimer cette story"
                  danger
                  onPress={() => {
                    setMenu(false);
                    void confirm('Supprimer cette story ? Elle disparaîtra pour tout le monde.', 'Supprimer').then(async (ok) => {
                      if (!ok) return;
                      await storiesApi.remove(story.id).catch(showError);
                      close();
                    });
                  }}
                />
              </>
            ) : (
              <>
                <MenuItem icon="share" label="Partager" onPress={() => (setMenu(false), void share())} />
                <MenuItem
                  icon="flag"
                  label="Signaler"
                  danger
                  onPress={() => {
                    setMenu(false);
                    void social.report('STORY', story.id).then(() => toast('Merci, la story a été signalée'), showError);
                  }}
                />
              </>
            )}
            <MenuItem icon="close" label="Annuler" onPress={() => setMenu(false)} />
          </View>
        </Pressable>
      </Modal>

      <Modal visible={viewers !== null} transparent animationType="slide" onRequestClose={() => setViewers(null)}>
        <Pressable style={styles.scrim} onPress={() => setViewers(null)}>
          <View style={[styles.sheet, { maxHeight: '70%' }]}>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 18, marginBottom: 8 }}>
              {viewers?.length ?? 0} spectateur{(viewers?.length ?? 0) > 1 ? 's' : ''}
            </Text>
            <ScrollView>
              {viewers?.length === 0 ? <Text style={{ color: '#B5ACC4' }}>Personne n’a encore vu cette story.</Text> : null}
              {viewers?.map((v) => (
                <View key={v.user.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <Face name={v.user.displayName} seed={v.user.id} uri={v.user.avatarUrl} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>{v.user.displayName}</Text>
                    <Text style={{ color: '#B5ACC4', fontSize: 13 }}>{agoLong(v.viewedAt)}</Text>
                  </View>
                  {v.reaction ? <Text style={{ fontSize: 24 }}>{v.reaction}</Text> : null}
                </View>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </Animated.View>
  );
}

function MenuItem({ icon, label, onPress, danger }: { icon: Parameters<typeof Glyph>[0]['name']; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: '#2A2340' }]}>
      <Glyph name={icon} size={22} color={danger ? '#FF5C7A' : '#fff'} />
      <Text style={{ color: danger ? '#FF5C7A' : '#fff', fontSize: 16, fontFamily: fonts.medium }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 180 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 220 },
  bars: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingTop: 8 },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.38)', overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: '#9A5CFF' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingTop: 14 },
  name: { color: '#fff', fontFamily: fonts.semibold, fontSize: 21 },
  ago: { color: 'rgba(255,255,255,0.75)', fontSize: 15 },
  headBtn: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 14 },
  caption: { backgroundColor: 'rgba(40,30,60,0.62)', paddingHorizontal: 22, paddingVertical: 11, borderRadius: 18, maxWidth: '86%' },
  captionText: { color: '#fff', fontSize: 22, fontStyle: 'italic', fontFamily: fonts.medium, textAlign: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(40,30,60,0.62)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18 },
  bigHeart: { position: 'absolute', alignSelf: 'center', top: '38%' },
  footerWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: 18 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingBottom: 8 },
  cam: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(60,45,90,0.6)', alignItems: 'center', justifyContent: 'center' },
  replyInput: {
    flex: 1,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    backgroundColor: 'rgba(30,20,50,0.35)',
    color: '#fff',
    paddingHorizontal: 24,
    fontSize: 18,
    fontFamily: fonts.regular,
    outlineStyle: 'none',
  } as object,
  quick: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 20, paddingBottom: 12 },
  viewersBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', backgroundColor: 'rgba(40,30,60,0.7)', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24, marginBottom: 8 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#171322', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 34, gap: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14 },
});
