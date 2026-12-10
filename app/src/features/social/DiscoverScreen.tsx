import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { mediaSrc } from '@/core/config';
import { showError } from '@/core/errors';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { OPPORTUNITY_TYPES, social, type Business, type Opportunity, type OpportunityType, type Suggestion } from '@/data/social';
import { FollowButton } from './FollowButton';
import { OPP_COLOR, OPP_ICON, OpportunityRow } from './OpportunityRow';
import { usePaged } from './usePaged';
import { Chip, Column, DemoBadge, Skeleton, UserAvatar } from './ui';

type Seg = 'opportunities' | 'connect' | 'business';

function Segments({ value, onChange }: { value: Seg; onChange: (s: Seg) => void }) {
  const c = useTheme();
  const items: { id: Seg; label: string }[] = [
    { id: 'opportunities', label: t('segOpportunities') },
    { id: 'connect', label: t('segConnect') },
    { id: 'business', label: t('segBusiness') },
  ];
  return (
    <View style={[styles.seg, { backgroundColor: c.surface }]} role="tablist">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <Pressable key={it.id} onPress={() => onChange(it.id)} role="tab" aria-selected={on} style={[styles.segItem, on && { backgroundColor: c.primary }]}>
            <Text variant="small" numberOfLines={1} style={{ color: on ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Opportunities() {
  const c = useTheme();
  const [type, setType] = useState<OpportunityType | undefined>();
  const [saved, setSaved] = useState(false);
  const list = usePaged<Opportunity>((before) => social.opportunities({ type, saved, before }), `${type}-${saved}`);
  return (
    <FlatList
      data={list.status === 'loading' ? [] : list.items}
      keyExtractor={(o) => o.id}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip label={t('allTypes')} active={!type && !saved} onPress={() => (setType(undefined), setSaved(false))} />
            <Chip label={t('savedOnly')} icon="bookmark-outline" active={saved} onPress={() => setSaved((s) => !s)} />
            {OPPORTUNITY_TYPES.map((x) => (
              <Chip key={x} label={t(`opp_${x}`)} icon={OPP_ICON[x]} active={type === x} onPress={() => setType(type === x ? undefined : x)} />
            ))}
          </ScrollView>
          <Button title={t('postOpportunity')} variant="secondary" icon="add" onPress={() => router.push('/opportunity/new')} />
        </View>
      }
      renderItem={({ item }) => <OpportunityRow o={item} />}
      ListEmptyComponent={
        list.status === 'loading' ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={92} />
            <Skeleton height={92} />
            <Skeleton height={92} />
          </View>
        ) : list.status === 'error' ? (
          <StateView state="error" error={list.error} onRetry={list.reload} />
        ) : (
          <StateView state="empty" title={t('noOpportunities')} body={t('noOpportunitiesBody')} />
        )
      }
      onEndReached={list.more}
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} tintColor={c.primary} />}
      contentContainerStyle={{ paddingBottom: 140 }}
    />
  );
}

function reasonsText(s: Suggestion): string[] {
  const out: string[] = [];
  for (const g of s.reasons.goals.slice(0, 1)) out.push(t('reasonGoal', { mine: t(`goal_${g.mine}`), theirs: g.theirs.map((x) => t(`goal_${x}`)).join(', ') }));
  if (s.reasons.skills.length) out.push(t('reasonSkills', { list: s.reasons.skills.slice(0, 3).join(', ') }));
  if (s.reasons.sharedInterests.length) out.push(t('reasonInterests', { list: s.reasons.sharedInterests.slice(0, 3).join(', ') }));
  if (s.reasons.sameCity) out.push(t('reasonCity', { city: s.reasons.sameCity }));
  return out;
}

function Connect() {
  const c = useTheme();
  const data = useAsync(() => social.suggestions());
  if (data.status === 'loading')
    return (
      <View style={{ gap: 10 }}>
        <Skeleton height={140} />
        <Skeleton height={140} />
      </View>
    );
  if (data.status === 'error') return <StateView state="error" error={data.error} onRetry={data.reload} />;
  const d = data.data!;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140, gap: 12 }} refreshControl={<RefreshControl refreshing={false} onRefresh={data.reload} tintColor={c.primary} />}>
      <Text tone="secondary">{t('connectBody')}</Text>
      {!d.profileComplete ? (
        <View style={[styles.card, { backgroundColor: `${c.primary}1A`, borderColor: `${c.primary}55` }]}>
          <Text variant="bodyStrong">{t('completeProfileTitle')}</Text>
          <Text variant="small" tone="secondary">
            {t('completeProfileBody')}
          </Text>
          <Button title={t('completeProfileCta')} icon="person-outline" onPress={() => router.push('/profile/edit')} style={{ alignSelf: 'flex-start', height: 42 }} />
        </View>
      ) : null}
      {d.items.length === 0 ? <StateView state="empty" title={t('noSuggestions')} body={t('noSuggestionsBody')} /> : null}
      {d.items.map((s) => (
        <View key={s.user.id} style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider }]}>
          <Pressable onPress={() => router.push(`/u/${s.user.id}`)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }} accessibilityRole="link">
            <UserAvatar user={s.user} size={52} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {s.user.displayName}
                </Text>
                {s.user.isDemo ? <DemoBadge /> : null}
              </View>
              {s.user.headline ? (
                <Text variant="small" tone="muted" numberOfLines={2}>
                  {s.user.headline}
                </Text>
              ) : null}
            </View>
          </Pressable>
          <View style={{ gap: 4 }}>
            {reasonsText(s).map((r) => (
              <View key={r} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
                <Icon name="checkmark-circle" size={16} color={c.online} />
                <Text variant="small" tone="secondary" style={{ flex: 1 }}>
                  {r}
                </Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <FollowButton userId={s.user.id} small />
            <Button
              title={t('message')}
              variant="ghost"
              icon="chatbubble-outline"
              onPress={() =>
                void social.openDirect(s.user.id).then(
                  (id) => router.push({ pathname: '/chat/[id]', params: { id } }),
                  showError,
                )
              }
              style={{ height: 34 }}
            />
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

export function BusinessCard({ b }: { b: Business }) {
  const c = useTheme();
  return (
    <Pressable onPress={() => router.push(`/business/${b.id}`)} accessibilityRole="link" style={({ pressed }) => [styles.card, { backgroundColor: c.surface, borderColor: c.divider, opacity: pressed ? 0.9 : 1 }]}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {b.logoUrl ? (
          <Image source={{ uri: mediaSrc(b.logoUrl)! }} style={styles.logo} contentFit="cover" />
        ) : (
          <View style={[styles.logo, { backgroundColor: '#F5B70022', alignItems: 'center', justifyContent: 'center' }]}>
            <Icon name="storefront" size={24} color="#F5B700" />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
              {b.name}
            </Text>
            {b.isDemo ? <DemoBadge /> : null}
          </View>
          <Text variant="tiny" tone="muted">
            {[b.category, b.city].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <Text variant="callout" tone="secondary" numberOfLines={2}>
        {b.tagline}
      </Text>
    </Pressable>
  );
}

function Businesses() {
  const c = useTheme();
  const data = useAsync(() => social.businesses());
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140, gap: 12 }} refreshControl={<RefreshControl refreshing={false} onRefresh={data.reload} tintColor={c.primary} />}>
      <Text tone="secondary">{t('businessBody')}</Text>
      <Button title={t('createBusiness')} variant="secondary" icon="add" onPress={() => router.push('/business/new')} />
      {data.status === 'loading' ? (
        <>
          <Skeleton height={110} />
          <Skeleton height={110} />
        </>
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : data.data!.length === 0 ? (
        <StateView state="empty" title={t('noBusinesses')} body={t('noBusinessesBody')} />
      ) : (
        data.data!.map((b) => <BusinessCard key={b.id} b={b} />)
      )}
    </ScrollView>
  );
}

export function DiscoverScreen() {
  const c = useTheme();
  useLang();
  const params = useLocalSearchParams<{ tab?: Seg }>();
  const [seg, setSeg] = useState<Seg>(params.tab === 'connect' || params.tab === 'business' ? params.tab : 'opportunities');
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <Column style={{ paddingHorizontal: 16, paddingTop: 10, gap: 12, flex: 1 }}>
        <Text variant="title" role="heading" aria-level={1}>
          {t('discoverTitle')}
        </Text>
        <Segments value={seg} onChange={setSeg} />
        <View style={{ flex: 1 }}>{seg === 'opportunities' ? <Opportunities /> : seg === 'connect' ? <Connect /> : <Businesses />}</View>
      </Column>
    </SafeAreaView>
  );
}

export { OPP_COLOR };

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segItem: { flex: 1, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  card: { padding: 16, gap: 12, borderRadius: radius.card, borderWidth: 1 },
  logo: { width: 52, height: 52, borderRadius: 14 },
});
