import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { mediaSrc } from '@/core/config';
import { errorMessage, showError } from '@/core/errors';
import { t, useLang } from '@/core/i18n';
import { meStore, useMe } from '@/core/me';
import { session } from '@/core/session';
import { toast } from '@/core/toast';
import { fonts, radius, useTheme } from '@/core/theme';
import { GOALS, social, uploadMedia, type Goal, type Me } from '@/data/social';
import { pickMedia } from './pickMedia';
import { Chip, Screen } from './ui';

/** Liste de mots-clés : saisie + Entrée (ou virgule) pour ajouter, toucher une pastille pour retirer. */
export function TagInput({ label, hint, value, onChange, max = 15 }: { label: string; hint?: string; value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const c = useTheme();
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(',').map((s) => s.trim()).filter((s) => s.length > 0 && s.length <= 40);
    const next = [...value];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase()) && next.length < max) next.push(p);
    onChange(next);
    setDraft('');
  };
  return (
    <View style={{ gap: 8 }}>
      <TextField
        label={label}
        labelHint={hint}
        placeholder={t('tagPlaceholder')}
        value={draft}
        onChangeText={(v) => (v.endsWith(',') ? add(v) : setDraft(v))}
        onSubmitEditing={() => add(draft)}
        submitBehavior="submit"
        returnKeyType="done"
        right={
          draft.trim() ? (
            <Pressable onPress={() => add(draft)} accessibilityRole="button" accessibilityLabel={t('addTag')} hitSlop={8}>
              <Icon name="add-circle" size={24} color={c.primary} />
            </Pressable>
          ) : undefined
        }
      />
      {value.length ? (
        <View style={styles.tags}>
          {value.map((v) => (
            <Pressable
              key={v}
              onPress={() => onChange(value.filter((x) => x !== v))}
              accessibilityRole="button"
              accessibilityLabel={`${t('removeMedia')} ${v}`}
              style={[styles.tag, { backgroundColor: `${c.primary}22`, borderColor: `${c.primary}55` }]}>
              <Text variant="small" style={{ color: c.text, fontFamily: fonts.semibold }}>
                {v}
              </Text>
              <Icon name="close" size={14} color={c.textMuted} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function GoalPicker({ value, onChange }: { value: Goal[]; onChange: (v: Goal[]) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="small" tone="secondary">
        {t('goalsLabel')}
      </Text>
      <View style={styles.tags}>
        {GOALS.map((g) => (
          <Chip key={g} label={t(`goal_${g}`)} active={value.includes(g)} onPress={() => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g].slice(0, 5))} />
        ))}
      </View>
    </View>
  );
}

type Form = Pick<Me, 'displayName' | 'headline' | 'bio' | 'city' | 'website' | 'skills' | 'interests' | 'goals'> & { username: string };

function useForm(me: Me | null) {
  return useState<Form>({
    displayName: me?.displayName ?? '',
    username: me?.username ?? '',
    headline: me?.headline ?? '',
    bio: me?.bio ?? '',
    city: me?.city ?? '',
    website: me?.website ?? '',
    skills: me?.skills ?? [],
    interests: me?.interests ?? [],
    goals: me?.goals ?? [],
  });
}

const clean = (f: Form, full: boolean) => ({
  ...(full ? { displayName: f.displayName.trim(), username: f.username.trim().toLowerCase(), bio: f.bio?.trim() || null, website: f.website?.trim() || null } : {}),
  headline: f.headline?.trim() || null,
  city: f.city?.trim() || null,
  skills: f.skills,
  interests: f.interests,
  goals: f.goals,
});

/** Après l'inscription : titre, ville, compétences, intérêts, objectifs (Ochatly Connect). */
export function SetupScreen() {
  const c = useTheme();
  useLang();
  const me = useMe();
  const [form, setForm] = useForm(me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      meStore.set(await social.updateMe(clean(form, false)));
      session.finishOnboarding();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: 18 }}>
            <View style={{ gap: 6 }}>
              <Text variant="title" role="heading" aria-level={1}>
                {t('setupTitle')}
              </Text>
              <Text tone="secondary">{t('setupBody')}</Text>
            </View>
            <TextField label={t('headline')} placeholder={t('headlinePlaceholder')} value={form.headline ?? ''} onChangeText={(headline) => set({ headline })} maxLength={80} />
            <TextField label={t('city')} placeholder={t('cityPlaceholder')} value={form.city ?? ''} onChangeText={(city) => set({ city })} maxLength={60} />
            <TagInput label={t('skillsLabel')} hint={t('skillsHint')} value={form.skills} onChange={(skills) => set({ skills })} />
            <TagInput label={t('interestsLabel')} value={form.interests} onChange={(interests) => set({ interests })} />
            <GoalPicker value={form.goals} onChange={(goals) => set({ goals })} />
            {error ? (
              <Text tone="alert" variant="small" role="alert">
                {error}
              </Text>
            ) : null}
            <Button title={t('continue')} loading={busy} onPress={() => void save()} />
            <Button title={t('later')} variant="ghost" onPress={() => session.finishOnboarding()} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function EditSocialProfileScreen() {
  const c = useTheme();
  useLang();
  const me = useMe();
  const [form, setForm] = useForm(me);
  const [avatar, setAvatar] = useState<string | null>(mediaSrc(me?.avatarUrl ?? null));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  if (!me) return null;

  const changeAvatar = async () => {
    const [file] = await pickMedia({ square: true });
    if (!file) return;
    setUploading(true);
    try {
      const up = await uploadMedia(file);
      const next = await social.updateMe({ avatarKey: up.key });
      meStore.set(next);
      setAvatar(mediaSrc(next.avatarUrl));
    } catch (e) {
      showError(e);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setError(null);
    if (form.displayName.trim().length < 2) return setError(t('errNameShort'));
    setBusy(true);
    try {
      meStore.set(await social.updateMe(clean(form, true)));
      toast(t('saved'));
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('editProfile')} scroll right={<Button title={t('save')} loading={busy} onPress={() => void save()} style={{ height: 40, paddingHorizontal: 16 }} />}>
      <View style={{ gap: 16, paddingTop: 8 }}>
        <Pressable onPress={() => void changeAvatar()} accessibilityRole="button" accessibilityLabel={t('changePhoto')} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}>
          <Avatar name={me.displayName} seed={me.id} uri={avatar} size={104} />
          <Text tone="primary" variant="small" style={{ fontFamily: fonts.bold }}>
            {uploading ? t('uploading') : t('changePhoto')}
          </Text>
        </Pressable>
        {me.isDemo ? (
          <View style={[styles.note, { backgroundColor: `${c.flame}1A`, borderColor: `${c.flame}55` }]}>
            <Text variant="small">{t('errDemoLocked')}</Text>
          </View>
        ) : null}
        <TextField label={t('displayName')} value={form.displayName} onChangeText={(displayName) => set({ displayName })} maxLength={50} />
        <TextField
          label={t('username')}
          value={form.username}
          onChangeText={(username) => set({ username: username.replace(/[^a-zA-Z0-9._]/g, '').toLowerCase() })}
          autoCapitalize="none"
          maxLength={20}
          left={<Text tone="muted">@</Text>}
        />
        <TextField label={t('headline')} placeholder={t('headlinePlaceholder')} value={form.headline ?? ''} onChangeText={(headline) => set({ headline })} maxLength={80} />
        <TextField label={t('bio')} placeholder={t('bioPlaceholder')} value={form.bio ?? ''} onChangeText={(bio) => set({ bio })} multiline maxLength={300} style={{ minHeight: 90, textAlignVertical: 'top' }} />
        <TextField label={t('city')} placeholder={t('cityPlaceholder')} value={form.city ?? ''} onChangeText={(city) => set({ city })} maxLength={60} />
        <TextField label={t('website')} placeholder="https://" value={form.website ?? ''} onChangeText={(website) => set({ website })} autoCapitalize="none" keyboardType="url" maxLength={200} />
        <TagInput label={t('skillsLabel')} hint={t('skillsHint')} value={form.skills} onChange={(skills) => set({ skills })} />
        <TagInput label={t('interestsLabel')} value={form.interests} onChange={(interests) => set({ interests })} />
        <GoalPicker value={form.goals} onChange={(goals) => set({ goals })} />
        {error ? (
          <Text tone="alert" variant="small" role="alert">
            {error}
          </Text>
        ) : null}
        <Button title={t('save')} loading={busy} onPress={() => void save()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: radius.pill, borderWidth: 1 },
  note: { padding: 12, borderRadius: 12, borderWidth: 1 },
});
