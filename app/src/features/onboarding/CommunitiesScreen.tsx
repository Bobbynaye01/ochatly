import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { describeError, showError } from '@/core/errors';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { getLang, t, useLang } from '@/core/i18n';
import { session, useSession } from '@/core/session';
import { radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Community } from '@/data/models';
import { CommunityRow } from '../communities/CommunityRow';
import { OnboardingLayout } from './OnboardingLayout';

function Chip({ label, icon, active, onPress }: { label: string; icon: IconName; active: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      aria-checked={active}
      style={[
        styles.chip,
        { backgroundColor: active ? `${c.primary}26` : c.surface, borderColor: active ? c.primary : c.border },
      ]}>
      <Icon name={active ? 'checkmark' : icon} size={16} color={active ? c.primaryLighter : c.textSecondary} />
      <Text variant="small" style={{ color: active ? c.primaryLighter : c.textSecondary, fontFamily: 'Inter_600SemiBold' }}>
        {label}
      </Text>
    </Pressable>
  );
}

function ActionRow({ icon, color, title, body, onPress }: { icon: IconName; color: string; title: string; body: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, { backgroundColor: pressed ? c.bar : c.surface, borderColor: c.divider }]}>
      <View style={[styles.actionIcon, { backgroundColor: `${color}22` }]}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} color={c.textMuted} />
    </Pressable>
  );
}

/** Étape 4/4, facultative : rien n'est obligatoire, « Passer » termine l'inscription. */
export function CommunitiesScreen() {
  const c = useTheme();
  useLang();
  const lang = getLang();
  const joined = useSession((s) => s.joined);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Community[] | null>(null);
  const [searching, setSearching] = useState(false);
  // Chargés séparément : si l'un manque (ex. pas encore sur le serveur), le reste de l'écran reste utilisable.
  const base = useAsync(() => Promise.allSettled([repos.communities.interests(), repos.communities.suggestedCity()]));

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      setSearching(true);
      repos.communities.search(q).then(
        (r) => alive && setResults(r),
        () => alive && setResults([]),
      ).finally(() => alive && setSearching(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  const join = (id: string) => {
    void repos.communities.join(id).then(() => session.joinedCommunity(id), showError);
  };
  const finish = () => {
    if (selected.length) void repos.communities.setInterests(selected).catch(() => {});
    session.finishOnboarding();
  };

  const [interestsRes, cityRes] = base.data ?? [];
  const interests = interestsRes?.status === 'fulfilled' ? interestsRes.value : [];
  const interestsError = interestsRes?.status === 'rejected' ? (interestsRes.reason as unknown) : null;
  const city = cityRes?.status === 'fulfilled' ? cityRes.value : null;
  const showResults = query.trim().length >= 2;

  return (
    <OnboardingLayout
      step={4}
      title={t('communitiesTitle')}
      subtitle={t('communitiesBody')}
      onSkip={finish}
      footer={<Button title={t('finish')} onPress={finish} />}>
      <TextField
        value={query}
        onChangeText={(v) => {
          setQuery(v);
          if (v.trim().length < 2) setResults(null);
        }}
        placeholder={t('searchCommunities')}
        left={<Icon name="search-outline" size={20} color={c.textMuted} />}
        right={searching ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
        returnKeyType="search"
      />

      {showResults ? (
        <View style={{ gap: 10 }}>
          <Text variant="small" tone="secondary" style={styles.section}>
            {t('results')}
          </Text>
          {results && results.length === 0 ? (
            <StateView state="empty" title={t('noResults')} />
          ) : (
            results?.map((r) =>
              r.type === 'school' ? (
                <CommunityRow
                  key={r.id}
                  community={r}
                  onPress={() => router.push({ pathname: '/onboarding/school', params: { schoolId: r.id } })}
                />
              ) : (
                <CommunityRow key={r.id} community={r} joined={joined.includes(r.id)} onJoin={() => join(r.id)} />
              ),
            )
          )}
        </View>
      ) : base.status !== 'ready' ? (
        <StateView state="loading" />
      ) : (
        <>
          <View style={{ gap: 10 }}>
            <Text variant="small" tone="secondary" style={styles.section}>
              {t('interests')}
            </Text>
            {interestsError ? (
              <Pressable onPress={base.reload} accessibilityRole="button" style={styles.inlineError}>
                <Icon name="cloud-offline-outline" size={18} color={c.textMuted} />
                <Text variant="small" tone="muted" style={{ flex: 1 }}>
                  {describeError(interestsError).title}
                </Text>
                <Text variant="small" style={{ color: c.primaryLight, fontFamily: 'Inter_600SemiBold' }}>
                  {t('retry')}
                </Text>
              </Pressable>
            ) : null}
            <View style={styles.chips}>
              {interests.map((i) => (
                <Chip
                  key={i.id}
                  label={i.label[lang === 'ar' ? 'ar' : 'fr']}
                  icon={i.icon as IconName}
                  active={selected.includes(i.id)}
                  onPress={() => setSelected((s) => (s.includes(i.id) ? s.filter((x) => x !== i.id) : [...s, i.id]))}
                />
              ))}
            </View>
          </View>
          <View style={{ gap: 10 }}>
            <Text variant="small" tone="secondary" style={styles.section}>
              {t('suggestions')}
            </Text>
            {city ? (
              <CommunityRow
                community={city}
                subtitle={t('cityBody', { n: (city.memberCount ?? 0).toLocaleString() })}
                joined={joined.includes(city.id)}
                onJoin={() => join(city.id)}
              />
            ) : null}
            <ActionRow
              icon="school-outline"
              color={c.primaryLight}
              title={t('imStudent')}
              body={t('imStudentBody')}
              onPress={() => router.push('/onboarding/school')}
            />
            <ActionRow
              icon="briefcase-outline"
              color={c.flame}
              title={t('myCompany')}
              body={t('myCompanyBody')}
              onPress={() => router.push('/onboarding/company')}
            />
          </View>
        </>
      )}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  section: { textTransform: 'uppercase', letterSpacing: 0.6, fontFamily: 'Inter_700Bold' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: radius.pill, borderWidth: 1.5 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.card, borderWidth: 1, minHeight: 72 },
  actionIcon: { width: 48, height: 48, borderRadius: radius.avatarGroup, alignItems: 'center', justifyContent: 'center' },
});
