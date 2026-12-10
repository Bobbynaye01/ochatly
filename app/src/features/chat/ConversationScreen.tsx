import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Face, FlameCount, RoundButton } from '@/features/ochatly/kit';
import { dayLabel } from '@/features/ochatly/time';
import { FlameCelebration } from '@/core/components/FlameCelebration';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { t, useLang } from '@/core/i18n';
import { fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Message } from '@/data/models';
import { Composer } from './Composer';
import { MessageBubble } from './MessageBubble';
import { ForwardSheet, MessageMenu, PhotoViewer } from './Overlays';
import { TypingBubble } from './TypingBubble';
import { useConversation } from './useConversation';

type Row = { type: 'message'; m: Message; showName: boolean; showAvatar: boolean; seen: boolean } | { type: 'day'; key: string; label: string };


export function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  useLang();
  const conv = useConversation(id);
  const list = useRef<ComponentRef<typeof FlatList<Row>>>(null);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<Message | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Liste inversée (le plus récent en bas) avec séparateurs de jour.
  const rows = useMemo(() => {
    const out: Row[] = [];
    let prevDay = '';
    let prevSender = '';
    for (const m of conv.messages) {
      const day = new Date(m.createdAt).toDateString();
      if (day !== prevDay) {
        out.push({ type: 'day', key: `day-${day}`, label: dayLabel(m.createdAt) });
        prevDay = day;
        prevSender = '';
      }
      out.push({ type: 'message', m, showName: conv.info?.type !== 'DIRECT' && m.senderId !== prevSender, showAvatar: true, seen: false });
      prevSender = m.senderId;
    }
    // Photo de l'expéditeur seulement sous le dernier message d'une suite ; « Vu » sous mon dernier message lu.
    for (let i = 0; i < out.length; i++) {
      const r = out[i];
      if (r.type !== 'message') continue;
      const next = out[i + 1];
      r.showAvatar = !(next && next.type === 'message' && next.m.senderId === r.m.senderId);
    }
    const lastMine = [...out].reverse().find((r) => r.type === 'message' && r.m.senderId === conv.me.id);
    if (lastMine && lastMine.type === 'message' && lastMine.m.status === 'read' && conv.info?.type === 'DIRECT') lastMine.seen = true;
    return out.reverse();
  }, [conv.messages, conv.info?.type, conv.me.id]);
  const [callNote, setCallNote] = useState(false);

  const info = conv.info;

  const scrollTo = (messageId: string) => {
    const index = rows.findIndex((r) => r.type === 'message' && r.m.id === messageId);
    if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
  };

  const forward = async (ids: string[]) => {
    const m = forwarding;
    setForwarding(null);
    if (!m) return;
    let failure: unknown = null;
    const results = await Promise.all(
      ids.map((to) =>
        repos.chats
          .send(to, {
            // Identifiant court et unique : le serveur accepte 8 à 64 caractères.
            clientId: randomUUID(),
            kind: m.kind,
            body: m.body ?? undefined,
            photo: m.photo ?? undefined,
            voice: m.voice ?? undefined,
            forwardedFromId: m.id,
          })
          .then(
            () => true,
            (e: unknown) => {
              failure = e;
              return false;
            },
          ),
      ),
    );
    const sent = results.filter(Boolean).length;
    if (sent > 0) setToast(t('forwardedTo', { n: sent }));
    if (failure) showError(failure);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.divider }]}>
        <RoundButton icon="back" label="Retour" size={38} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Pressable
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}
          accessibilityRole="button"
          accessibilityLabel={info?.type === 'DIRECT' ? `Profil de ${info?.title ?? ''}` : 'Infos du groupe'}
          onPress={() => {
            if (info?.type === 'DIRECT' && info.peerId) router.push({ pathname: '/u/[id]', params: { id: info.peerId } });
            else if (info?.type === 'GROUP') router.push({ pathname: '/group/[id]', params: { id } });
            else if (info?.communityId) router.push({ pathname: '/community/[id]', params: { id: info.communityId } });
          }}>
          {info ? (
            info.type === 'DIRECT' ? (
              <Face name={info.title} seed={info.peerId ?? id} uri={info.avatarUrl} size={40} />
            ) : (
              <View style={styles.groupFace}>
                <Glyph name="clubs" size={20} color="#fff" />
              </View>
            )
          ) : null}
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 }}>
              {info?.title ?? ''}
            </Text>
            {conv.typing.length ? (
              <Text style={{ color: c.primary, fontSize: 12 }}>{info?.type === 'DIRECT' ? 'écrit…' : `${conv.typing[0]} écrit…`}</Text>
            ) : info?.flame ? (
              <FlameCount days={info.flame.days} atRisk={info.flame.atRisk} size={14} />
            ) : info && info.type !== 'DIRECT' ? (
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>{info.memberCount.toLocaleString('fr-FR')} membres</Text>
            ) : info?.username ? (
              <Text style={{ color: c.textSecondary, fontSize: 12 }}>@{info.username}</Text>
            ) : null}
          </View>
        </Pressable>
        <RoundButton icon="phone" label="Appel audio" size={38} onPress={() => setCallNote(true)} />
        <RoundButton icon="video" label="Appel vidéo" size={38} onPress={() => setCallNote(true)} />
      </View>
      {callNote ? (
        <Pressable onPress={() => setCallNote(false)} accessibilityLiveRegion="polite" style={[styles.callNote, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Glyph name="phone" size={18} color={c.primaryLight} />
          <Text style={{ flex: 1, color: c.textSecondary, fontSize: 14 }}>
            Les appels audio et vidéo arrivent avec le serveur temps réel : ils ne sont pas encore disponibles dans cette version.
          </Text>
          <Glyph name="close" size={16} color={c.textMuted} />
        </Pressable>
      ) : null}

      {info?.pinned ? (
        <Pressable
          onPress={() => info.communityId && router.push({ pathname: '/community/[id]', params: { id: info.communityId } })}
          accessibilityRole="button"
          style={[styles.pinned, { backgroundColor: c.surface, borderBottomColor: c.divider }]}>
          <Icon name="pin" size={16} color={c.flame} />
          <View style={{ flex: 1 }}>
            <Text variant="tiny" style={{ color: c.flame, fontFamily: fonts.bold }}>
              {t('pinnedBy', { name: info.pinned.senderName })}
            </Text>
            <Text variant="small" numberOfLines={2}>
              {info.pinned.body}
            </Text>
          </View>
          <Icon name="chevron-forward" size={16} color={c.textMuted} />
        </Pressable>
      ) : null}
      {!conv.online ? (
        <View style={[styles.banner, { backgroundColor: `${c.alert}22` }]} accessibilityLiveRegion="polite">
          <Icon name="cloud-offline-outline" size={16} color={c.alert} />
          <Text variant="small" style={{ color: c.alert, flex: 1 }}>
            {t('offlineBanner')}
          </Text>
        </View>
      ) : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {conv.status === 'loading' ? (
          <StateView state="loading" />
        ) : conv.status === 'error' ? (
          <StateView state="error" error={conv.error} onRetry={conv.reload} />
        ) : rows.length === 0 ? (
          <StateView state="empty" title={t('emptyConversation')} body={t('emptyConversationBody')} />
        ) : (
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(r) => (r.type === 'day' ? r.key : r.m.clientId)}
            contentContainerStyle={{ paddingVertical: 12 }}
            onEndReached={() => void conv.loadOlder()}
            onEndReachedThreshold={0.4}
            onScrollToIndexFailed={() => {}}
            ListHeaderComponent={conv.typing.length ? <TypingBubble name={info?.type === 'DIRECT' ? undefined : conv.typing[0]} /> : undefined}
            renderItem={({ item }) =>
              item.type === 'day' ? (
                <View style={styles.day}>
                  <View style={[styles.dayPill, { backgroundColor: c.surface }]}>
                    <Text style={{ color: c.textSecondary, fontSize: 15, fontFamily: fonts.medium }}>{item.label}</Text>
                  </View>
                </View>
              ) : (
                <MessageBubble
                  m={item.m}
                  mine={item.m.senderId === conv.me.id || item.m.senderId === 'u-me'}
                  showName={item.showName}
                  showAvatar={item.showAvatar}
                  seen={item.seen}
                  avatar={
                    info?.type === 'DIRECT'
                      ? { name: info.title, seed: info.peerId ?? id, uri: info.avatarUrl }
                      : { name: item.m.senderName, seed: item.m.senderId }
                  }
                  onToggleReaction={(m, e) => void conv.react(m, m.reactions.find((r) => r.emoji === e)?.mine ? null : e)}
                  onLongPress={setMenuFor}
                  onRetry={conv.retry}
                  onOpenPhoto={setPhoto}
                  onPressReply={scrollTo}
                />
              )
            }
          />
        )}
        {info?.canPost !== false ? (
          <Composer
            conversationId={id}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onSend={(d) => (conv.send(d, replyTo), setReplyTo(null))}
          />
        ) : (
          <View style={[styles.readonly, { backgroundColor: c.surface, borderTopColor: c.divider }]}>
            <Icon name="megaphone-outline" size={18} color={c.textMuted} />
            <Text variant="small" tone="muted" style={{ flex: 1 }}>
              {t('announcementsOnly')}
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>

      {toast ? (
        <View style={[styles.toast, { backgroundColor: c.bar, borderColor: c.border }]} accessibilityLiveRegion="polite">
          <Icon name="checkmark-circle" size={18} color={c.online} />
          <Text variant="small">{toast}</Text>
        </View>
      ) : null}

      <MessageMenu
        message={menuFor}
        mine={!!menuFor && (menuFor.senderId === conv.me.id || menuFor.senderId === 'u-me')}
        onClose={() => setMenuFor(null)}
        onReact={(e) => {
          if (menuFor) void conv.react(menuFor, e);
          setMenuFor(null);
        }}
        onReply={() => {
          setReplyTo(menuFor);
          setMenuFor(null);
        }}
        onForward={() => {
          setForwarding(menuFor);
          setMenuFor(null);
        }}
        onDelete={() => {
          const m = menuFor;
          setMenuFor(null);
          if (m) void conv.remove(m).catch(showError);
        }}
      />
      <ForwardSheet visible={!!forwarding} excludeId={id} onClose={() => setForwarding(null)} onForward={(ids) => void forward(ids)} />
      <PhotoViewer message={photo} onClose={() => setPhoto(null)} />
      <FlameCelebration days={conv.milestone} name={info?.title.split(' ')[0] ?? ''} onClose={conv.dismissMilestone} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  groupFace: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#7A38E8', alignItems: 'center', justifyContent: 'center' },
  callNote: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 12, padding: 12, borderRadius: 16, borderWidth: 1 },
  pinned: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  readonly: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  day: { alignItems: 'center', marginVertical: 14 },
  dayPill: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    top: 110,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
});
