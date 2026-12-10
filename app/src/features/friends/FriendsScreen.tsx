import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { at } from '@/core/handle';
import { showError } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { FlameBadge } from '@/core/components/FlameBadge';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { Friend, PublicProfile } from '@/data/models';

type Tab = 'friends' | 'requests' | 'add';

/**
 * Ouvre (ou crée) la discussion privée avec cette personne.
 * Sans cet appel, aucune conversation n'existait : l'ami ajouté n'apparaissait jamais
 * dans la liste des discussions et on ne pouvait pas lui écrire.
 */
export async function openChatWith(userId: string) {
  try {
    const id = await repos.chats.openDirect(userId);
    router.push({ pathname: '/chat/[id]', params: { id } });
  } catch (e) {
    showError(e);
  }
}

/** Crée la discussion en arrière-plan pour qu'elle apparaisse tout de suite dans « Chats ». */
const prepareChat = (userId: string) => void repos.chats.openDirect(userId).catch(() => {});

function SmallButton({
  label,
  onPress,
  variant = 'primary',
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'done';
  icon?: IconName;
}) {
  const c = useTheme();
  const bg = variant === 'primary' ? c.primary : variant === 'done' ? `${c.online}22` : c.surface;
  const fg = variant === 'primary' ? '#fff' : variant === 'done' ? c.online : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={variant === 'done'}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.small,
        { backgroundColor: bg, borderColor: variant === 'secondary' ? c.border : 'transparent', opacity: pressed ? 0.85 : 1 },
      ]}>
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      <Text style={{ color: fg, fontFamily: fonts.bold, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function IconButton({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} style={[styles.iconBtn, { backgroundColor: c.surface }]}>
      <Icon name={icon} size={19} color={color ?? c.textSecondary} />
    </Pressable>
  );
}

function PersonRow({
  name,
  id,
  sub,
  online,
  ring,
  right,
  extra,
}: {
  name: string;
  id: string;
  sub: string;
  online?: boolean;
  ring?: 'close' | null;
  right?: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Avatar name={name} seed={id} size={48} online={online} ring={ring ?? null} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {name}
          </Text>
          {extra}
        </View>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>{right}</View>
    </View>
  );
}

function Section({ label, icon, color }: { label: string; icon?: IconName; color?: string }) {
  const c = useTheme();
  return (
    <View style={styles.section}>
      {icon ? <Icon name={icon} size={14} color={color ?? c.textMuted} /> : null}
      <Text variant="tiny" style={{ color: color ?? c.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
        {label}
      </Text>
    </View>
  );
}

/** Alerte multi-boutons : le web n'a pas de feuille d'actions, on y passe par confirm(). */
function confirmAction(message: string, label: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(message)) onConfirm();
    return;
  }
  Alert.alert(message, undefined, [
    { text: t('cancel'), style: 'cancel' },
    { text: label, style: 'destructive', onPress: onConfirm },
  ]);
}

function FriendsTab({ onChanged }: { onChanged: () => void }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const data = useAsync(() => Promise.all([repos.friends.friends(), repos.friends.blocked()]));
  const [friends = [], blocked = []] = data.data ?? [];
  // Bascule « amis proches » appliquée tout de suite à l'écran, en attendant le serveur.
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const list = useMemo(
    () => friends.map((f) => (f.id in overrides ? { ...f, closeFriend: overrides[f.id] } : f)),
    [friends, overrides],
  );

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return list
      .filter((f) => !n || f.displayName.toLowerCase().includes(n) || f.username.includes(n))
      .sort((a, b) => (b.flame?.days ?? -1) - (a.flame?.days ?? -1) || a.displayName.localeCompare(b.displayName));
  }, [list, q]);
  const close = filtered.filter((f) => f.closeFriend);
  const others = filtered.filter((f) => !f.closeFriend);

  const toggleClose = (f: Friend) => {
    setOverrides((o) => ({ ...o, [f.id]: !f.closeFriend }));
    void repos.friends.setCloseFriend(f.id, !f.closeFriend).catch((e: unknown) => {
      setOverrides((o) => ({ ...o, [f.id]: f.closeFriend }));
      showError(e);
    });
  };
  const more = (f: Friend) => {
    const askBlock = () =>
      confirmAction(t('blockConfirm', { name: f.displayName }), t('block'), () =>
        void repos.friends.block(f.id).then(() => (data.refresh(), onChanged()), showError),
      );
    // Web : pas de feuille d'actions ; seul le blocage y est proposé (avec confirmation).
    if (Platform.OS === 'web') return askBlock();
    Alert.alert(f.displayName, at(f.username) || undefined, [
      { text: f.closeFriend ? t('removeCloseFriend') : t('addCloseFriend'), onPress: () => toggleClose(f) },
      { text: t('removeFriend'), onPress: () => void repos.friends.remove(f.id).then(data.refresh, showError) },
      { text: t('block'), style: 'destructive', onPress: askBlock },
      { text: t('cancel'), style: 'cancel' },
    ]);
  };
  const row = (f: Friend) => (
    <PersonRow
      key={f.id}
      id={f.id}
      name={f.displayName}
      sub={at(f.username)}
      online={f.online}
      ring={f.closeFriend ? 'close' : null}
      extra={f.flame ? <FlameBadge days={f.flame.days} atRisk={f.flame.atRisk} /> : null}
      right={
        <>
          <IconButton
            icon={f.closeFriend ? 'star' : 'star-outline'}
            color={f.closeFriend ? c.online : undefined}
            label={f.closeFriend ? t('removeCloseFriend') : t('addCloseFriend')}
            onPress={() => toggleClose(f)}
          />
          <IconButton
            icon="chatbubble-outline"
            color={c.primary}
            label={t('message')}
            onPress={() =>
              f.conversationId ? router.push({ pathname: '/chat/[id]', params: { id: f.conversationId } }) : void openChatWith(f.id)
            }
          />
          <IconButton icon="ellipsis-horizontal" label={t('more')} onPress={() => more(f)} />
        </>
      }
    />
  );

  if (data.status === 'loading') return <StateView state="loading" />;
  if (data.status === 'error') return <StateView state="error" error={data.error} onRetry={data.reload} />;
  if (list.length === 0) return <StateView state="empty" title={t('noFriendsYet')} body={t('noFriendsYetBody')} />;
  return (
    <>
      <View style={{ paddingHorizontal: 16 }}>
        <TextField value={q} onChangeText={setQ} placeholder={t('filterFriends')} left={<Icon name="search-outline" size={20} color={c.textMuted} />} />
      </View>
      <View style={[styles.info, { backgroundColor: `${c.online}14`, borderColor: `${c.online}40` }]}>
        <Icon name="star" size={16} color={c.online} />
        <Text variant="small" tone="secondary" style={{ flex: 1 }}>
          {t('closeFriendsInfo')}
        </Text>
      </View>
      {close.length ? <Section label={`${t('closeFriends')} · ${close.length}`} icon="star" color={c.online} /> : null}
      {close.map(row)}
      {others.length ? <Section label={`${t('allFriends')} · ${others.length}`} /> : null}
      {others.map(row)}
      {blocked.length ? (
        <>
          <Section label={t('blockedUsers')} icon="ban-outline" />
          {blocked.map((b) => (
            <PersonRow
              key={b.id}
              id={b.id}
              name={b.displayName}
              sub={at(b.username)}
              right={<SmallButton label={t('unblock')} variant="secondary" onPress={() => void repos.friends.unblock(b.id).then(data.refresh, showError)} />}
            />
          ))}
        </>
      ) : null}
    </>
  );
}

function RequestsTab({ onChanged }: { onChanged: () => void }) {
  const data = useAsync(() => repos.friends.requests());
  const act = (p: Promise<void>) => void p.then(() => (data.refresh(), onChanged()), showError);
  if (data.status === 'loading') return <StateView state="loading" />;
  if (data.status === 'error') return <StateView state="error" error={data.error} onRetry={data.reload} />;
  const { incoming, outgoing } = data.data!;
  if (!incoming.length && !outgoing.length) return <StateView state="empty" title={t('noRequests')} />;
  return (
    <>
      {incoming.length ? <Section label={`${t('received')} · ${incoming.length}`} /> : null}
      {incoming.map((r) => (
        <PersonRow
          key={r.id}
          id={r.user.id}
          name={r.user.displayName}
          sub={[at(r.user.username), r.user.mutualFriends ? t('mutualFriends', { n: r.user.mutualFriends }) : ''].filter(Boolean).join(' · ')}
          right={
            <>
              <SmallButton
                label={t('accept')}
                onPress={() => act(repos.friends.accept(r.id).then(() => prepareChat(r.user.id)))}
              />
              <SmallButton label={t('decline')} variant="secondary" onPress={() => act(repos.friends.decline(r.id))} />
            </>
          }
        />
      ))}
      {outgoing.length ? <Section label={`${t('sentRequests')} · ${outgoing.length}`} /> : null}
      {outgoing.map((r) => (
        <PersonRow
          key={r.id}
          id={r.user.id}
          name={r.user.displayName}
          sub={at(r.user.username)}
          right={<SmallButton label={t('cancelRequest')} variant="secondary" onPress={() => act(repos.friends.cancel(r.id))} />}
        />
      ))}
    </>
  );
}

export function RelationButton({ p, onChange }: { p: PublicProfile; onChange: (next: PublicProfile) => void }) {
  // « Écrire » est toujours proposé : la discussion s'ouvre même avant que la demande soit acceptée
  // (le serveur autorise les messages de tout le monde par défaut, réglage « Qui peut m'écrire »).
  const write = <SmallButton label={t('message')} variant="secondary" icon="chatbubble-outline" onPress={() => void openChatWith(p.id)} />;
  if (p.relation === 'friend' || p.relation === 'outgoing') {
    return (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <SmallButton
          label={p.relation === 'friend' ? t('alreadyFriends') : t('requestSent')}
          variant="done"
          icon={p.relation === 'friend' ? 'checkmark' : 'time-outline'}
          onPress={() => {}}
        />
        {write}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <SmallButton
        label={p.relation === 'incoming' ? t('accept') : t('addFriend')}
        icon="person-add-outline"
        onPress={() =>
          void repos.friends.sendRequest(p.id).then(() => {
            onChange({ ...p, relation: p.relation === 'incoming' ? 'friend' : 'outgoing' });
            prepareChat(p.id);
          }, showError)
        }
      />
      {write}
    </View>
  );
}

function AddTab({ onChanged }: { onChanged: () => void }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const n = q.trim();
    if (n.length < 2) return;
    let alive = true;
    const timer = setTimeout(() => {
      setBusy(true);
      repos.friends
        .search(n)
        .then((r) => alive && setResults(r), () => alive && setResults([]))
        .finally(() => alive && setBusy(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ paddingHorizontal: 16, gap: 6 }}>
        <TextField
          value={q}
          onChangeText={(v) => {
            setQ(v.replace(/\s/g, '').toLowerCase());
            if (v.trim().length < 2) setResults(null);
          }}
          placeholder={t('searchUsername')}
          autoCapitalize="none"
          autoCorrect={false}
          left={<Text variant="bodyStrong" tone="muted">@</Text>}
          right={busy ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
        />
        {results === null ? (
          <Text variant="tiny" tone="muted">
            {t('searchUsernameHint')}
          </Text>
        ) : null}
      </View>
      {results && results.length === 0 && !busy ? <StateView state="empty" title={t('noUserFound')} /> : null}
      {results?.map((p) => (
        <PersonRow
          key={p.id}
          id={p.id}
          name={p.displayName}
          sub={[at(p.username), p.mutualFriends ? t('mutualFriends', { n: p.mutualFriends }) : ''].filter(Boolean).join(' · ')}
          right={
            <RelationButton
              p={p}
              onChange={(next) => {
                setResults((r) => r?.map((x) => (x.id === next.id ? next : x)) ?? null);
                onChanged();
              }}
            />
          }
        />
      ))}
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
        {(
          [
            { icon: 'qr-code-outline', title: t('myQr'), body: t('myQrBody'), mode: 'mine', color: c.primaryLight },
            { icon: 'scan-outline', title: t('scanQr'), body: t('scanQrBody'), mode: 'scan', color: c.online },
          ] as const
        ).map((x) => (
          <Pressable
            key={x.mode}
            onPress={() => router.push({ pathname: '/friends/qr', params: { mode: x.mode } })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.qrCard, { backgroundColor: pressed ? c.bar : c.surface, borderColor: c.divider }]}>
            <View style={[styles.qrIcon, { backgroundColor: `${x.color}22` }]}>
              <Icon name={x.icon} size={26} color={x.color} />
            </View>
            <Text variant="bodyStrong">{x.title}</Text>
            <Text variant="small" tone="muted">
              {x.body}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Amis : liste (amis proches, flammes), demandes, ajout par nom d'utilisateur ou QR code. */
export function FriendsScreen() {
  const c = useTheme();
  useLang();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab ?? 'friends');
  const [version, setVersion] = useState(0);
  const counts = useAsync(() => repos.friends.requests(), version);
  const pending = counts.data?.incoming.length ?? 0;
  const bump = () => setVersion((v) => v + 1);

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'friends', label: t('friendsTab') },
    { id: 'requests', label: t('requestsTab'), badge: pending },
    { id: 'add', label: t('addTab') },
  ];
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <Text variant="title" style={{ flex: 1, fontSize: 26 }}>
          {t('friends')}
        </Text>
        <Pressable
          onPress={() => router.push('/flames')}
          accessibilityRole="button"
          accessibilityLabel={t('myFlames')}
          style={[styles.flameBtn, { backgroundColor: `${c.flame}22` }]}>
          <Icon name="flame" size={20} color={c.flame} />
        </Pressable>
      </View>
      <View style={[styles.tabs, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="tablist">
        {tabs.map((x) => {
          const on = tab === x.id;
          return (
            <Pressable
              key={x.id}
              onPress={() => setTab(x.id)}
              accessibilityRole="tab"
              aria-selected={on}
              style={[styles.tab, on && { backgroundColor: c.primary }]}>
              <Text variant="small" style={{ color: on ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
                {x.label}
              </Text>
              {x.badge ? (
                <View style={[styles.badge, { backgroundColor: on ? '#ffffff33' : c.alert }]}>
                  <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 }}>{x.badge}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 40, gap: 4 }} keyboardShouldPersistTaps="handled">
        {tab === 'friends' ? <FriendsTab key={version} onChanged={bump} /> : null}
        {tab === 'requests' ? <RequestsTab onChanged={bump} /> : null}
        {tab === 'add' ? <AddTab onChanged={bump} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  flameBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderRadius: radius.button, borderWidth: 1, padding: 4 },
  tab: { flex: 1, flexDirection: 'row', gap: 6, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 68 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  small: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 36, borderRadius: radius.pill, borderWidth: 1 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 10, padding: 10, borderRadius: 12, borderWidth: 1 },
  qrCard: { flex: 1, gap: 6, padding: 14, borderRadius: radius.card, borderWidth: 1 },
  qrIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
