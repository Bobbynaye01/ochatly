import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Glyph } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { mediaSrc } from '@/core/config';
import { useMe } from '@/core/me';
import { showError } from '@/core/errors';
import { compact } from '@/core/format';
import { NATIVE_DRIVER } from '@/core/animation';
import { useReducedMotion } from '@/core/motion';
import { confirm, toast } from '@/core/toast';
import { fonts } from '@/core/theme';
import { reelsApi, type Reel } from '@/data/reels';
import { social } from '@/data/social';
import { Face } from '@/features/ochatly/kit';
import { agoLong, duration } from '@/features/ochatly/time';
import { ReelVideo, type ReelVideoHandle } from './ReelVideo';

/** Action verticale à droite (cœur, commentaires, partage, enregistrer). */
function SideAction({ children, label, onPress, accessibilityLabel }: { children: React.ReactNode; label: string; onPress: () => void; accessibilityLabel: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={6} style={styles.side}>
      {children}
      <Text style={styles.sideLabel}>{label}</Text>
    </Pressable>
  );
}

/** Un Reel plein cadre (maquette 06) : vidéo, auteur, légende, son, actions, barre de lecture. */
export const ReelItem = memo(function ReelItem({
  reel,
  height,
  active,
  muted,
  onToggleMute,
  onComments,
  onTag,
  onRemoved,
}: {
  reel: Reel;
  height: number;
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onComments: (r: Reel) => void;
  onTag: (tag: string) => void;
  onRemoved: (id: string) => void;
}) {
  const reduce = useReducedMotion();
  const [r, setR] = useState(reel);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState({ cur: 0, dur: reel.durationSec ?? 0 });
  const [menu, setMenu] = useState(false);
  // Rôle plateforme : un ADMIN peut retirer n'importe quel Reel (le serveur revérifie).
  const admin = useMe()?.role === 'ADMIN';
  const [heart] = useState(() => new Animated.Value(0));
  const video = useRef<ReelVideoHandle>(null);
  const viewed = useRef(false);
  const lastTap = useRef(0);
  const [barW, setBarW] = useState(1);

  const like = async (on: boolean) => {
    if (on && !reduce) {
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, friction: 4, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(heart, { toValue: 0, duration: 250, delay: 300, useNativeDriver: NATIVE_DRIVER }),
      ]).start();
    }
    if (on === r.liked) return;
    setR((x) => ({ ...x, liked: on, likeCount: x.likeCount + (on ? 1 : -1) }));
    try {
      const res = await reelsApi.like(r.id, on);
      setR((x) => ({ ...x, likeCount: res.likeCount }));
    } catch (e) {
      setR((x) => ({ ...x, liked: !on, likeCount: x.likeCount + (on ? -1 : 1) }));
      showError(e);
    }
  };
  const save = async () => {
    const on = !r.saved;
    setR((x) => ({ ...x, saved: on, saveCount: x.saveCount + (on ? 1 : -1) }));
    try {
      await reelsApi.save(r.id, on);
      toast(on ? 'Reel enregistré' : 'Retiré des enregistrements');
    } catch (e) {
      setR((x) => ({ ...x, saved: !on, saveCount: x.saveCount + (on ? -1 : 1) }));
      showError(e);
    }
  };
  const share = async () => {
    const url = Platform.OS === 'web' ? `${window.location.origin}/reel/${r.id}` : `/reel/${r.id}`;
    const nav = globalThis.navigator as Navigator | undefined;
    try {
      if (nav?.share) await nav.share({ title: `Reel de ${r.user.displayName}`, text: r.caption ?? undefined, url });
      else if (nav?.clipboard) {
        await nav.clipboard.writeText(url);
        toast('Lien copié');
      }
      await reelsApi.share(r.id);
      setR((x) => ({ ...x, shareCount: x.shareCount + 1 }));
    } catch {
      // partage annulé
    }
  };
  const follow = async () => {
    try {
      await social.follow(r.user.id, true);
      setR((x) => ({ ...x, following: true }));
      toast(`Tu suis ${r.user.displayName}`);
    } catch (e) {
      showError(e);
    }
  };

  const tap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      void like(true);
    } else {
      lastTap.current = now;
      setTimeout(() => {
        if (lastTap.current === now) setPaused((p) => !p);
      }, 290);
    }
  };

  const progress = time.dur ? Math.min(1, time.cur / time.dur) : 0;
  const caption = r.caption ?? '';

  return (
    <View style={{ height, backgroundColor: '#000', overflow: 'hidden' }}>
      <ReelVideo
        ref={video}
        uri={mediaSrc(r.videoUrl)!}
        active={active}
        paused={paused}
        muted={muted}
        onTime={(cur, dur) => {
          // Les WebM enregistrés dans le navigateur n'ont pas de durée (Infinity) : on garde celle du serveur.
          setTime({ cur, dur: Number.isFinite(dur) && dur > 0 ? dur : (r.durationSec ?? 0) });
          if (!viewed.current && cur > 2) {
            viewed.current = true;
            void reelsApi.view(r.id).catch(() => {});
          }
        }}
      />
      <Pressable style={StyleSheet.absoluteFill} onPress={tap} accessibilityLabel={paused ? 'Reprendre' : 'Pause (toucher deux fois pour aimer)'} />
      <LinearGradient colors={['rgba(8,5,16,0.55)', 'transparent']} style={styles.topShade} pointerEvents="none" />
      <LinearGradient colors={['transparent', 'rgba(8,5,16,0.85)']} style={styles.bottomShade} pointerEvents="none" />
      {paused ? (
        <View style={styles.pausedIcon} pointerEvents="none">
          <Glyph name="play" size={56} color="#ffffffdd" />
        </View>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.bigHeart, { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.2] }) }] }]}>
        <Text style={{ fontSize: 110 }}>💜</Text>
      </Animated.View>

      <View style={styles.rail}>
        <SideAction label={compact(r.likeCount)} onPress={() => void like(!r.liked)} accessibilityLabel={r.liked ? 'Je n’aime plus' : 'J’aime'}>
          {r.liked ? <Text style={{ fontSize: 28, lineHeight: 32 }}>💜</Text> : <Glyph name="heart" size={30} color="#fff" weight={2} />}
        </SideAction>
        <SideAction label={compact(r.commentCount)} onPress={() => onComments(r)} accessibilityLabel="Commentaires">
          <Glyph name="comment" size={30} color="#fff" weight={2} />
        </SideAction>
        <SideAction label={r.shareCount ? compact(r.shareCount) : ''} onPress={() => void share()} accessibilityLabel="Partager">
          <Glyph name="share" size={28} color="#fff" weight={2} />
        </SideAction>
        <SideAction label={r.saveCount ? compact(r.saveCount) : ''} onPress={() => void save()} accessibilityLabel={r.saved ? 'Retirer des enregistrements' : 'Enregistrer'}>
          <Glyph name="bookmark" size={28} color={r.saved ? '#AD75FF' : '#fff'} weight={2} />
        </SideAction>
        <Pressable onPress={() => setMenu((m) => !m)} accessibilityRole="button" accessibilityLabel="Plus d’options" hitSlop={10} style={{ paddingVertical: 4 }}>
          <Glyph name="more" size={24} color="#fff" />
        </Pressable>
        {menu ? (
          <View style={styles.menu}>
            {r.allowRemix ? (
              <MenuItem
                label="Remixer / Duo"
                onPress={() => {
                  setMenu(false);
                  router.push(`/lens?for=reel&remix=${r.id}`);
                }}
              />
            ) : null}
            <MenuItem label={muted ? 'Activer le son' : 'Couper le son'} onPress={() => (setMenu(false), onToggleMute())} />
            {r.mine ? (
              <MenuItem
                label="Supprimer"
                danger
                onPress={() => {
                  setMenu(false);
                  void confirm('Supprimer ce Reel ?', 'Supprimer').then(async (ok) => {
                    if (ok) await reelsApi.remove(r.id).then(() => onRemoved(r.id), showError);
                  });
                }}
              />
            ) : (
              <MenuItem
                label="Signaler"
                danger
                onPress={() => {
                  setMenu(false);
                  void social.report('REEL', r.id).then(() => toast('Merci, le Reel a été signalé'), showError);
                }}
              />
            )}
            {admin && !r.mine ? (
              <MenuItem
                label="Supprimer (modération)"
                danger
                onPress={() => {
                  setMenu(false);
                  void confirm(`Supprimer définitivement le Reel de ${r.user.displayName} ?`, 'Supprimer').then(async (ok) => {
                    if (ok) await reelsApi.remove(r.id).then(() => (onRemoved(r.id), toast('Reel supprimé')), showError);
                  });
                }}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.info} pointerEvents="box-none">
        <View style={styles.authorRow}>
          <Pressable
            onPress={() => router.push({ pathname: '/u/[id]', params: { id: r.user.id } })}
            style={styles.authorPress}
            accessibilityRole="button"
            accessibilityLabel={`Profil de ${r.user.displayName}`}>
            <Face name={r.user.displayName} seed={r.user.id} uri={r.user.avatarUrl} size={36} />
            <Text style={styles.author} numberOfLines={1}>
              {r.user.displayName}
            </Text>
          </Pressable>
          {!r.following && !r.mine ? (
            <Pressable onPress={() => void follow()} accessibilityRole="button" accessibilityLabel={`Suivre ${r.user.displayName}`} style={styles.followBtn}>
              <Text style={styles.followTxt}>Suivre</Text>
            </Pressable>
          ) : (
            <Text style={styles.ago}>{agoLong(r.createdAt)}</Text>
          )}
        </View>
        {r.remixOf ? <Text style={styles.remix}>Remix de {r.remixOf.author}</Text> : null}
        {caption ? (
          <Text style={styles.caption} numberOfLines={3}>
            {caption.split(/(#[\p{L}\p{N}_]{2,40})/u).map((part, i) =>
              part.startsWith('#') ? (
                <Text key={i} style={[styles.caption, { fontFamily: fonts.bold }]} onPress={() => onTag(part.slice(1).toLowerCase())}>
                  {part}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
        ) : null}
        <Pressable onPress={() => onTag(r.soundName)} style={styles.sound} accessibilityRole="button" accessibilityLabel={`Son : ${r.soundName}`}>
          <Glyph name="music" size={14} color="#fff" />
          <Text numberOfLines={1} style={{ color: '#fff', fontSize: 13, flexShrink: 1 }}>
            {r.soundName}
          </Text>
        </Pressable>
        <View style={styles.player}>
          <Pressable onPress={() => setPaused((p) => !p)} accessibilityRole="button" accessibilityLabel={paused ? 'Lecture' : 'Pause'} hitSlop={8}>
            <Glyph name={paused ? 'play' : 'pause'} size={20} color="#fff" />
          </Pressable>
          <Pressable
            style={styles.track}
            onLayout={(e) => setBarW(e.nativeEvent.layout.width || 1)}
            onPress={(e) => time.dur && video.current?.seek((e.nativeEvent.locationX / barW) * time.dur)}
            accessibilityRole="adjustable"
            accessibilityLabel="Position de lecture">
            <View style={styles.trackBg} />
            <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
            <View style={[styles.knob, { left: `${progress * 100}%` }]} />
          </Pressable>
          <Text style={styles.time}>
            {duration(time.cur)} / {duration(time.dur)}
          </Text>
          <Pressable onPress={() => video.current?.fullscreen()} accessibilityRole="button" accessibilityLabel="Plein écran" hitSlop={8}>
            <Glyph name="expand" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function MenuItem({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ paddingHorizontal: 16, paddingVertical: 11 }, pressed && { backgroundColor: '#2A2340' }]}>
      <Text style={{ color: danger ? '#FF5C7A' : '#fff', fontFamily: fonts.medium }}>{label}</Text>
    </Pressable>
  );
}

const shadow = Platform.select({ web: { textShadow: '0 1px 6px rgba(0,0,0,.55)' } as object, default: { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 6 } });

const styles = StyleSheet.create({
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 140 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 260 },
  pausedIcon: { position: 'absolute', alignSelf: 'center', top: '44%', width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  bigHeart: { position: 'absolute', alignSelf: 'center', top: '36%' },
  // Rail compact, posé juste au-dessus de la barre de lecture : il ne touche jamais l'en-tête.
  // zIndex : le menu « ⋯ » doit passer au-dessus de la légende (rendue après).
  rail: { position: 'absolute', right: 8, bottom: 64, alignItems: 'center', gap: 14, zIndex: 3 },
  side: { alignItems: 'center', gap: 2, minWidth: 48 },
  sideLabel: { color: '#fff', fontSize: 12, fontFamily: fonts.semibold, minHeight: 15, ...shadow },
  menu: { position: 'absolute', right: 52, bottom: 0, backgroundColor: '#171322', borderRadius: 14, borderWidth: 1, borderColor: '#2E2742', overflow: 'hidden', minWidth: 180 },
  info: { position: 'absolute', left: 14, right: 14, bottom: 12, gap: 8 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 64 },
  authorPress: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  author: { color: '#fff', fontFamily: fonts.bold, fontSize: 15, flexShrink: 1, ...shadow },
  followBtn: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  followTxt: { color: '#fff', fontSize: 13, fontFamily: fonts.semibold },
  ago: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  remix: { color: '#AD75FF', fontSize: 13, fontFamily: fonts.semibold },
  caption: { color: '#fff', fontSize: 14, lineHeight: 19, marginRight: 64, ...shadow },
  sound: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '62%', backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  track: { flex: 1, height: 20, justifyContent: 'center' },
  trackBg: { height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  trackFill: { position: 'absolute', left: 0, height: 3, borderRadius: 2, backgroundColor: '#8545EF' },
  knob: { position: 'absolute', width: 12, height: 12, borderRadius: 6, marginLeft: -6, backgroundColor: '#fff' },
  time: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontVariant: ['tabular-nums'] },
});
