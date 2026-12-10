import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { at } from '@/core/handle';
import { Avatar } from '@/core/components/Avatar';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import type { Friend } from '@/data/models';

/** Liste d'amis à cocher, avec les choisis en pastilles au-dessus. */
export function FriendPicker({
  friends,
  selected,
  onToggle,
  exclude = [],
}: {
  friends: Friend[];
  selected: string[];
  onToggle: (id: string) => void;
  exclude?: string[];
}) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return friends
      .filter((f) => !exclude.includes(f.id))
      .filter((f) => !n || f.displayName.toLowerCase().includes(n) || f.username.includes(n))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [friends, q, exclude]);
  const chosen = friends.filter((f) => selected.includes(f.id));
  return (
    <View style={{ gap: 10 }}>
      {chosen.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {chosen.map((f) => (
            <Pressable
              key={f.id}
              onPress={() => onToggle(f.id)}
              accessibilityRole="button"
              accessibilityLabel={`${t('cancel')} ${f.displayName}`}
              style={[styles.chip, { backgroundColor: `${c.primary}26`, borderColor: c.primary }]}>
              <Avatar name={f.displayName} seed={f.id} size={24} />
              <Text style={{ color: c.primaryLighter, fontFamily: fonts.semibold, fontSize: 13 }}>{f.displayName.split(' ')[0]}</Text>
              <Icon name="close" size={14} color={c.primaryLighter} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ paddingHorizontal: 16 }}>
        <TextField value={q} onChangeText={setQ} placeholder={t('filterFriends')} left={<Icon name="search-outline" size={20} color={c.textMuted} />} />
      </View>
      {list.length === 0 ? <StateView state="empty" title={t('everyoneAdded')} /> : null}
      {list.map((f) => {
        const on = selected.includes(f.id);
        return (
          <Pressable
            key={f.id}
            onPress={() => onToggle(f.id)}
            accessibilityRole="checkbox"
            aria-checked={on}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surface }]}>
            <Avatar name={f.displayName} seed={f.id} size={46} online={f.online} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {f.displayName}
              </Text>
              <Text variant="small" tone="muted">
                {at(f.username)}
              </Text>
            </View>
            <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? c.primary : c.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingStart: 4, paddingEnd: 10, minHeight: 34, borderRadius: radius.pill, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64 },
});
