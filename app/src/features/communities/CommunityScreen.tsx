import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { timeAgo } from '../stories/timeAgo';
import { CommunityRow } from './CommunityRow';
import { RoleBadge, TYPE_META } from './CommunitiesTab';

/** Page d'une communauté : annonces épinglées, sous-communautés, rejoindre / discuter. */
export function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  useLang();
  const [version, setVersion] = useState(0);
  const data = useAsync(() => repos.communities.detail(id), `${id}-${version}`);
  const [joining, setJoining] = useState(false);
  const reload = () => setVersion((v) => v + 1);

  if (data.status === 'loading') return <StateView state="loading" />;
  if (data.status === 'error') return <StateView state="error" error={data.error} onRetry={data.reload} />;
  const d = data.data!;
  const meta = TYPE_META[d.community.type];

  const join = async () => {
    setJoining(true);
    await repos.communities.join(d.community.id).catch(showError);
    setJoining(false);
    reload();
  };
  const leave = () => {
    const go = () => void repos.communities.leave(d.community.id).then(reload, showError);
    if (Platform.OS === 'web') return globalThis.confirm?.(`${t('leaveCommunity')} ?`) && go();
    Alert.alert(`${t('leaveCommunity')} ?`, d.community.name, [
      { text: t('cancel'), style: 'cancel' },
      { text: t('leaveCommunity'), style: 'destructive', onPress: go },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40, gap: 16 }}>
        <View style={styles.hero}>
          <Avatar name={d.community.name} seed={d.community.id} size={84} shape="square" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20 }}>
            <Text variant="title" style={{ fontSize: 24, textAlign: 'center', flexShrink: 1 }}>
              {d.community.graduationYear ? `${d.community.name} · ${t('promoOf', { year: d.community.graduationYear })}` : d.community.name}
            </Text>
            {d.community.verified ? <Icon name="checkmark-circle" size={20} color={c.primaryLight} /> : null}
          </View>
          <View style={styles.meta}>
            <Icon name={meta.icon} size={15} color={c.textMuted} />
            <Text variant="small" tone="muted">
              {meta.label()}
              {d.parent ? ` · ${d.parent.name}` : ''}
              {d.community.memberCount ? ` · ${t('members', { n: d.community.memberCount.toLocaleString() })}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            {d.alias ? (
              <View style={[styles.alias, { backgroundColor: `${c.primary}22` }]}>
                <Text style={{ color: c.primaryLighter, fontFamily: fonts.bold, fontSize: 13 }}>@{d.alias}</Text>
              </View>
            ) : null}
            {d.role ? <RoleBadge role={d.role} /> : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {d.joined && d.conversationId ? (
            <Button
              title={t('openDiscussion')}
              icon="chatbubbles-outline"
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: d.conversationId! } })}
            />
          ) : (
            <Button title={t('join')} icon="add" onPress={() => void join()} loading={joining} />
          )}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <View style={styles.sectionRow}>
            <Icon name="pin-outline" size={14} color={c.textMuted} />
            <Text variant="tiny" tone="muted" style={styles.sectionText}>
              {t('announcements')}
            </Text>
          </View>
          {d.announcements.length === 0 ? (
            <Text variant="small" tone="muted">
              {t('noAnnouncements')}
            </Text>
          ) : (
            d.announcements.map((a) => (
              <View key={a.id} style={[styles.announce, { backgroundColor: c.surface, borderColor: c.divider, borderStartColor: c.flame }]}>
                <Text variant="callout">{a.body}</Text>
                <Text variant="tiny" tone="muted">
                  {t('pinnedBy', { name: a.authorName })} · {timeAgo(a.createdAt)}
                </Text>
              </View>
            ))
          )}
        </View>

        {d.children.length ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Text variant="tiny" tone="muted" style={styles.sectionText}>
              {t('subCommunities')}
            </Text>
            {d.children.map((ch) => (
              <CommunityRow
                key={ch.id}
                community={ch}
                subtitle={ch.graduationYear ? t('promoOf', { year: ch.graduationYear }) : undefined}
                onPress={() => router.push({ pathname: '/community/[id]', params: { id: ch.id } })}
              />
            ))}
          </View>
        ) : null}

        {d.joined ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Button title={t('leaveCommunity')} variant="ghost" icon="exit-outline" onPress={leave} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 4 },
  hero: { alignItems: 'center', gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alias: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionText: { textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold },
  announce: { gap: 6, padding: 14, borderRadius: radius.card, borderWidth: 1, borderStartWidth: 4 },
});
