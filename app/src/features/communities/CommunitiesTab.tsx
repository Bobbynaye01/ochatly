import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Community, CommunityRole, MyCommunity } from '@/data/models';

export const TYPE_META: Record<Community['type'], { icon: IconName; label: () => string }> = {
  school: { icon: 'school-outline', label: () => t('typeSchool') },
  company: { icon: 'briefcase-outline', label: () => t('typeCompany') },
  city: { icon: 'location-outline', label: () => t('typeCity') },
  interest: { icon: 'sparkles-outline', label: () => t('typeInterest') },
  other: { icon: 'people-outline', label: () => t('typeOther') },
};

export function RoleBadge({ role }: { role: CommunityRole }) {
  const c = useTheme();
  if (role === 'member') return null;
  const color = role === 'delegate' ? c.online : role === 'teacher' ? c.flame : c.primaryLight;
  return (
    <View style={[styles.role, { backgroundColor: `${color}22` }]}>
      <Text style={{ color, fontFamily: fonts.bold, fontSize: 11 }}>{t(`role_${role}`)}</Text>
    </View>
  );
}

/** Arbre : chaque communauté sous son parent (SupNum › RSS › L2), regroupé par type. */
function orderTree(list: MyCommunity[]) {
  const byId = new Map(list.map((m) => [m.community.id, m]));
  const depth = (m: MyCommunity): number => {
    let d = 0;
    let p = m.community.parentId;
    while (p && byId.has(p)) {
      d++;
      p = byId.get(p)!.community.parentId;
    }
    return d;
  };
  const out: { m: MyCommunity; depth: number }[] = [];
  const visit = (m: MyCommunity) => {
    out.push({ m, depth: depth(m) });
    list.filter((x) => x.community.parentId === m.community.id).forEach(visit);
  };
  list.filter((m) => !m.community.parentId || !byId.has(m.community.parentId)).forEach(visit);
  return out;
}

export function CommunitiesTab() {
  const c = useTheme();
  useLang();
  const data = useAsync(() => repos.communities.mine());
  const first = useRef(true);
  const { refresh } = data;
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      refresh();
    }, [refresh]),
  );
  const sections = useMemo(() => {
    const tree = orderTree(data.data ?? []);
    const types: Community['type'][] = ['school', 'company', 'city', 'interest', 'other'];
    return types
      .map((type) => ({ type, rows: tree.filter((r) => r.m.community.type === type) }))
      .filter((s) => s.rows.length > 0);
  }, [data.data]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <Text variant="title" style={{ flex: 1 }}>
          {t('communitiesTitle2')}
        </Text>
        <Pressable
          onPress={() => router.push('/community/discover')}
          accessibilityRole="button"
          accessibilityLabel={t('discover')}
          style={[styles.round, { backgroundColor: c.primary }, blueShadow(0.6)]}>
          <Icon name="compass-outline" size={22} color="#fff" />
        </Pressable>
      </View>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : sections.length === 0 ? (
        <StateView state="empty" title={t('noCommunities')} body={t('noCommunitiesBody')} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
          {sections.map((s) => (
            <View key={s.type}>
              <View style={styles.section}>
                <Icon name={TYPE_META[s.type].icon} size={14} color={c.textMuted} />
                <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
                  {TYPE_META[s.type].label()}
                </Text>
              </View>
              {s.rows.map(({ m, depth }) => (
                <Pressable
                  key={m.community.id}
                  onPress={() => router.push({ pathname: '/community/[id]', params: { id: m.community.id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, { paddingStart: 16 + depth * 22 }, pressed && { backgroundColor: c.surface }]}>
                  {depth > 0 ? <View style={[styles.branch, { borderColor: c.border }]} /> : null}
                  <Avatar name={m.community.name} seed={m.community.id} size={depth ? 42 : 48} shape="square" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {m.community.graduationYear ? `${m.community.name} · ${t('promoOf', { year: m.community.graduationYear })}` : m.community.name}
                      </Text>
                      {m.community.verified ? <Icon name="checkmark-circle" size={15} color={c.primaryLight} /> : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {m.alias ? (
                        <Text variant="small" tone="primary">
                          @{m.alias}
                        </Text>
                      ) : null}
                      <RoleBadge role={m.role} />
                    </View>
                  </View>
                  {m.unread ? (
                    <View style={[styles.unread, { backgroundColor: c.primary }]}>
                      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 12 }}>{m.unread}</Text>
                    </View>
                  ) : (
                    <Icon name="chevron-forward" size={18} color={c.textMuted} />
                  )}
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingEnd: 16, minHeight: 66 },
  branch: { position: 'absolute', start: 0, top: 0, width: 14, height: 34, borderStartWidth: 1.5, borderBottomWidth: 1.5, borderBottomStartRadius: 8, marginStart: 6 },
  role: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
});
