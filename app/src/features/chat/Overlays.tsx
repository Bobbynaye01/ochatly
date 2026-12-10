import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { ChatPreview, Message } from '@/data/models';

export const REACTIONS = ['❤️', '😂', '😮', '😢', '🙏', '👍'];

/** Appui long : barre de réactions + actions (répondre, transférer, supprimer). */
export function MessageMenu({
  message,
  mine,
  onClose,
  onReact,
  onReply,
  onForward,
  onDelete,
}: {
  message: Message | null;
  mine: boolean;
  onClose: () => void;
  onReact: (emoji: string | null) => void;
  onReply: () => void;
  onForward: () => void;
  onDelete: () => void;
}) {
  const c = useTheme();
  if (!message) return null;
  const myReaction = message.reactions.find((r) => r.mine)?.emoji ?? null;
  const sent = message.status !== 'pending' && message.status !== 'failed';
  const actions: { icon: IconName; label: string; onPress: () => void; danger?: boolean; show: boolean }[] = [
    { icon: 'arrow-undo-outline', label: t('reply'), onPress: onReply, show: sent },
    { icon: 'arrow-redo-outline', label: t('forward'), onPress: onForward, show: sent },
    { icon: 'trash-outline', label: t('deleteMessage'), onPress: onDelete, danger: true, show: mine },
  ];
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('close')}>
        <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0D0A17B3' }]} />
      </Pressable>
      <View style={styles.menuWrap} pointerEvents="box-none">
        {sent ? (
          <View style={[styles.reactBar, { backgroundColor: c.bar, borderColor: c.border }]}>
            {REACTIONS.map((e) => {
              const active = myReaction === e;
              return (
                <Pressable
                  key={e}
                  onPress={() => onReact(active ? null : e)}
                  accessibilityRole="button"
                  aria-checked={active}
                  style={[styles.reaction, active && { backgroundColor: `${c.primary}40` }]}>
                  <Text style={{ fontSize: 26, lineHeight: 32 }}>{e}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View style={[styles.preview, { backgroundColor: mine ? c.primary : c.surface }]}>
          <Text numberOfLines={4} style={{ color: mine ? '#fff' : c.text, fontSize: 16, lineHeight: 22 }}>
            {message.body ?? (message.kind === 'photo' ? t('photo') : t('voiceMessage'))}
          </Text>
        </View>
        <View style={[styles.actions, { backgroundColor: c.bar, borderColor: c.border }]}>
          {actions
            .filter((a) => a.show)
            .map((a, i) => (
              <Pressable
                key={a.label}
                onPress={a.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.action,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
                  pressed && { backgroundColor: c.surface },
                ]}>
                <Text variant="bodyStrong" style={{ color: a.danger ? c.alert : c.text }}>
                  {a.label}
                </Text>
                <Icon name={a.icon} size={20} color={a.danger ? c.alert : c.textSecondary} />
              </Pressable>
            ))}
        </View>
      </View>
    </Modal>
  );
}

/** Choix des discussions où transférer un message. */
export function ForwardSheet({
  visible,
  excludeId,
  onClose,
  onForward,
}: {
  visible: boolean;
  excludeId: string;
  onClose: () => void;
  onForward: (ids: string[]) => void;
}) {
  const c = useTheme();
  const [list, setList] = useState<ChatPreview[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    repos.chats.conversations().then((l) => alive && setList(l.filter((x) => x.id !== excludeId)), () => {});
    return () => {
      alive = false;
    };
  }, [visible, excludeId]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={styles.sheetHeader}>
          <Text variant="heading">{t('forwardTo')}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Icon name="close" size={26} color={c.text} />
          </Pressable>
        </View>
        <FlatList
          data={list}
          keyExtractor={(x) => x.id}
          renderItem={({ item }) => {
            const on = picked.includes(item.id);
            return (
              <Pressable
                onPress={() => setPicked((p) => (on ? p.filter((x) => x !== item.id) : [...p, item.id]))}
                accessibilityRole="checkbox"
                aria-checked={on}
                style={styles.pickRow}>
                <Avatar name={item.title} seed={item.id} size={44} shape={item.type === 'DIRECT' ? 'round' : 'square'} />
                <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                  {item.title}
                </Text>
                <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? c.primary : c.textMuted} />
              </Pressable>
            );
          }}
        />
        <View style={{ padding: 16 }}>
          <Button
            title={`${t('send')}${picked.length ? ` (${picked.length})` : ''}`}
            icon="arrow-redo-outline"
            disabled={picked.length === 0}
            onPress={() => {
              onForward(picked);
              setPicked([]);
            }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

/** Photo en plein écran. */
export function PhotoViewer({ message, onClose }: { message: Message | null; onClose: () => void }) {
  if (!message?.photo) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        <Pressable onPress={onClose} style={styles.viewerClose} accessibilityRole="button" accessibilityLabel={t('close')}>
          <Icon name="close" size={28} color="#fff" />
        </Pressable>
        <Image
          source={{ uri: message.photo.uri }}
          placeholder={message.photo.blurhash ? { blurhash: message.photo.blurhash } : undefined}
          contentFit="contain"
          style={{ flex: 1 }}
        />
        {message.body ? (
          <Text style={{ color: '#fff', textAlign: 'center', padding: 16, fontFamily: fonts.medium }}>{message.body}</Text>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menuWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 12 },
  reactBar: { flexDirection: 'row', alignSelf: 'center', borderRadius: radius.pill, borderWidth: 1, padding: 6, gap: 2 },
  reaction: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  preview: { borderRadius: 20, padding: 14, alignSelf: 'stretch' },
  actions: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 52 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, minHeight: 64 },
  viewerClose: { position: 'absolute', top: 50, end: 20, zIndex: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
