import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { mediaSrc } from '@/core/config';
import { errorMessage, showError } from '@/core/errors';
import { useMe } from '@/core/me';
import { confirm, toast } from '@/core/toast';
import { fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { can, clubsApi, ROLE_LABEL, ROLE_RANK, type ChannelKind, type ClubDetail, type ClubRole } from '@/data/clubs';
import { social } from '@/data/social';
import { Chips, Face, RoundButton, SectionHeader } from '@/features/ochatly/kit';
import { PostCard } from '@/features/social/PostCard';
import { usePaged } from '@/features/social/usePaged';
import { ClubLogo } from './ClubLogo';

type Tab = 'rooms' | 'posts' | 'events' | 'members';

const CHANNEL_ICON: Record<ChannelKind, GlyphName> = { TEXT: 'chats', ANNOUNCEMENTS: 'flag', VOICE: 'mic' };

function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { backgroundColor: c.bg2, borderColor: c.border }]}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 20 }}>{title}</Text>
        {children}
      </View>
    </Modal>
  );
}

function Field(props: React.ComponentProps<typeof TextInput>) {
  const c = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.textMuted}
      {...props}
      style={[styles.field, { color: c.text, borderColor: c.border, backgroundColor: c.surface }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), props.style]}
    />
  );
}

function PrimaryButton({ label, onPress, busy, danger }: { label: string; onPress: () => void; busy?: boolean; danger?: boolean }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [styles.primary, { backgroundColor: danger ? c.alert : c.primary, opacity: busy ? 0.6 : pressed ? 0.85 : 1 }]}>
      <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

/** Page d'un club : bannière, salons (texte, annonces, vocal), publications, événements, membres et rôles. */
export function ClubScreen() {
  const c = useTheme();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => clubsApi.detail(id), id);
  const club = data.data;
  const [tab, setTab] = useState<Tab>('rooms');
  const [sheet, setSheet] = useState<null | 'channel' | 'event' | 'invite' | 'menu'>(null);

  if (data.status === 'loading' && !club) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <Mascot size={96} mood="idle" label="Chargement" />
      </View>
    );
  }
  if (!club) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg, gap: 12 }]}>
        <Mascot size={110} mood="sad" />
        <Text style={{ color: c.textSecondary }}>Ce club est introuvable ou privé.</Text>
        <Text onPress={() => (router.canGoBack() ? router.back() : router.replace('/clubs'))} style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>
          Retour
        </Text>
      </View>
    );
  }
  const role = club.myRole;
  const reload = data.refresh;

  const join = async () => {
    try {
      await clubsApi.join(club.id);
      toast(`Bienvenue dans ${club.name} !`);
      reload();
    } catch (e) {
      showError(e);
    }
  };
  const leave = async () => {
    if (!(await confirm(`Quitter ${club.name} ?`, 'Quitter'))) return;
    try {
      await clubsApi.leave(club.id);
      reload();
    } catch (e) {
      showError(e);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View style={styles.banner}>
          {club.bannerUrl ? (
            <Image source={{ uri: mediaSrc(club.bannerUrl)! }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <LinearGradient colors={['#5B2FB0', '#221D30', '#0D0A17']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient colors={['transparent', c.bg]} style={[StyleSheet.absoluteFill, { top: '40%' }]} />
          <View style={styles.bannerBar}>
            <RoundButton icon="back" label="Retour" size={46} onPress={() => (router.canGoBack() ? router.back() : router.replace('/clubs'))} />
            <View style={{ flex: 1 }} />
            <RoundButton icon="more" label="Options du club" size={46} onPress={() => setSheet('menu')} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 20, marginTop: -54, gap: 12 }}>
          <View style={[styles.logoRing, { borderColor: c.bg }]}>
            <ClubLogo uri={club.logoUrl} size={96} official={club.isOfficial} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ fontFamily: fonts.extrabold, fontSize: 28 }}>{club.name}</Text>
            {club.isOfficial ? (
              <View style={[styles.pill, { backgroundColor: `${c.primary}33`, borderColor: c.primary }]}>
                <Glyph name="check" size={12} color="#fff" weight={3} />
                <Text style={{ fontSize: 13, color: '#fff' }}>Officiel</Text>
              </View>
            ) : null}
            {club.visibility === 'PRIVATE' ? (
              <View style={[styles.pill, { borderColor: c.border }]}>
                <Glyph name="lock" size={13} color={c.textSecondary} />
                <Text style={{ fontSize: 13, color: c.textSecondary }}>Privé</Text>
              </View>
            ) : null}
          </View>
          <Text style={{ color: c.textSecondary }}>
            {club.memberCount.toLocaleString('fr-FR')} membres · créé par {club.owner.displayName}
            {role ? ` · ${ROLE_LABEL[role]}` : ''}
          </Text>
          {club.description ? <Text style={{ fontSize: 16, lineHeight: 23 }}>{club.description}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!role ? (
              <PrimaryButton label={club.invited ? 'Accepter l’invitation' : 'Rejoindre'} onPress={() => void join()} />
            ) : (
              <>
                {can(role, 1) ? <PrimaryButton label="Inviter" onPress={() => setSheet('invite')} /> : null}
                <Pressable
                  onPress={() => router.push({ pathname: '/post/new', params: { clubId: club.id, clubName: club.name } })}
                  accessibilityRole="button"
                  style={[styles.secondary, { borderColor: c.border }]}>
                  <Text style={{ fontFamily: fonts.semibold }}>Publier</Text>
                </Pressable>
              </>
            )}
          </View>
          {role ? (
            <Chips<Tab>
              stretch
              items={[
                { key: 'rooms', label: 'Salons' },
                { key: 'posts', label: 'Posts' },
                { key: 'events', label: 'Agenda' },
                { key: 'members', label: 'Membres' },
              ]}
              value={tab}
              onChange={setTab}
            />
          ) : (
            <Chips<Tab>
              stretch
              items={[
                { key: 'posts', label: 'Publications' },
                { key: 'events', label: 'Agenda' },
              ]}
              value={tab === 'rooms' || tab === 'members' ? 'posts' : tab}
              onChange={setTab}
            />
          )}
          {role && tab === 'rooms' ? <Rooms club={club} onAdd={() => setSheet('channel')} /> : null}
          {tab === 'posts' || (!role && (tab === 'rooms' || tab === 'members')) ? <ClubPosts clubId={club.id} /> : null}
          {tab === 'events' ? <Events club={club} onAdd={() => setSheet('event')} onChanged={reload} /> : null}
          {role && tab === 'members' ? <Members club={club} myId={me?.id ?? ''} onChanged={reload} /> : null}
        </View>
      </ScrollView>

      <ChannelSheet visible={sheet === 'channel'} clubId={club.id} onClose={() => setSheet(null)} onDone={reload} />
      <EventSheet visible={sheet === 'event'} clubId={club.id} onClose={() => setSheet(null)} onDone={reload} />
      <InviteSheet visible={sheet === 'invite'} clubId={club.id} onClose={() => setSheet(null)} />
      <Sheet visible={sheet === 'menu'} onClose={() => setSheet(null)} title={club.name}>
        <MenuRow
          icon="share"
          label="Partager le club"
          onPress={() => {
            setSheet(null);
            const url = Platform.OS === 'web' ? `${window.location.origin}/club/${club.id}` : `/club/${club.id}`;
            const nav = globalThis.navigator as Navigator | undefined;
            if (nav?.share) void nav.share({ title: club.name, url }).catch(() => {});
            else if (nav?.clipboard) void nav.clipboard.writeText(url).then(() => toast('Lien copié'));
          }}
        />
        {role && role !== 'OWNER' ? <MenuRow icon="back" label="Quitter le club" onPress={() => (setSheet(null), void leave())} /> : null}
        {role !== 'OWNER' ? (
          <MenuRow
            icon="flag"
            label="Signaler le club"
            danger
            onPress={() => {
              setSheet(null);
              void social.report('CLUB', club.id).then(() => toast('Merci, le club a été signalé'), showError);
            }}
          />
        ) : null}
        {role === 'OWNER' ? (
          <MenuRow
            icon="trash"
            label="Supprimer le club"
            danger
            onPress={() => {
              setSheet(null);
              void confirm(`Supprimer définitivement ${club.name} et tous ses salons ?`, 'Supprimer').then(async (ok) => {
                if (!ok) return;
                try {
                  await clubsApi.remove(club.id);
                  router.replace('/clubs');
                } catch (e) {
                  showError(e);
                }
              });
            }}
          />
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

function MenuRow({ icon, label, onPress, danger }: { icon: GlyphName; label: string; onPress: () => void; danger?: boolean }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: c.surface }]}>
      <Glyph name={icon} size={22} color={danger ? c.alert : c.text} />
      <Text style={{ color: danger ? c.alert : c.text, fontSize: 16, fontFamily: fonts.medium }}>{label}</Text>
    </Pressable>
  );
}

function Rooms({ club, onAdd }: { club: ClubDetail; onAdd: () => void }) {
  const c = useTheme();
  const [voiceNote, setVoiceNote] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Salons" count={club.channels.length} action={can(club.myRole, 1) ? '+ Ajouter' : undefined} onAction={onAdd} />
      {club.channels.map((ch) => (
        <Pressable
          key={ch.id}
          onPress={() => {
            if (ch.conversationId) router.push({ pathname: '/chat/[id]', params: { id: ch.conversationId } });
            else setVoiceNote(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Salon ${ch.name}`}
          style={({ pressed }) => [styles.room, { backgroundColor: pressed ? c.surface : c.bg2, borderColor: c.border }]}>
          <View style={[styles.roomIcon, { backgroundColor: ch.kind === 'ANNOUNCEMENTS' ? '#3B2466' : c.surface }]}>
            <Glyph name={CHANNEL_ICON[ch.kind]} size={22} color={ch.kind === 'VOICE' ? c.primaryLight : '#fff'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 17 }}>{ch.kind === 'VOICE' ? ch.name : `# ${ch.name}`}</Text>
            <Text style={{ color: c.textSecondary, fontSize: 13 }}>
              {ch.kind === 'ANNOUNCEMENTS' ? 'Annonces · modérateurs et admins' : ch.kind === 'VOICE' ? 'Salon vocal' : 'Discussion ouverte à tous les membres'}
            </Text>
          </View>
          <Glyph name="chevron" size={20} color={c.textSecondary} />
        </Pressable>
      ))}
      {voiceNote ? (
        <Pressable onPress={() => setVoiceNote(false)} style={[styles.note, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityLiveRegion="polite">
          <Glyph name="mic" size={18} color={c.primaryLight} />
          <Text style={{ flex: 1, color: c.textSecondary, fontSize: 14 }}>
            Les salons vocaux arrivent avec le serveur temps réel et les appels : ils ne sont pas encore disponibles dans cette version.
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ClubPosts({ clubId }: { clubId: string }) {
  const c = useTheme();
  const feed = usePaged((cursor) => social.clubPosts(clubId, cursor), clubId);
  return (
    <View style={{ gap: 4 }}>
      {feed.status === 'loading' ? <Text style={{ color: c.textSecondary }}>Chargement…</Text> : null}
      {feed.status === 'ready' && feed.items.length === 0 ? <Text style={{ color: c.textSecondary, paddingVertical: 10 }}>Aucune publication dans ce club pour le moment.</Text> : null}
      {feed.items.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      {feed.hasMore ? (
        <Text onPress={() => void feed.more()} style={{ color: c.primaryLight, textAlign: 'center', padding: 12, fontFamily: fonts.semibold }}>
          Voir plus
        </Text>
      ) : null}
    </View>
  );
}

function Events({ club, onAdd, onChanged }: { club: ClubDetail; onAdd: () => void; onChanged: () => void }) {
  const c = useTheme();
  const manage = can(club.myRole, 2);
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Événements à venir" count={club.events.length} action={manage ? '+ Créer' : undefined} onAction={onAdd} />
      {club.events.length === 0 ? <Text style={{ color: c.textSecondary }}>Aucun événement prévu.</Text> : null}
      {club.events.map((e) => {
        const d = new Date(e.startsAt);
        return (
          <View key={e.id} style={[styles.room, { backgroundColor: c.bg2, borderColor: c.border, alignItems: 'flex-start' }]}>
            <View style={[styles.date, { backgroundColor: '#3B2466' }]}>
              <Text style={{ color: c.primaryLighter, fontSize: 12, fontFamily: fonts.semibold, textTransform: 'uppercase' }}>{d.toLocaleDateString('fr-FR', { month: 'short' })}</Text>
              <Text style={{ color: '#fff', fontSize: 22, fontFamily: fonts.bold }}>{d.getDate()}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 17 }}>{e.title}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 14 }}>
                {d.toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}
                {e.location ? ` · ${e.location}` : ''}
              </Text>
              {e.description ? <Text style={{ fontSize: 15 }}>{e.description}</Text> : null}
            </View>
            {manage ? (
              <Pressable
                onPress={() =>
                  void confirm(`Supprimer « ${e.title} » ?`, 'Supprimer').then(async (ok) => {
                    if (ok) await clubsApi.removeEvent(club.id, e.id).then(onChanged, showError);
                  })
                }
                hitSlop={8}
                accessibilityLabel={`Supprimer ${e.title}`}>
                <Glyph name="trash" size={20} color={c.textMuted} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function Members({ club, myId, onChanged }: { club: ClubDetail; myId: string; onChanged: () => void }) {
  const c = useTheme();
  const list = useAsync(() => clubsApi.members(club.id), club.id);
  const [target, setTarget] = useState<{ user: { id: string; displayName: string }; role: ClubRole } | null>(null);
  const mine = club.myRole!;
  const manageable = (r: ClubRole, uid: string) => uid !== myId && ROLE_RANK[r] > ROLE_RANK[mine] && ROLE_RANK[mine] <= 2;
  const refresh = () => {
    list.refresh();
    onChanged();
  };
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader title="Membres" count={club.memberCount} />
      {(list.data ?? []).map((m) => (
        <Pressable
          key={m.user.id}
          onPress={() => router.push({ pathname: '/u/[id]', params: { id: m.user.id } })}
          onLongPress={() => manageable(m.role, m.user.id) && setTarget(m)}
          style={styles.memberRow}
          accessibilityRole="button">
          <Face name={m.user.displayName} seed={m.user.id} uri={m.user.avatarUrl} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{m.user.displayName}</Text>
            {m.user.username ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>@{m.user.username}</Text> : null}
          </View>
          {m.role !== 'MEMBER' ? (
            <View style={[styles.pill, { borderColor: c.primary, backgroundColor: `${c.primary}22` }]}>
              <Text style={{ fontSize: 12, color: c.primaryLighter, fontFamily: fonts.semibold }}>{ROLE_LABEL[m.role]}</Text>
            </View>
          ) : null}
          {manageable(m.role, m.user.id) ? (
            <Pressable onPress={() => setTarget(m)} hitSlop={8} accessibilityLabel={`Gérer ${m.user.displayName}`}>
              <Glyph name="more" size={22} color={c.textSecondary} />
            </Pressable>
          ) : null}
        </Pressable>
      ))}
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={target?.user.displayName ?? ''}>
        {target
          ? (['ADMIN', 'MODERATOR', 'MEMBER'] as ClubRole[])
              .filter((r) => r !== target.role && ROLE_RANK[r] > ROLE_RANK[mine] && can(mine, 1))
              .map((r) => (
                <MenuRow
                  key={r}
                  icon="settings"
                  label={`Rôle : ${ROLE_LABEL[r]}`}
                  onPress={() => {
                    const t = target;
                    setTarget(null);
                    void clubsApi.setRole(club.id, t.user.id, r).then(() => (toast('Rôle mis à jour'), refresh()), showError);
                  }}
                />
              ))
          : null}
        {target ? (
          <MenuRow
            icon="close"
            label="Exclure du club"
            danger
            onPress={() => {
              const t = target;
              setTarget(null);
              void confirm(`Exclure ${t.user.displayName} ?`, 'Exclure').then(async (ok) => {
                if (ok) await clubsApi.kick(club.id, t.user.id).then(refresh, showError);
              });
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

function ChannelSheet({ visible, clubId, onClose, onDone }: { visible: boolean; clubId: string; onClose: () => void; onDone: () => void }) {
  const c = useTheme();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChannelKind>('TEXT');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await clubsApi.addChannel(clubId, name.trim(), kind);
      setName('');
      onClose();
      onDone();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Nouveau salon">
      <Field value={name} onChangeText={setName} placeholder="Nom du salon" maxLength={40} autoFocus />
      <Chips<ChannelKind>
        items={[
          { key: 'TEXT', label: 'Texte' },
          { key: 'ANNOUNCEMENTS', label: 'Annonces' },
          { key: 'VOICE', label: 'Vocal' },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'VOICE' ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>Le salon apparaîtra ; l’audio en direct arrivera avec le serveur temps réel.</Text> : null}
      <PrimaryButton label="Créer le salon" onPress={() => void submit()} busy={busy} />
    </Sheet>
  );
}

function EventSheet({ visible, clubId, onClose, onDone }: { visible: boolean; clubId: string; onClose: () => void; onDone: () => void }) {
  const c = useTheme();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('18:00');
  const [location, setLocation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
    const h = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (!title.trim() || !m || !h) return setError('Indique un titre, une date (JJ/MM/AAAA) et une heure (HH:MM).');
    const at = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(h[1]), Number(h[2]));
    if (Number.isNaN(at.getTime())) return setError('Date invalide.');
    try {
      await clubsApi.addEvent(clubId, { title: title.trim(), startsAt: at.toISOString(), ...(location.trim() ? { location: location.trim() } : {}) });
      setTitle('');
      setDate('');
      onClose();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Nouvel événement">
      <Field value={title} onChangeText={setTitle} placeholder="Titre" maxLength={120} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field value={date} onChangeText={setDate} placeholder="JJ/MM/AAAA" style={{ flex: 1 }} keyboardType="numbers-and-punctuation" />
        <Field value={time} onChangeText={setTime} placeholder="HH:MM" style={{ width: 110 }} keyboardType="numbers-and-punctuation" />
      </View>
      <Field value={location} onChangeText={setLocation} placeholder="Lieu (facultatif)" maxLength={160} />
      {error ? <Text style={{ color: c.alert }}>{error}</Text> : null}
      <PrimaryButton label="Créer l’événement" onPress={() => void submit()} />
    </Sheet>
  );
}

function InviteSheet({ visible, clubId, onClose }: { visible: boolean; clubId: string; onClose: () => void }) {
  const c = useTheme();
  const friends = useAsync(() => (visible ? repos.friends.friends() : Promise.resolve([])), visible);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  return (
    <Sheet visible={visible} onClose={onClose} title="Inviter des amis">
      <ScrollView style={{ maxHeight: 380 }}>
        {(friends.data ?? []).length === 0 && friends.status !== 'loading' ? <Text style={{ color: c.textSecondary }}>Ajoute des amis pour pouvoir les inviter.</Text> : null}
        {(friends.data ?? []).map((f) => (
          <View key={f.id} style={styles.memberRow}>
            <Face name={f.displayName} seed={f.id} size={44} />
            <Text style={{ flex: 1, fontFamily: fonts.semibold }}>{f.displayName}</Text>
            <Pressable
              disabled={sent[f.id]}
              onPress={() =>
                void clubsApi.invite(clubId, f.id).then(
                  () => setSent((s) => ({ ...s, [f.id]: true })),
                  (e: unknown) => showError(e),
                )
              }
              accessibilityRole="button"
              style={[styles.inviteBtn, { backgroundColor: sent[f.id] ? c.surface : c.primary }]}>
              <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 14 }}>{sent[f.id] ? 'Invité' : 'Inviter'}</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { height: 190, overflow: 'hidden' },
  bannerBar: { flexDirection: 'row', padding: 14 },
  logoRing: { alignSelf: 'flex-start', borderWidth: 5, borderRadius: 60 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, borderWidth: 1 },
  primary: { height: 46, paddingHorizontal: 22, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  secondary: { height: 46, paddingHorizontal: 22, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  room: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1 },
  roomIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  date: { width: 56, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 1 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  inviteBtn: { paddingHorizontal: 16, height: 36, borderRadius: 18, justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 640, alignSelf: 'center', width: '100%', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, padding: 20, paddingBottom: 34, gap: 12 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14 },
  field: { height: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, fontFamily: fonts.regular },
});
