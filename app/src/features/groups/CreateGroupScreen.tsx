import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { t, useLang } from '@/core/i18n';
import { blueShadow, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { FriendPicker } from './FriendPicker';

/** Nouveau groupe : 1. choisir les membres parmi ses amis ; 2. nom et photo. */
export function CreateGroupScreen() {
  const c = useTheme();
  useLang();
  const friends = useAsync(() => repos.friends.friends());
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  };
  const create = async () => {
    setCreating(true);
    try {
      const id = await repos.groups.create({ title: title.trim(), photoUri: photo, memberIds: selected });
      router.replace({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      showError(e);
    } finally {
      setCreating(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton onPress={step === 2 ? () => setStep(1) : undefined} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{step === 1 ? t('chooseMembers') : t('newGroup')}</Text>
          <Text variant="small" tone="muted">
            {t('selected', { n: selected.length })}
          </Text>
        </View>
      </View>
      {step === 1 ? (
        <>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            {friends.status === 'loading' ? (
              <StateView state="loading" />
            ) : friends.status === 'error' ? (
              <StateView state="error" error={friends.error} onRetry={friends.reload} />
            ) : friends.data!.length === 0 ? (
              <StateView state="empty" title={t('noFriendsYet')} body={t('noFriendsYetBody')} />
            ) : (
              <FriendPicker
                friends={friends.data!}
                selected={selected}
                onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
              />
            )}
          </ScrollView>
          <View style={styles.footer}>
            <Button title={t('next')} onPress={() => setStep(2)} disabled={selected.length === 0} />
          </View>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => void pick()} accessibilityRole="button" accessibilityLabel={t('changePhoto')} style={{ alignSelf: 'center' }}>
              <View style={[styles.photo, { backgroundColor: c.surface, borderColor: photo ? c.primary : c.border }]}>
                {photo ? <Image source={{ uri: photo }} style={styles.photoImg} contentFit="cover" /> : <Icon name="people-outline" size={44} color={c.textMuted} />}
              </View>
              <View style={[styles.cam, { backgroundColor: c.primary, borderColor: c.bg }, blueShadow(0.6)]}>
                <Icon name="camera-outline" size={18} color="#fff" />
              </View>
            </Pressable>
            <TextField label={t('groupName')} value={title} onChangeText={setTitle} placeholder={t('groupNamePlaceholder')} maxLength={60} autoFocus />
          </ScrollView>
          <View style={styles.footer}>
            <Button title={t('createGroup')} icon="checkmark" onPress={() => void create()} loading={creating} disabled={title.trim().length < 1} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 6 },
  footer: { padding: 16 },
  photo: { width: 112, height: 112, borderRadius: radius.avatarGroup * 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoImg: { width: 112, height: 112 },
  cam: { position: 'absolute', end: -2, bottom: -2, width: 36, height: 36, borderRadius: 18, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
});
