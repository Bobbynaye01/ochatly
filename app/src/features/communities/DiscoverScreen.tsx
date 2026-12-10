import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton } from '@/core/components/BackButton';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { t, useLang } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Community } from '@/data/models';
import { CommunityRow } from './CommunityRow';

/** Découvrir : recherche d'écoles, entreprises, villes, passions. */
export function DiscoverScreen() {
  const c = useTheme();
  useLang();
  const [q, setQ] = useState('');
  const [list, setList] = useState<Community[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      setBusy(true);
      repos.communities
        .search(q.trim())
        .then((r) => alive && setList(r), () => alive && setList([]))
        .finally(() => alive && setBusy(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 4 }}>
        <BackButton />
        <Text variant="title" style={{ fontSize: 26 }}>
          {t('discover')}
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
        <TextField
          value={q}
          onChangeText={setQ}
          placeholder={t('searchCommunities')}
          autoFocus
          left={<Icon name="search-outline" size={20} color={c.textMuted} />}
          right={busy ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
        />
        {list && list.length === 0 && !busy ? <StateView state="empty" title={t('noResults')} /> : null}
        {list?.map((x) => (
          <CommunityRow key={x.id} community={x} onPress={() => router.push({ pathname: '/community/[id]', params: { id: x.id } })} />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
