import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { session } from '@/core/session';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { User } from '@/data/models';

const USERNAME_RE = /^[a-z0-9._]{3,20}$/;
const STATUS_KEYS = ['st_available', 'st_studying', 'st_working', 'st_busy', 'st_travel'] as const;

function Form({ user }: { user: User }) {
  const c = useTheme();
  const [photo, setPhoto] = useState(user.avatarUrl);
  const [displayName, setName] = useState(user.displayName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? '');
  const [status, setStatus] = useState(user.status ?? '');
  const [check, setCheck] = useState<'ok' | 'checking' | 'taken' | 'invalid'>('ok');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (username === user.username || !USERNAME_RE.test(username)) return;
    let alive = true;
    const timer = setTimeout(() => {
      repos.profile.isUsernameAvailable(username).then((ok) => alive && setCheck(ok ? 'ok' : 'taken'), () => alive && setCheck('ok'));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [username, user.username]);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  };
  const save = async () => {
    setSaving(true);
    try {
      const next = await repos.profile.saveProfile({
        displayName: displayName.trim(),
        username,
        bio: bio.trim() || null,
        avatarUri: photo,
        status: status.trim() || null,
      });
      session.profileSaved(next);
      router.back();
    } finally {
      setSaving(false);
    }
  };
  const valid = displayName.trim().length >= 2 && check === 'ok';
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => void pick()} accessibilityRole="button" accessibilityLabel={t('changePhoto')} style={{ alignSelf: 'center' }}>
          {photo ? <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" /> : <Avatar name={displayName || '?'} seed={user.id} size={112} />}
          <View style={[styles.cam, { backgroundColor: c.primary, borderColor: c.bg }, blueShadow(0.6)]}>
            <Icon name="camera-outline" size={18} color="#fff" />
          </View>
        </Pressable>
        <TextField label={t('displayName')} value={displayName} onChangeText={setName} maxLength={60} />
        <View style={{ gap: 6 }}>
          <TextField
            label={t('username')}
            value={username}
            onChangeText={(v) => {
              const n = v.toLowerCase().replace(/\s/g, '');
              setUsername(n);
              setCheck(n === user.username ? 'ok' : USERNAME_RE.test(n) ? 'checking' : 'invalid');
            }}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            error={check === 'taken' || check === 'invalid'}
            left={<Text variant="bodyStrong" tone="muted">@</Text>}
            right={check === 'checking' ? <ActivityIndicator size="small" color={c.textMuted} /> : check === 'ok' ? <Icon name="checkmark-circle" size={22} color={c.online} /> : null}
          />
          {check === 'taken' || check === 'invalid' ? (
            <Text variant="small" tone="alert">
              {check === 'taken' ? t('usernameTaken') : t('usernameInvalid')}
            </Text>
          ) : null}
        </View>
        <View style={{ gap: 8 }}>
          <TextField label={t('status')} labelHint={`(${t('optional')})`} value={status} onChangeText={setStatus} placeholder={t('statusPlaceholder')} maxLength={40} />
          <View style={styles.chips}>
            {STATUS_KEYS.map((k) => {
              const label = t(k);
              const on = status === label;
              return (
                <Pressable
                  key={k}
                  onPress={() => setStatus(on ? '' : label)}
                  accessibilityRole="radio"
                  aria-checked={on}
                  style={[styles.chip, { backgroundColor: on ? `${c.online}22` : c.surface, borderColor: on ? c.online : c.border }]}>
                  <Text variant="small" style={{ color: on ? c.online : c.textSecondary, fontFamily: fonts.semibold }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <TextField label={t('bio')} labelHint={`(${t('optional')})`} value={bio} onChangeText={setBio} placeholder={t('bioPlaceholder')} multiline maxLength={150} style={{ minHeight: 72, textAlignVertical: 'top' }} />
      </ScrollView>
      <View style={{ padding: 16 }}>
        <Button title={t('save')} onPress={() => void save()} loading={saving} disabled={!valid} />
      </View>
    </>
  );
}

export function EditProfileScreen() {
  const c = useTheme();
  useLang();
  const data = useAsync(() => repos.profile.overview());
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <Text variant="heading">{t('editProfile')}</Text>
      </View>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <Form user={data.data!.user} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 6 },
  photo: { width: 112, height: 112, borderRadius: 56 },
  cam: { position: 'absolute', end: 0, bottom: 2, width: 36, height: 36, borderRadius: 18, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, minHeight: 34, borderRadius: radius.pill, borderWidth: 1.5, justifyContent: 'center' },
});
