import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { NATIVE_DRIVER } from '@/core/animation';
import { Glyph } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { useReducedMotion } from '@/core/motion';
import { useAutoLoadMedia } from '@/core/settings';
import { fonts, useTheme } from '@/core/theme';
import type { Message } from '@/data/models';
import { Face } from '@/features/ochatly/kit';
import { clock } from '@/features/ochatly/time';
import { VideoPlayer } from '@/features/social/VideoPlayer';
import { VoicePlayer } from './VoicePlayer';

/** Texte avec les mentions « @nom » mises en avant. */
function BodyText({ body, color, mention }: { body: string; color: string; mention: string }) {
  const parts = body.split(/(@[A-Za-z0-9._-]+)/g);
  return (
    <Text style={[styles.body, { color }]}>
      {parts.map((p, i) =>
        p.startsWith('@') && p.length > 1 ? (
          <Text key={i} style={[styles.body, { color: mention, fontFamily: fonts.semibold }]}>
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

function Ticks({ status }: { status: Message['status'] }) {
  if (status === 'failed') return <Text style={{ color: '#FFD1DA', fontSize: 12 }}>!</Text>;
  if (status === 'pending') return <Glyph name="timer" size={14} color="#FFFFFFB0" weight={2} />;
  const label = status === 'read' ? 'Lu' : status === 'delivered' ? 'Reçu' : 'Envoyé';
  return (
    <View accessibilityLabel={label}>
      <Glyph name={status === 'sent' ? 'check' : 'checks'} size={15} color={status === 'read' ? '#FFFFFF' : '#FFFFFFA6'} weight={2} />
    </View>
  );
}

/** Photo : coins arrondis, badge HD, bouton plein écran, heure posée sur l'image. */
function Photo({ m, onOpen, onLongPress }: { m: Message; onOpen: () => void; onLongPress: () => void }) {
  const c = useTheme();
  const auto = useAutoLoadMedia();
  const [requested, setRequested] = useState(false);
  const photo = m.photo!;
  const local = !/^https?:/.test(photo.uri);
  const show = auto || requested || local;
  const w = 236;
  const h = Math.max(140, Math.min(320, (w * photo.height) / photo.width));
  const hd = Math.max(photo.width, photo.height) >= 1080;
  return (
    <Pressable onPress={show ? onOpen : () => setRequested(true)} onLongPress={onLongPress} accessibilityRole="imagebutton" accessibilityLabel={m.body ?? 'Photo'}>
      <Image
        source={show ? { uri: photo.uri } : null}
        cachePolicy="memory-disk"
        transition={200}
        contentFit="cover"
        style={{ width: w, height: h, borderRadius: 20, backgroundColor: c.bg2 }}
      />
      {hd ? (
        <View style={[styles.pill, { left: 10, top: 10 }]}>
          <Text style={styles.pillText}>HD</Text>
        </View>
      ) : null}
      <View style={[styles.roundOnMedia, { right: 10, top: 10 }]}>
        <Glyph name="expand" size={18} color="#fff" weight={2} />
      </View>
      {!show ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={[styles.pill, { position: 'relative', flexDirection: 'row', gap: 6, paddingVertical: 8 }]}>
            <Glyph name="download" size={16} color="#fff" />
            <Text style={styles.pillText}>Toucher pour charger</Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Une bulle de la conversation (maquette 02) : les miennes à droite en violet,
 * celles des autres à gauche en surface sombre avec la photo de l'expéditeur.
 * Apparition douce à l'arrivée ; heure, coches, réactions, citations, éphémère.
 */
export const MessageBubble = memo(function MessageBubble({
  m,
  mine,
  showName,
  showAvatar,
  avatar,
  seen,
  onLongPress,
  onRetry,
  onOpenPhoto,
  onPressReply,
  onToggleReaction,
}: {
  m: Message;
  mine: boolean;
  showName: boolean;
  showAvatar?: boolean;
  avatar?: { name: string; seed: string; uri?: string | null } | null;
  /** Dernier de mes messages, lu par l'autre : « Vu ». */
  seen?: boolean;
  onLongPress: (m: Message) => void;
  onRetry: (m: Message) => void;
  onOpenPhoto: (m: Message) => void;
  onPressReply: (id: string) => void;
  onToggleReaction?: (m: Message, emoji: string) => void;
}) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const [enter] = useState(() => new Animated.Value(m.status === 'pending' && !reduce ? 0 : 1));
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 140, useNativeDriver: NATIVE_DRIVER }).start();
  }, [enter]);

  const fg = mine ? '#FFFFFF' : c.text;
  const muted = mine ? '#FFFFFFB8' : c.textSecondary;
  const deleted = !!m.deletedAt;
  const expired = !!m.expired;
  const gone = deleted || expired;
  const failed = m.status === 'failed';
  const mediaOnly = (m.kind === 'photo' || m.kind === 'video') && !m.body && !m.replyTo && !gone;
  const voice = m.kind === 'voice' && m.voice && !gone;

  const meta = (
    <View style={[styles.meta, mediaOnly && styles.metaOnMedia]}>
      {m.expiresAt && !gone ? <Glyph name="hourglass" size={12} color={mediaOnly ? '#fff' : muted} weight={2} /> : null}
      <Text style={[styles.time, { color: mediaOnly ? '#fff' : muted }]}>{failed ? 'Échec · toucher pour renvoyer' : clock(m.createdAt)}</Text>
      {mine && !failed ? <Ticks status={m.status} /> : null}
    </View>
  );

  const content = (
    <>
      {showName && !mine ? <Text style={{ color: c.primaryLight, fontFamily: fonts.semibold, fontSize: 13 }}>{m.senderName}</Text> : null}
      {m.replyTo && !gone ? (
        <Pressable onPress={() => onPressReply(m.replyTo!.id)} style={[styles.quote, { backgroundColor: mine ? '#FFFFFF24' : c.bg2, borderLeftColor: mine ? '#fff' : c.primaryLight }]}>
          <Text style={{ color: mine ? '#fff' : c.primaryLight, fontFamily: fonts.semibold, fontSize: 13 }}>{m.replyTo.senderName}</Text>
          <Text numberOfLines={1} style={{ color: muted, fontSize: 14 }}>
            {m.replyTo.preview || 'Message'}
          </Text>
        </Pressable>
      ) : null}
      {gone ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Glyph name={expired ? 'hourglass' : 'trash'} size={15} color={muted} />
          <Text style={[styles.body, { color: muted, fontStyle: 'italic' }]}>{expired ? 'Message éphémère expiré' : 'Message supprimé'}</Text>
        </View>
      ) : m.kind === 'photo' && m.photo ? (
        <Photo m={m} onOpen={() => onOpenPhoto(m)} onLongPress={() => onLongPress(m)} />
      ) : m.kind === 'video' && m.video ? (
        <View style={{ width: 236, borderRadius: 20, overflow: 'hidden' }}>
          <VideoPlayer uri={m.video.uri} height={Math.min(320, (236 * m.video.height) / m.video.width)} />
        </View>
      ) : voice ? (
        <VoicePlayer voice={m.voice!} fg={fg} muted={muted} accent={mine ? '#fff' : c.primaryLight} mine={mine} />
      ) : null}
      {m.body && !gone ? (
        <View style={styles.textRow}>
          <BodyText body={m.body} color={fg} mention={mine ? '#fff' : c.primaryLight} />
          {meta}
        </View>
      ) : (
        meta
      )}
    </>
  );

  const radius = { borderRadius: 24, ...(mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }) };
  return (
    <Animated.View
      style={[
        styles.wrap,
        { justifyContent: mine ? 'flex-end' : 'flex-start' },
        { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
      ]}>
      {!mine ? (
        <View style={styles.avatarCol}>{showAvatar && avatar ? <Face name={avatar.name} seed={avatar.seed} uri={avatar.uri} size={28} /> : null}</View>
      ) : null}
      <View style={{ maxWidth: '78%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
        <Pressable
          onLongPress={() => !gone && onLongPress(m)}
          onPress={failed ? () => onRetry(m) : undefined}
          delayLongPress={260}
          accessibilityHint="Appui long : réagir, répondre, supprimer"
          style={failed ? { opacity: 0.7 } : undefined}>
          {mine && !mediaOnly ? (
            <LinearGradient colors={['#9152F5', '#7C3DEB']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, radius, voice && styles.voiceBubble]}>
              {content}
            </LinearGradient>
          ) : (
            <View style={[styles.bubble, radius, { backgroundColor: mediaOnly ? 'transparent' : c.surface }, mediaOnly && { padding: 0 }, voice && styles.voiceBubble]}>{content}</View>
          )}
        </Pressable>
        {m.reactions.length > 0 && !gone ? (
          <View style={[styles.reactions, { backgroundColor: c.bg2, borderColor: c.border }]}>
            {m.reactions.map((r) => (
              <Pressable key={r.emoji} onPress={() => onToggleReaction?.(m, r.emoji)} accessibilityRole="button" accessibilityLabel={`${r.emoji} ${r.count}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Text style={{ fontSize: 15, lineHeight: 19 }}>{r.emoji}</Text>
                {r.count > 1 ? <Text style={{ fontSize: 12, color: r.mine ? c.primaryLight : c.textSecondary }}>{r.count}</Text> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
        {seen ? <Text style={[styles.seen, { color: c.textSecondary }]}>Vu</Text> : null}
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, marginVertical: 3, gap: 8 },
  avatarCol: { width: 28 },
  bubble: { paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  voiceBubble: { paddingVertical: 12, paddingLeft: 12, paddingRight: 16 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  textRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto', paddingBottom: 1 },
  metaOnMedia: { position: 'absolute', right: 12, bottom: 10, backgroundColor: '#0D0A1780', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  time: { fontFamily: fonts.regular, fontSize: 11 },
  quote: { borderLeftWidth: 3, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, gap: 1 },
  pill: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D0A17A6', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { color: '#fff', fontFamily: fonts.semibold, fontSize: 13 },
  roundOnMedia: { position: 'absolute', width: 38, height: 38, borderRadius: 19, backgroundColor: '#0D0A1799', alignItems: 'center', justifyContent: 'center' },
  reactions: { flexDirection: 'row', gap: 8, marginTop: -8, marginHorizontal: 10, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  seen: { fontFamily: fonts.regular, fontSize: 13, marginTop: 6, marginRight: 4 },
});
