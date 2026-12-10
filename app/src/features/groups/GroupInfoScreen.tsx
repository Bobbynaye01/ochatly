import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { useSession } from '@/core/session';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { GroupMember } from '@/data/models';
import { FriendPicker } from './FriendPicker';

/** Choix multiples : feuille d'actions sur téléphone, confirm() en aperçu web. */
function choose(title: string, options: { text: string; destructive?: boolean; onPress: () => void }[]) {
  if (Platform.OS === 'web') {
    const labels = options.map((o, i) => `${i + 1}. ${o.text}`).join('\n');
    const answer = globalThis.prompt?.(`${title}\n${labels}`, '1');
    const i = Number(answer) - 1;
    if (options[i]) options[i].onPress();
    return;
  }
  Alert.alert(title, undefined, [
    ...options.map((o) => ({ text: o.text, style: o.destructive ? ('destructive' as const) : undefined, onPress: o.onPress })),
    { text: t('cancel'), style: 'cancel' as const },
  ]);
}

function Row({ icon, label, color, onPress, right }: { icon: IconName; label: string; color?: string; onPress: () => void; right?: React.ReactNode }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { backgroundColor: c.bar }]}>
      <Icon name={icon} size={22} color={color ?? c.textSecondary} />
      <Text variant="bodyStrong" style={{ flex: 1, color: color ?? c.text }}>
        {label}
      </Text>
      {right}
    </Pressable>
  );
}

export function GroupInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  useLang();
  const me = useSession((s) => s.user);
  const [version, setVersion] = useState(0);
  const info = useAsync(() => repos.groups.info(id), version);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState<string[]>([]);
  const friends = useAsync(() => (adding ? repos.friends.friends() : Promise.resolve([])), adding);
  const reload = () => setVersion((v) => v + 1);
  const run = (p: Promise<void>) => void p.then(reload, showError);

  if (info.status === 'loading') return <StateView state="loading" />;
  if (info.status === 'error') return <StateView state="error" error={info.error} onRetry={info.reload} />;
  const g = info.data!;
  const admin = g.myRole === 'admin';

  const memberActions = (m: GroupMember) => {
    if (!admin || m.isMe) return;
    choose(m.displayName, [
      m.role === 'admin'
        ? { text: t('removeAdmin'), onPress: () => run(repos.groups.setRole(id, m.id, 'member')) }
        : { text: t('makeAdmin'), onPress: () => run(repos.groups.setRole(id, m.id, 'admin')) },
      { text: t('removeFromGroup'), destructive: true, onPress: () => run(repos.groups.removeMember(id, m.id)) },
    ]);
  };
  const mute = () =>
    g.mutedUntil
      ? run(repos.groups.setMuted(id, null))
      : choose(t('muteNotifications'), [
          { text: t('mute8h'), onPress: () => run(repos.groups.setMuted(id, new Date(Date.now() + 8 * 3600_000).toISOString())) },
          { text: t('muteWeek'), onPress: () => run(repos.groups.setMuted(id, new Date(Date.now() + 7 * 86400_000).toISOString())) },
          { text: t('muteAlways'), onPress: () => run(repos.groups.setMuted(id, 'always')) },
        ]);
  const leave = () => {
    const go = () => void repos.groups.leave(id).then(() => router.dismissTo('/'), showError);
    if (Platform.OS === 'web') return globalThis.confirm?.(t('leaveConfirm', { name: g.title })) && go();
    Alert.alert(t('leaveConfirm', { name: g.title }), undefined, [
      { text: t('cancel'), style: 'cancel' },
      { text: t('leaveGroup'), style: 'destructive', onPress: go },
    ]);
  };
  const changePhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (!res.canceled && res.assets[0]) run(repos.groups.setPhoto(id, res.assets[0].uri));
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <Text variant="heading">{t('groupInfo')}</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.hero}>
          <Pressable onPress={admin ? () => void changePhoto() : undefined} disabled={!admin} accessibilityLabel={t('changePhoto')}>
            {g.photoUrl ? (
              <Image source={{ uri: g.photoUrl }} style={styles.photo} contentFit="cover" />
            ) : (
              <Avatar name={g.title} seed={id} size={96} shape="square" />
            )}
          </Pressable>
          {renaming !== null ? (
            <View style={{ alignSelf: 'stretch', gap: 10 }}>
              <TextField value={renaming} onChangeText={setRenaming} autoFocus maxLength={60} />
              <Button
                title={t('save')}
                disabled={!renaming.trim()}
                onPress={() => {
                  run(repos.groups.rename(id, renaming.trim()));
                  setRenaming(null);
                }}
              />
            </View>
          ) : (
            <Pressable onPress={admin ? () => setRenaming(g.title) : undefined} disabled={!admin} style={styles.titleRow} accessibilityLabel={admin ? t('rename') : undefined}>
              <Text variant="title" style={{ fontSize: 24, textAlign: 'center' }}>
                {g.title}
              </Text>
              {admin ? <Icon name="pencil-outline" size={18} color={c.textMuted} /> : null}
            </Pressable>
          )}
          <Text tone="muted">{t('createdBy', { n: g.members.length })}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider }]}>
          <Row
            icon={g.mutedUntil ? 'notifications-off-outline' : 'notifications-outline'}
            label={g.mutedUntil ? t('unmute') : t('muteNotifications')}
            onPress={mute}
            right={g.mutedUntil ? <Text variant="tiny" tone="muted">{t('muted')}</Text> : null}
          />
        </View>

        <Text variant="tiny" tone="muted" style={styles.section}>
          {t('createdBy', { n: g.members.length })}
        </Text>
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider }]}>
          {admin ? <Row icon="person-add-outline" label={t('addMembers')} color={c.primaryLight} onPress={() => (setToAdd([]), setAdding(true))} /> : null}
          {g.members.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => memberActions(m)}
              disabled={!admin || m.isMe}
              accessibilityRole={admin && !m.isMe ? 'button' : undefined}
              style={({ pressed }) => [styles.member, pressed && { backgroundColor: c.bar }]}>
              <Avatar
                name={m.isMe ? (me?.displayName ?? m.displayName) : m.displayName}
                seed={m.isMe ? (me?.id ?? m.id) : m.id}
                uri={m.isMe ? me?.avatarUrl : undefined}
                size={44}
                online={m.online}
              />
              <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                {m.isMe ? t('you') : m.displayName}
              </Text>
              {m.role === 'admin' ? (
                <View style={[styles.badge, { backgroundColor: `${c.primary}26` }]}>
                  <Text style={{ color: c.primaryLighter, fontFamily: fonts.bold, fontSize: 11 }}>{t('admin')}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider, marginTop: 16 }]}>
          <Row icon="exit-outline" label={t('leaveGroup')} color={c.alert} onPress={leave} />
        </View>
      </ScrollView>

      <Modal visible={adding} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAdding(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={styles.sheetHeader}>
            <Text variant="heading">{t('addMembers')}</Text>
            <Pressable onPress={() => setAdding(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Icon name="close" size={26} color={c.text} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {friends.status === 'loading' ? (
              <StateView state="loading" />
            ) : (
              <FriendPicker
                friends={friends.data ?? []}
                exclude={g.members.map((m) => m.id)}
                selected={toAdd}
                onToggle={(uid) => setToAdd((s) => (s.includes(uid) ? s.filter((x) => x !== uid) : [...s, uid]))}
              />
            )}
          </ScrollView>
          <View style={{ padding: 16 }}>
            <Button
              title={`${t('addMembers')}${toAdd.length ? ` (${toAdd.length})` : ''}`}
              disabled={!toAdd.length}
              onPress={() => {
                setAdding(false);
                run(repos.groups.addMembers(id, toAdd));
              }}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 6 },
  hero: { alignItems: 'center', gap: 8, padding: 20 },
  photo: { width: 96, height: 96, borderRadius: radius.avatarGroup * 1.8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { marginHorizontal: 16, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 56 },
  section: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 62 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20 },
});
