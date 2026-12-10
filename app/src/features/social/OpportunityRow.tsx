import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { daysLeft } from '@/core/format';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import type { Opportunity, OpportunityType } from '@/data/social';
import { DemoBadge } from './ui';

export const OPP_ICON: Record<OpportunityType, IconName> = {
  JOB: 'briefcase-outline',
  INTERNSHIP: 'school-outline',
  TRAINING: 'book-outline',
  CONTEST: 'trophy-outline',
  FUNDING: 'cash-outline',
  ENTREPRENEURSHIP: 'rocket-outline',
};

export const OPP_COLOR: Record<OpportunityType, string> = {
  JOB: '#8545EF',
  INTERNSHIP: '#8B5CF6',
  TRAINING: '#1FB98A',
  CONTEST: '#FF8A3D',
  FUNDING: '#F5B700',
  ENTREPRENEURSHIP: '#FF5C7A',
};

export function deadlineLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = daysLeft(iso);
  if (d < 0) return t('deadlinePassed');
  if (d === 0) return t('deadlineToday');
  return t('deadlineIn', { n: d });
}

type Row = Pick<Opportunity, 'id' | 'type' | 'title' | 'organization' | 'location' | 'deadline' | 'isDemo'> & { remote?: boolean };

export function OpportunityRow({ o, compact }: { o: Row; compact?: boolean }) {
  const c = useTheme();
  const color = OPP_COLOR[o.type];
  const deadline = deadlineLabel(o.deadline);
  return (
    <Pressable
      onPress={() => router.push(`/opportunity/${o.id}`)}
      accessibilityRole="link"
      style={({ pressed }) => [
        styles.row,
        !compact && { backgroundColor: c.surface, borderColor: c.divider, borderWidth: 1, padding: 14, marginBottom: 10 },
        { opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={[styles.icon, { backgroundColor: `${color}22` }]}>
        <Icon name={OPP_ICON[o.type]} size={20} color={color} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Text variant="tiny" style={{ color, fontFamily: fonts.bold }}>
            {t(`opp_${o.type}`)}
          </Text>
          {o.isDemo ? <DemoBadge /> : null}
        </View>
        <Text variant="bodyStrong" numberOfLines={2}>
          {o.title}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {[o.organization, o.location, o.remote ? t('remote') : null].filter(Boolean).join(' · ')}
        </Text>
        {deadline && !compact ? (
          <Text variant="tiny" style={{ color: deadline === t('deadlinePassed') ? c.textMuted : c.flame, fontFamily: fonts.semibold }}>
            {deadline}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 8, borderRadius: radius.card },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
