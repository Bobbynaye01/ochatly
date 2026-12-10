import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { errorMessage } from '@/core/errors';
import { toast } from '@/core/toast';
import { fonts, useTheme } from '@/core/theme';
import { clubsApi } from '@/data/clubs';
import type { PickedFile } from '@/data/social';
import { Chips, RoundButton } from '@/features/ochatly/kit';
import { pickMedia } from '@/features/social/pickMedia';

/** Création d'un club : nom, description, public ou privé, logo et bannière. */
export function NewClubScreen() {
  const c = useTheme();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [logo, setLogo] = useState<PickedFile | null>(null);
  const [banner, setBanner] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (name.trim().length < 3) return setError('Le nom doit faire au moins 3 caractères.');
    setBusy(true);
    setError(null);
    try {
      const club = await clubsApi.create({ name: name.trim(), description: description.trim() || undefined, visibility, logo, banner });
      toast('Ton club est prêt !');
      router.replace({ pathname: '/club/[id]', params: { id: club.id } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = [styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.surface }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)];

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.top}>
          <RoundButton icon="close" label="Fermer" size={46} onPress={() => (router.canGoBack() ? router.back() : router.replace('/clubs'))} />
          <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 22 }}>Nouveau club</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Pressable
            onPress={() => void pickMedia().then((f) => f[0] && setBanner(f[0]))}
            accessibilityRole="button"
            accessibilityLabel="Choisir une bannière"
            style={[styles.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
            {banner ? <Image source={{ uri: banner.uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            {!banner ? (
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Glyph name="image" size={28} color={c.textSecondary} />
                <Text style={{ color: c.textSecondary }}>Ajouter une bannière</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => void pickMedia({ square: true }).then((f) => f[0] && setLogo(f[0]))}
            accessibilityRole="button"
            accessibilityLabel="Choisir un logo"
            style={[styles.logo, { backgroundColor: '#3B2466', borderColor: c.bg }]}>
            {logo ? <Image source={{ uri: logo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Glyph name="camera" size={30} color="#fff" />}
          </Pressable>
          <TextInput value={name} onChangeText={setName} placeholder="Nom du club" placeholderTextColor={c.textMuted} maxLength={60} style={[inputStyle, { fontFamily: fonts.semibold, fontSize: 18 }]} accessibilityLabel="Nom du club" />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="De quoi parle ton club ?"
            placeholderTextColor={c.textMuted}
            maxLength={1000}
            multiline
            style={[inputStyle, { height: 110, paddingTop: 14, textAlignVertical: 'top' }]}
            accessibilityLabel="Description"
          />
          <Chips<'PUBLIC' | 'PRIVATE'>
            stretch
            items={[
              { key: 'PUBLIC', label: 'Public' },
              { key: 'PRIVATE', label: 'Privé' },
            ]}
            value={visibility}
            onChange={setVisibility}
          />
          <Text style={{ color: c.textSecondary, fontSize: 14, lineHeight: 20 }}>
            {visibility === 'PUBLIC'
              ? 'Tout le monde peut trouver le club dans Découvrir et le rejoindre.'
              : 'Le club est invisible dans Découvrir : on ne peut y entrer que sur invitation d’un admin.'}{' '}
            Salons créés automatiquement : # annonces, # général et un salon vocal.
          </Text>
          {error ? <Text style={{ color: c.alert }}>{error}</Text> : null}
          <Pressable onPress={() => void create()} disabled={busy} accessibilityRole="button" style={[styles.cta, { backgroundColor: c.primary, opacity: busy ? 0.6 : 1 }]}>
            <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 17 }}>{busy ? 'Création…' : 'Créer le club'}</Text>
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Mascot size={80} mood="happy" />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  banner: { height: 140, borderRadius: 22, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 96, height: 96, borderRadius: 48, marginTop: -64, marginLeft: 16, borderWidth: 5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  input: { height: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.regular },
  cta: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
