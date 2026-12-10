import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { showError } from '@/core/errors';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { session } from '@/core/session';
import { radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Community } from '@/data/models';
import { CommunityRow } from '../communities/CommunityRow';
import { OnboardingLayout } from './OnboardingLayout';

/** Recherche par type (écoles ou entreprises), réutilisée par les deux parcours. */
function TypeSearch({ type, placeholder, onPick }: { type: Community['type']; placeholder: string; onPick: (c: Community) => void }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const [list, setList] = useState<Community[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setBusy(true);
      // Requête vide : les principales communautés de ce type.
      repos.communities.search(q.trim(), type).then(
        (r) => alive && setList(r),
        () => alive && setList([]),
      ).finally(() => alive && setBusy(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, type]);
  return (
    <View style={{ gap: 12 }}>
      <TextField
        value={q}
        onChangeText={setQ}
        placeholder={placeholder}
        autoFocus
        left={<Icon name="search-outline" size={20} color={c.textMuted} />}
        right={busy ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
      />
      {list && list.length === 0 && !busy ? <StateView state="empty" title={t('noResults')} /> : null}
      {list?.map((x) => <CommunityRow key={x.id} community={x} onPress={() => onPick(x)} />)}
    </View>
  );
}

function Choice({ label, sub, active, onPress }: { label: string; sub?: string; active: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={active}
      style={[styles.choice, { backgroundColor: active ? `${c.primary}26` : c.surface, borderColor: active ? c.primary : c.border }]}>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {sub ? (
          <Text variant="small" tone="muted">
            {sub}
          </Text>
        ) : null}
      </View>
      <Icon name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? c.primary : c.textMuted} />
    </Pressable>
  );
}

/**
 * Parcours « Je suis étudiant » : établissement → sa structure propre (ex. filière puis niveau,
 * qui correspond à une promo) → e-mail d'école facultatif pour le badge « vérifié ».
 */
export function SchoolScreen() {
  useLang();
  const params = useLocalSearchParams<{ schoolId?: string }>();
  const [school, setSchool] = useState<string | null>(params.schoolId ?? null);
  const [program, setProgram] = useState<Community | null>(null);
  const [promo, setPromo] = useState<Community | null>(null);
  const [schoolEmail, setSchoolEmail] = useState('');
  const [joining, setJoining] = useState(false);
  const programs = useAsync(() => (school ? repos.communities.children(school) : Promise.resolve([])), school);
  const promos = useAsync(() => (program ? repos.communities.children(program.id) : Promise.resolve([])), program?.id ?? null);

  const join = async () => {
    const target = promo ?? program;
    if (!target) return;
    setJoining(true);
    try {
      await repos.communities.join(target.id, { schoolEmail: schoolEmail.trim() || undefined });
    } catch (e) {
      setJoining(false);
      return showError(e);
    }
    if (school) session.joinedCommunity(school);
    session.joinedCommunity(target.id);
    setJoining(false);
    router.back();
  };

  if (!school) {
    return (
      <OnboardingLayout title={t('findSchool')} subtitle={t('findSchoolBody')}>
        <TypeSearch type="school" placeholder={t('searchSchool')} onPick={(c) => setSchool(c.id)} />
      </OnboardingLayout>
    );
  }

  const ready = promo || (program && promos.status === 'ready' && promos.data?.length === 0);
  return (
    <OnboardingLayout
      title={t('chooseProgram')}
      onBack={params.schoolId ? undefined : () => (setSchool(null), setProgram(null), setPromo(null))}
      footer={<Button title={t('joinSchool')} onPress={join} loading={joining} disabled={!ready} />}>
      {programs.status === 'loading' ? (
        <StateView state="loading" />
      ) : programs.status === 'error' ? (
        <StateView state="error" error={programs.error} onRetry={programs.reload} />
      ) : (
        <View style={{ gap: 10 }}>
          {programs.data?.map((p) => (
            <Choice key={p.id} label={p.name} active={program?.id === p.id} onPress={() => (setProgram(p), setPromo(null))} />
          ))}
        </View>
      )}
      {program && promos.status === 'ready' && promos.data && promos.data.length > 0 ? (
        <View style={{ gap: 10 }}>
          <Text variant="heading">{t('chooseLevel')}</Text>
          <View style={styles.levels}>
            {promos.data.map((p) => (
              <View key={p.id} style={{ flexBasis: '30%', flexGrow: 1 }}>
                <Choice
                  label={p.name}
                  sub={p.graduationYear ? t('promoOf', { year: p.graduationYear }) : undefined}
                  active={promo?.id === p.id}
                  onPress={() => setPromo(p)}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {ready ? (
        <TextField
          label={t('schoolEmail')}
          labelHint={`(${t('optional')})`}
          value={schoolEmail}
          onChangeText={setSchoolEmail}
          placeholder="prenom@ecole.mr"
          keyboardType="email-address"
          autoCapitalize="none"
        />
      ) : null}
      {ready ? (
        <Text variant="small" tone="muted">
          {t('schoolEmailBody')}
        </Text>
      ) : null}
    </OnboardingLayout>
  );
}

export function CompanyScreen() {
  useLang();
  return (
    <OnboardingLayout title={t('findCompany')}>
      <TypeSearch
        type="company"
        placeholder={t('searchCompany')}
        onPick={(c) => {
          session.joinedCommunity(c.id);
          void repos.communities.join(c.id).catch(showError);
          router.back();
        }}
      />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.field, borderWidth: 1.5, minHeight: 56 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
