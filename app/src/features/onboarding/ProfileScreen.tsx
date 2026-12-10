import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { showError } from '@/core/errors';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { t, useLang } from '@/core/i18n';
import { session } from '@/core/session';
import { blueShadow, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { OnboardingLayout } from './OnboardingLayout';

const USERNAME_RE = /^[a-z0-9._]{3,20}$/;
type Check = 'idle' | 'invalid' | 'checking' | 'available' | 'taken';

export function ProfileScreen() {
  const c = useTheme();
  useLang();
  const [photo, setPhoto] = useState<string | null>(null);
  const [displayName, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [check, setCheck] = useState<Check>('idle');
  const [saving, setSaving] = useState(false);

  // Vérification de disponibilité en direct, après une courte pause de frappe.
  useEffect(() => {
    if (!username) return;
    if (!USERNAME_RE.test(username)) return;
    let alive = true;
    const timer = setTimeout(() => {
      setCheck('checking');
      repos.profile.isUsernameAvailable(username).then(
        (ok) => alive && setCheck(ok ? 'available' : 'taken'),
        () => alive && setCheck('idle'),
      );
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [username]);

  const onUsername = (v: string) => {
    const next = v.toLowerCase().replace(/\s/g, '');
    setUsername(next);
    setCheck(!next ? 'idle' : USERNAME_RE.test(next) ? 'checking' : 'invalid');
  };

  const pick = async (source: 'camera' | 'gallery') => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  };

  const choosePhoto = () => {
    // Sur le web, pas de feuille d'actions : on ouvre directement la galerie.
    if (Platform.OS === 'web') return void pick('gallery');
    Alert.alert(t('addPhoto'), undefined, [
      { text: t('takePhoto'), onPress: () => void pick('camera') },
      { text: t('chooseGallery'), onPress: () => void pick('gallery') },
      ...(photo ? [{ text: t('removePhoto'), style: 'destructive' as const, onPress: () => setPhoto(null) }] : []),
      { text: t('cancel'), style: 'cancel' as const },
    ]);
  };

  const canContinue = displayName.trim().length >= 2 && check === 'available';
  const save = async () => {
    setSaving(true);
    try {
      const user = await repos.profile.saveProfile({
        displayName: displayName.trim(),
        username,
        bio: bio.trim() || null,
        avatarUri: photo,
      });
      session.profileSaved(user);
      router.push('/onboarding/communities');
    } catch (e) {
      showError(e);
    } finally {
      setSaving(false);
    }
  };

  const status = {
    idle: { icon: null, tone: 'muted' as const, text: t('usernameHint') },
    invalid: { icon: 'alert-circle' as const, tone: 'alert' as const, text: t('usernameInvalid') },
    checking: { icon: null, tone: 'muted' as const, text: t('usernameChecking') },
    available: { icon: 'checkmark-circle' as const, tone: 'online' as const, text: t('usernameAvailable') },
    taken: { icon: 'close-circle' as const, tone: 'alert' as const, text: t('usernameTaken') },
  }[check];

  return (
    <OnboardingLayout
      step={3}
      title={t('profileTitle')}
      subtitle={t('profileBody')}
      footer={<Button title={t('continue')} onPress={save} loading={saving} disabled={!canContinue} />}>
      <View style={{ alignItems: 'center', marginVertical: 4 }}>
        <Pressable onPress={choosePhoto} accessibilityRole="button" accessibilityLabel={t('addPhoto')}>
          <View style={[styles.photo, { backgroundColor: c.surface, borderColor: photo ? c.primary : c.border }]}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.photoImg} contentFit="cover" />
            ) : (
              <Icon name="person-outline" size={48} color={c.textMuted} />
            )}
          </View>
          <View style={[styles.camera, { backgroundColor: c.primary, borderColor: c.bg }, blueShadow(0.6)]}>
            <Icon name="camera-outline" size={18} color={c.onPrimary} />
          </View>
        </Pressable>
      </View>
      <TextField
        label={t('displayName')}
        value={displayName}
        onChangeText={setName}
        placeholder={t('displayNamePlaceholder')}
        autoComplete="name"
        maxLength={60}
      />
      <View style={{ gap: 8 }}>
        <TextField
          label={t('username')}
          value={username}
          onChangeText={onUsername}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          error={check === 'taken' || check === 'invalid'}
          left={<Text variant="bodyStrong" tone="muted">@</Text>}
          right={
            check === 'checking' ? (
              <ActivityIndicator size="small" color={c.textMuted} />
            ) : check === 'available' ? (
              <Icon name="checkmark-circle" size={22} color={c.online} />
            ) : null
          }
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLiveRegion="polite">
          {status.icon ? <Icon name={status.icon} size={16} color={status.tone === 'online' ? c.online : c.alert} /> : null}
          <Text variant="small" tone={status.tone}>
            {status.text}
          </Text>
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <TextField
          label={t('bio')}
          labelHint={`(${t('optional')})`}
          value={bio}
          onChangeText={setBio}
          placeholder={t('bioPlaceholder')}
          multiline
          maxLength={150}
          style={{ minHeight: 72, textAlignVertical: 'top' }}
        />
        <Text variant="tiny" tone="muted" style={{ alignSelf: 'flex-end' }}>
          {bio.length}/150
        </Text>
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  photo: { width: 112, height: 112, borderRadius: 56, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoImg: { width: 112, height: 112 },
  camera: {
    position: 'absolute',
    end: 0,
    bottom: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
