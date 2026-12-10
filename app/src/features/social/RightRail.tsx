import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { social } from '@/data/social';
import { FollowButton } from './FollowButton';
import { OpportunityRow } from './OpportunityRow';
import { cardStyle, SectionTitle, Skeleton, UserRow } from './ui';

/** Colonne de droite sur grand écran : suggestions Connect et dernières opportunités. */
export function RightRail() {
  const c = useTheme();
  const people = useAsync(() => social.suggestions());
  const opps = useAsync(() => social.opportunities({}));
  return (
    <ScrollView style={{ width: 340, flexGrow: 0 }} contentContainerStyle={{ padding: 16, paddingTop: 22, gap: 4 }}>
      <View style={[cardStyle(c), { padding: 12 }]}>
        <SectionTitle right={<Text variant="small" tone="primary" onPress={() => router.push('/discover?tab=connect')}>{t('discover')}</Text>}>
          {t('connectTitle')}
        </SectionTitle>
        {people.status === 'loading' ? <Skeleton height={44} /> : null}
        {(people.data?.items ?? []).slice(0, 3).map((s) => (
          <UserRow key={s.user.id} user={s.user} right={<FollowButton userId={s.user.id} small />} />
        ))}
      </View>
      <View style={[cardStyle(c), { padding: 12, marginTop: 12 }]}>
        <SectionTitle right={<Text variant="small" tone="primary" onPress={() => router.push('/discover')}>{t('discover')}</Text>}>
          {t('opportunities')}
        </SectionTitle>
        {opps.status === 'loading' ? <Skeleton height={60} /> : null}
        {(opps.data?.items ?? []).slice(0, 3).map((o) => (
          <OpportunityRow key={o.id} o={o} compact />
        ))}
      </View>
      <Text variant="tiny" tone="muted" style={{ padding: 12 }}>
        {t('footer')}
      </Text>
    </ScrollView>
  );
}
