import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton } from '@/core/components/BackButton';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { radius, useTheme } from '@/core/theme';
import { social, type SearchResults } from '@/data/social';
import { OpportunityRow } from './OpportunityRow';
import { PostCard } from './PostCard';
import { Column, DemoBadge, SectionTitle, Skeleton, UserRow } from './ui';

export function SearchScreen() {
  const c = useTheme();
  useLang();
  const [q, setQ] = useState('');
  // Dernière réponse reçue, avec la recherche à laquelle elle correspond.
  const [answer, setAnswer] = useState<{ q: string; res?: SearchResults; error?: unknown } | null>(null);
  const [nonce, setNonce] = useState(0);
  const query = q.trim();

  useEffect(() => {
    if (query.length < 2) return;
    let alive = true;
    // Attente courte : une seule requête quand on tape vite.
    const timer = setTimeout(() => {
      social.search(query).then(
        (res) => alive && setAnswer({ q: query, res }),
        (error: unknown) => alive && setAnswer({ q: query, error }),
      );
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, nonce]);

  const fresh = answer && answer.q === query ? answer : null;
  const state: 'idle' | 'loading' | 'ready' | 'error' = query.length < 2 ? 'idle' : !fresh ? 'loading' : fresh.error !== undefined ? 'error' : 'ready';
  const res = fresh?.res ?? null;
  const error = fresh?.error;
  const empty = res && !res.users.length && !res.posts.length && !res.opportunities.length && !res.businesses.length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <Column style={styles.top}>
        <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Icon name="search" size={18} color={c.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder={t('searchPlaceholder')}
            placeholderTextColor={c.textMuted}
            returnKeyType="search"
            accessibilityLabel={t('search')}
            style={[{ flex: 1, color: c.text, fontSize: 16, height: 44 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel={t('close')} hitSlop={8}>
              <Icon name="close-circle" size={18} color={c.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </Column>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Column style={{ paddingHorizontal: 16 }}>
          {state === 'idle' ? (
            <Text tone="muted" style={{ textAlign: 'center', marginTop: 40 }}>
              {t('searchHint')}
            </Text>
          ) : state === 'loading' ? (
            <View style={{ gap: 10, marginTop: 12 }}>
              <Skeleton height={56} />
              <Skeleton height={56} />
              <Skeleton height={120} />
            </View>
          ) : state === 'error' ? (
            <StateView state="error" error={error} onRetry={() => (setAnswer(null), setNonce((n) => n + 1))} />
          ) : empty ? (
            <Text tone="muted" style={{ textAlign: 'center', marginTop: 40 }}>
              {t('noSearchResults', { q: q.trim() })}
            </Text>
          ) : res ? (
            <>
              {res.users.length ? (
                <>
                  <SectionTitle>{t('people')}</SectionTitle>
                  {res.users.map((u) => (
                    <UserRow key={u.id} user={u} />
                  ))}
                </>
              ) : null}
              {res.opportunities.length ? (
                <>
                  <SectionTitle>{t('opportunities')}</SectionTitle>
                  {res.opportunities.map((o) => (
                    <OpportunityRow key={o.id} o={o} />
                  ))}
                </>
              ) : null}
              {res.businesses.length ? (
                <>
                  <SectionTitle>{t('businesses')}</SectionTitle>
                  {res.businesses.map((b) => (
                    <Pressable key={b.id} onPress={() => router.push(`/business/${b.id}`)} style={[styles.biz, { backgroundColor: c.surface, borderColor: c.divider }]}>
                      <Icon name="storefront-outline" size={22} color="#F5B700" />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                          <Text variant="bodyStrong">{b.name}</Text>
                          {b.isDemo ? <DemoBadge /> : null}
                        </View>
                        <Text variant="small" tone="muted" numberOfLines={1}>
                          {b.tagline}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </>
              ) : null}
              {res.posts.length ? (
                <>
                  <SectionTitle>{t('posts')}</SectionTitle>
                  {res.posts.map((p) => (
                    <PostCard key={p.id} post={p} />
                  ))}
                </>
              ) : null}
            </>
          ) : null}
        </Column>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  box: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 14 },
  biz: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1, marginBottom: 10 },
});
