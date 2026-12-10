import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar } from '@/core/components/Avatar';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { radius, useTheme } from '@/core/theme';
import type { Community } from '@/data/models';

const TYPE_ICON: Record<Community['type'], IconName> = {
  school: 'school-outline',
  company: 'briefcase-outline',
  city: 'location-outline',
  interest: 'sparkles-outline',
  other: 'people-outline',
};

/** Ligne de communauté : avatar carré arrondi, nom, badge vérifié, bouton Rejoindre. */
export function CommunityRow({
  community,
  subtitle,
  joined,
  onJoin,
  onPress,
}: {
  community: Community;
  subtitle?: string;
  joined?: boolean;
  onJoin?: () => void;
  onPress?: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress ?? onJoin}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.bar : c.surface, borderColor: c.divider }]}>
      <Avatar name={community.name} seed={community.id} size={48} shape="square" />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {community.name}
          </Text>
          {community.verified ? <Icon name="checkmark-circle" size={16} color={c.primaryLight} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name={TYPE_ICON[community.type]} size={14} color={c.textMuted} />
          <Text variant="small" tone="muted" numberOfLines={1}>
            {subtitle ?? (community.memberCount ? t('members', { n: community.memberCount.toLocaleString() }) : '')}
          </Text>
        </View>
      </View>
      {onJoin ? (
        <Pressable
          onPress={onJoin}
          disabled={joined}
          accessibilityRole="button"
          style={[styles.join, joined ? { backgroundColor: `${c.online}22` } : { backgroundColor: c.primary }]}>
          {joined ? <Icon name="checkmark" size={16} color={c.online} /> : null}
          <Text variant="small" style={{ color: joined ? c.online : c.onPrimary, fontFamily: 'Inter_700Bold' }}>
            {joined ? t('joined') : t('join')}
          </Text>
        </Pressable>
      ) : (
        <Icon name="chevron-forward" size={18} color={c.textMuted} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.card, borderWidth: 1, minHeight: 72 },
  join: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, minHeight: 36, borderRadius: radius.pill },
});
