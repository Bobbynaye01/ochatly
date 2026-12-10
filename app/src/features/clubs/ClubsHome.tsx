import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { showError } from '@/core/errors';
import { toast } from '@/core/toast';
import { fonts, useTheme } from '@/core/theme';
import { clubsApi, type Club, type ClubInvite, type MyClub } from '@/data/clubs';
import { createMenu } from '@/features/ochatly/createMenu';
import { Badge, Chips, SearchField, SectionHeader, TopHeader } from '@/features/ochatly/kit';
import { listTime } from '@/features/ochatly/time';
import { ClubLogo } from './ClubLogo';

type Tab = 'mine' | 'discover' | 'invites';

const isNew = (c: Club) => Date.now() - new Date(c.createdAt).getTime() < 7 * 86400_000;
const fmt = (n: number) => n.toLocaleString('fr-FR');

function Tag({ icon, label, tone = 'muted' }: { icon?: 'lock' | 'check'; label: string; tone?: 'muted' | 'violet' }) {
  const c = useTheme();
  const violet = tone === 'violet';
  return (
    <View style={[styles.tag, { backgroundColor: violet ? `${c.primary}33` : c.surface, borderColor: violet ? c.primary : c.border }]}>
      {icon === 'lock' ? <Glyph name="lock" size={14} color={c.textSecondary} /> : null}
      {icon === 'check' ? (
        <View style={[styles.checkDot, { backgroundColor: c.primary }]}>
          <Glyph name="check" size={10} color="#fff" weight={3} />
        </View>
      ) : null}
      <Text style={{ color: violet ? '#fff' : c.textSecondary, fontSize: 13, fontFamily: fonts.medium }}>{label}</Text>
    </View>
  );
}

function Members({ n }: { n: number }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Glyph name="clubs" size={18} color={c.textSecondary} />
      <Text style={{ color: c.textSecondary, fontSize: 15 }}>{fmt(n)} membres</Text>
    </View>
  );
}

function MyClubRow({ club }: { club: MyClub }) {
  const c = useTheme();
  const unread = club.unread > 0;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${club.name}, ${club.memberCount} membres${unread ? `, ${club.unread} non lus` : ''}`}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.surface : c.bg2, borderColor: c.border }]}>
      {unread ? <View style={[styles.unreadDot, { backgroundColor: c.primary }]} /> : null}
      <ClubLogo uri={club.logoUrl} size={64} official={club.isOfficial} />
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <Text numberOfLines={1} style={styles.name}>
          {club.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Members n={club.memberCount} />
          {club.visibility === 'PRIVATE' ? <Tag icon="lock" label="Privé" /> : isNew(club) ? <Tag label="Nouveau" tone="violet" /> : null}
          {club.isOfficial ? <Tag icon="check" label="Officiel" tone="violet" /> : null}
        </View>
        <Text numberOfLines={1} style={{ color: unread ? c.text : c.textSecondary, fontSize: 15 }}>
          {club.lastMessage ? `${club.lastMessage.senderName} : ${club.lastMessage.text}` : (club.description ?? 'Aucun message pour le moment')}
        </Text>
      </View>
      <View style={{ alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingTop: 2 }}>
        {club.lastMessage ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>{listTime(club.lastMessage.at)}</Text> : null}
        {unread ? <Badge n={club.unread} /> : null}
      </View>
      <Glyph name="chevron" size={22} color={c.textSecondary} />
    </Pressable>
  );
}

function DiscoverRow({ club, onJoined }: { club: Club; onJoined: () => void }) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    try {
      await clubsApi.join(club.id);
      toast(`Bienvenue dans ${club.name} !`);
      onJoined();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.surface : c.bg2, borderColor: c.border }]}>
      <ClubLogo uri={club.logoUrl} size={80} official={club.isOfficial} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text numberOfLines={1} style={styles.name}>
          {club.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Members n={club.memberCount} />
          {club.isOfficial ? <Tag icon="check" label="Officiel" tone="violet" /> : isNew(club) ? <Tag label="Nouveau" tone="violet" /> : null}
        </View>
        {club.description ? (
          <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 15 }}>
            {club.description}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={() => void join()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={`Rejoindre ${club.name}`}
        style={({ pressed }) => [styles.join, { borderColor: c.primary, backgroundColor: pressed ? `${c.primary}55` : `${c.primary}26`, opacity: busy ? 0.6 : 1 }]}>
        <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 16 }}>Rejoindre</Text>
      </Pressable>
    </Pressable>
  );
}

function InviteRow({ inv, onDone }: { inv: ClubInvite; onDone: () => void }) {
  const c = useTheme();
  const act = async (accept: boolean) => {
    try {
      if (accept) {
        await clubsApi.join(inv.club.id);
        toast(`Bienvenue dans ${inv.club.name} !`);
      } else await clubsApi.decline(inv.id);
      onDone();
    } catch (e) {
      showError(e);
    }
  };
  return (
    <View style={[styles.card, { backgroundColor: c.bg2, borderColor: c.border, alignItems: 'flex-start' }]}>
      <ClubLogo uri={inv.club.logoUrl} size={64} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.name}>{inv.club.name}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 14 }}>
          {inv.inviter.displayName} t’invite · {fmt(inv.club.memberCount)} membres
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <Pressable onPress={() => void act(true)} style={[styles.join, { backgroundColor: c.primary, borderColor: c.primary }]} accessibilityRole="button">
            <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Accepter</Text>
          </Pressable>
          <Pressable onPress={() => void act(false)} style={[styles.join, { borderColor: c.border }]} accessibilityRole="button">
            <Text style={{ color: c.textSecondary, fontFamily: fonts.semibold }}>Refuser</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** Onglet Clubs (maquette 05) : Mes clubs, Découvrir, Invitations, recherche. */
export function ClubsHome() {
  const c = useTheme();
  const [tab, setTab] = useState<Tab>('mine');
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const data = useAsync(() => Promise.all([clubsApi.mine(), clubsApi.discover(), clubsApi.invitations()]));
  const [mine = [], discover = [], invites = []] = data.data ?? [];
  const { refresh } = data;
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      refresh();
    }, [refresh]),
  );
  const search = useAsync(() => (q.trim().length >= 2 ? clubsApi.discover(q.trim()) : Promise.resolve(null)), q);
  const term = q.trim().toLowerCase();
  const mineShown = useMemo(() => (term ? mine.filter((m) => m.name.toLowerCase().includes(term)) : mine), [mine, term]);
  const discoverShown = term.length >= 2 ? (search.data ?? []) : discover;

  const mineSection = (limit?: number) => (
    <>
      <SectionHeader title="Mes clubs" count={mineShown.length} action={limit && mineShown.length > limit ? 'Tout afficher' : undefined} onAction={() => setTab('mine')} />
      {mineShown.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
          <Mascot size={96} mood="invite" />
          <Text style={{ color: c.textSecondary, textAlign: 'center' }}>{term ? 'Aucun de tes clubs ne correspond.' : 'Tu n’as pas encore de club. Rejoins-en un ou crée le tien !'}</Text>
          {!term ? (
            <Pressable onPress={() => router.push('/club/new')} style={[styles.join, { backgroundColor: c.primary, borderColor: c.primary, marginTop: 4 }]} accessibilityRole="button">
              <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Créer un club</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        mineShown.slice(0, limit).map((club) => <MyClubRow key={club.id} club={club} />)
      )}
    </>
  );
  const discoverSection = (limit?: number) => (
    <>
      <SectionHeader title="Découvrir des clubs" action={limit && discoverShown.length > limit ? 'Tout afficher' : undefined} onAction={() => setTab('discover')} />
      {discoverShown.length === 0 ? (
        <Text style={{ color: c.textSecondary, paddingVertical: 8 }}>{term ? 'Aucun club public ne correspond.' : 'Tu es déjà dans tous les clubs publics !'}</Text>
      ) : (
        discoverShown.slice(0, limit).map((club) => <DiscoverRow key={club.id} club={club} onJoined={refresh} />)
      )}
    </>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 32, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.primary}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.resolve(refresh()).finally(() => setRefreshing(false));
            }}
          />
        }>
        <TopHeader onPlus={createMenu.open} />
        <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 }}>Clubs</Text>
            <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>Rejoins des communautés, échange et partage autour de tes passions.</Text>
          </View>
          <SearchField value={q} onChange={setQ} placeholder="Rechercher un club…" />
          <Chips<Tab>
            stretch
            items={[
              { key: 'mine', label: 'Mes clubs' },
              { key: 'discover', label: 'Découvrir' },
              { key: 'invites', label: 'Invitations', badge: invites.length || undefined },
            ]}
            value={tab}
            onChange={setTab}
          />
          {data.status === 'loading' ? (
            <View style={{ alignItems: 'center', paddingTop: 20 }}>
              <Mascot size={90} mood="idle" label="Chargement" />
            </View>
          ) : data.status === 'error' ? (
            <View style={{ alignItems: 'center', gap: 10, paddingTop: 20 }}>
              <Mascot size={100} mood="sad" />
              <Text style={{ color: c.textSecondary }}>Impossible de charger les clubs.</Text>
              <Text onPress={refresh} style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>
                Réessayer
              </Text>
            </View>
          ) : tab === 'mine' ? (
            <View style={{ gap: 12 }}>
              {mineSection()}
              <View style={{ height: 6 }} />
              {discoverSection(2)}
            </View>
          ) : tab === 'discover' ? (
            <View style={{ gap: 12 }}>{discoverSection()}</View>
          ) : (
            <View style={{ gap: 12 }}>
              <SectionHeader title="Invitations" count={invites.length} />
              {invites.length === 0 ? (
                <Text style={{ color: c.textSecondary }}>Aucune invitation en attente.</Text>
              ) : (
                invites.map((inv) => <InviteRow key={inv.id} inv={inv} onDone={refresh} />)
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, paddingLeft: 18, borderRadius: 22, borderWidth: 1 },
  unreadDot: { position: 'absolute', left: 6, top: '50%', width: 9, height: 9, borderRadius: 5 },
  name: { fontFamily: fonts.bold, fontSize: 18, flexShrink: 1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, borderWidth: 1 },
  checkDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  join: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 22, borderWidth: 1.5, alignItems: 'center' },
});
