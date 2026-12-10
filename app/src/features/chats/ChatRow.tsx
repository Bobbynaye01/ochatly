import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Avatar } from '@/core/components/Avatar';
import { FlameBadge } from '@/core/components/FlameBadge';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import type { ChatPreview } from '@/data/models';
import { NATIVE_DRIVER } from '@/core/animation';

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return t('yesterday');
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** « écrit » + trois points qui sautillent, en vert. */
function TypingDots() {
  const c = useTheme();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1200, useNativeDriver: NATIVE_DRIVER }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Text variant="small" tone="online" style={{ fontFamily: fonts.semibold }}>
        {t('typing')}
      </Text>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 4,
            height: 4,
            borderRadius: 2,
            backgroundColor: c.online,
            transform: [{ translateY: v.interpolate({ inputRange: [i, i + 0.5, i + 1, 3.01], outputRange: [0, -3, 0, 0], extrapolate: 'clamp' }) }],
          }}
        />
      ))}
    </View>
  );
}

function Preview({ chat }: { chat: ChatPreview }) {
  const c = useTheme();
  const m = chat.lastMessage;
  if (chat.typing) return <TypingDots />;
  if (!m) return null;
  const unread = chat.unread > 0 && !chat.muted;
  const tone = unread ? 'default' : 'muted';
  const prefix = m.mine ? '' : m.senderName && chat.type !== 'DIRECT' ? `${m.senderName} : ` : '';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
      {m.mine ? (
        <Icon
          name={m.status === 'sent' ? 'checkmark' : 'checkmark-done'}
          size={16}
          color={m.status === 'read' ? c.primary : c.textMuted}
        />
      ) : null}
      {m.kind === 'voice' ? <Icon name="mic-outline" size={15} color={unread ? c.text : c.textMuted} /> : null}
      {m.kind === 'photo' ? <Icon name="image-outline" size={15} color={unread ? c.text : c.textMuted} /> : null}
      <Text variant="small" tone={tone} numberOfLines={1} style={{ flexShrink: 1, fontSize: 14 }}>
        {prefix}
        {m.kind === 'voice'
          ? `${t('voiceMessage')}${m.durationSec ? ` · 0:${String(m.durationSec).padStart(2, '0')}` : ''}`
          : m.kind === 'photo'
            ? t('photo')
            : m.text}
      </Text>
    </View>
  );
}

export function ChatRow({ chat, onPress }: { chat: ChatPreview; onPress?: () => void }) {
  const c = useTheme();
  const isPerson = chat.type === 'DIRECT';
  const unread = chat.unread > 0;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surface }]}>
      <Avatar name={chat.title} seed={chat.id} size={54} shape={isPerson ? 'round' : 'square'} online={isPerson && chat.online} />
      <View style={styles.middle}>
        <View style={styles.line}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {chat.title}
          </Text>
          {chat.flame ? <FlameBadge days={chat.flame.days} atRisk={chat.flame.atRisk} /> : null}
          {!isPerson ? (
            <View style={[styles.tag, { backgroundColor: c.bar, borderColor: c.border }]}>
              <Text variant="tiny" tone="secondary" style={{ fontSize: 11 }}>
                {chat.type === 'GROUP' ? t('group') : t('community')}
              </Text>
            </View>
          ) : null}
          {chat.muted ? <Icon name="notifications-off-outline" size={14} color={c.textMuted} /> : null}
        </View>
        <Preview chat={chat} />
      </View>
      <View style={styles.right}>
        <Text variant="tiny" style={{ color: unread && !chat.muted ? c.primary : c.textMuted }}>
          {formatTime(chat.updatedAt)}
        </Text>
        {unread ? (
          <View style={[styles.badge, { backgroundColor: chat.muted ? c.border : c.primary }]}>
            <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 }}>
              {chat.unread > 99 ? '99+' : chat.unread}
            </Text>
          </View>
        ) : (
          <View style={{ height: 22 }} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10, minHeight: 76 },
  middle: { flex: 1, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.pill, borderWidth: 1 },
  right: { alignItems: 'flex-end', gap: 6 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
});
