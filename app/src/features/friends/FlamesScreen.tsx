import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { FlameBadge } from '@/core/components/FlameBadge';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { FLAME_MILESTONES, type FlameEntry } from '@/data/models';

function nextMilestone(days: number) {
  return FLAME_MILESTONES.find((m) => m > days) ?? null;
}

function FlameRow({ e }: { e: FlameEntry }) {
  const c = useTheme();
  const next = nextMilestone(e.flame.days);
  const prev = [...FLAME_MILESTONES].reverse().find((m) => m <= e.flame.days) ?? 0;
  const pct = next ? (e.flame.days - prev) / (next - prev) : 1;
  return (
    <Pressable
      onPress={() => e.friend.conversationId && router.push({ pathname: '/chat/[id]', params: { id: e.friend.conversationId } })}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? c.bar : c.surface, borderColor: e.flame.atRisk ? `${c.alert}88` : c.divider },
      ]}>
      <Avatar name={e.friend.displayName} seed={e.friend.id} size={50} online={e.friend.online} ring={e.friend.closeFriend ? 'close' : null} />
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {e.friend.displayName}
          </Text>
          <FlameBadge days={e.flame.days} atRisk={e.flame.atRisk} />
        </View>
        {e.flame.atRisk ? (
          <Text variant="small" tone="alert" style={{ fontFamily: fonts.semibold }}>
            {t('atRiskToday')}
          </Text>
        ) : next ? (
          <View style={{ gap: 4 }}>
            <View style={[styles.track, { backgroundColor: c.border }]}>
              <LinearGradient colors={[c.flameFrom, c.flameTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fill, { width: `${Math.max(6, pct * 100)}%` }]} />
            </View>
            <Text variant="tiny" tone="muted">
              {t('nextMilestone', { n: next })}
            </Text>
          </View>
        ) : null}
      </View>
      {e.flame.atRisk ? (
        <LinearGradient colors={[c.flameFrom, c.flameTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.save}>
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 13 }}>{t('saveFlame')}</Text>
        </LinearGradient>
      ) : (
        <Icon name="chevron-forward" size={18} color={c.textMuted} />
      )}
    </Pressable>
  );
}

/** « Mes flammes », triées par nombre de jours, avec le palier suivant. */
export function FlamesScreen() {
  const c = useTheme();
  useLang();
  const data = useAsync(() => repos.friends.flames());
  const list = data.data ?? [];
  const best = list.reduce((m, e) => Math.max(m, e.best), 0);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <Text variant="title" style={{ fontSize: 26 }}>
          {t('myFlames')}
        </Text>
      </View>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : list.length === 0 ? (
        <StateView state="empty" title={t('noFlames')} body={t('noFlamesBody')} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
          <LinearGradient colors={[c.flameFrom, c.flameTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={styles.heroNum}>{list.length}</Text>
              <Text style={styles.heroLabel}>{t('activeFlames')}</Text>
            </View>
            <View style={styles.heroSep} />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="trophy" size={22} color="#fff" />
                <Text style={styles.heroNum}>{best}</Text>
              </View>
              <Text style={styles.heroLabel}>{t('longestFlame')}</Text>
            </View>
          </LinearGradient>
          <Text variant="small" tone="secondary" style={{ paddingHorizontal: 4 }}>
            {t('flamesRule')}
          </Text>
          {list.map((e) => (
            <FlameRow key={e.friend.id} e={e} />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  hero: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.card, paddingVertical: 18 },
  heroNum: { color: '#fff', fontFamily: fonts.extrabold, fontSize: 32, lineHeight: 38 },
  heroLabel: { color: '#FFFFFFE6', fontFamily: fonts.semibold, fontSize: 13 },
  heroSep: { width: 1, alignSelf: 'stretch', backgroundColor: '#FFFFFF55' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.card, borderWidth: 1 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  save: { paddingHorizontal: 14, minHeight: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
