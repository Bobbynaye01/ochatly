import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { errorMessage } from '@/core/errors';
import { toast } from '@/core/toast';
import { fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { reelsApi } from '@/data/reels';
import { social, uploadMedia } from '@/data/social';
import { storiesApi } from '@/data/stories';
import { Face } from '@/features/ochatly/kit';

export interface LensResult {
  blob: Blob;
  url: string;
  kind: 'photo' | 'video';
  width: number;
  height: number;
  durationSec?: number;
}

type Target = 'story' | 'reel' | 'post' | 'chat';

/** Où envoyer la création : story, Reel, publication, discussion, ou téléchargement. */
export function ShareSheet({ result, initial, remixOf, onClose }: { result: LensResult | null; initial?: string; remixOf?: string; onClose: () => void }) {
  const c = useTheme();
  const [target, setTarget] = useState<Target | null>(initial === 'reel' && result?.kind === 'video' ? 'reel' : initial === 'story' ? 'story' : null);
  const [caption, setCaption] = useState('');
  const [publicStory, setPublicStory] = useState(false);
  const [allowRemix, setAllowRemix] = useState(true);
  const [busy, setBusy] = useState(false);
  // Progression de l'envoi (fichiers lourds envoyés directement au stockage).
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chats = useAsync(() => (target === 'chat' ? repos.chats.conversations() : Promise.resolve([])), target);
  if (!result) return null;
  const file = { uri: result.url, mimeType: result.blob.type.split(';')[0] || (result.kind === 'photo' ? 'image/jpeg' : 'video/webm'), file: result.blob, name: result.kind === 'photo' ? 'lens.jpg' : `lens.${result.blob.type.includes('mp4') ? 'mp4' : 'webm'}` };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setPct(null);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const publish = () =>
    run(async () => {
      if (target === 'story') {
        await storiesApi.publish(file, { caption: caption.trim() || undefined, audience: publicStory ? 'PUBLIC' : 'FRIENDS' });
        toast('Story publiée · visible 24 h');
        onClose();
        router.replace('/stories');
      } else if (target === 'reel') {
        await reelsApi.publish(file, { caption: caption.trim() || undefined, allowRemix, remixOfId: remixOf, durationSec: result.durationSec }, setPct);
        toast('Reel publié');
        onClose();
        router.replace('/pulse');
      } else if (target === 'post') {
        const up = await uploadMedia(file, true, setPct);
        const post = await social.createPost({ body: caption.trim() || undefined, media: [{ key: up.key, type: up.type }] });
        toast('Publication en ligne');
        onClose();
        router.replace({ pathname: '/post/[id]', params: { id: post.id } });
      }
    });

  const sendTo = (id: string) =>
    run(async () => {
      const dims = { uri: result.url, width: result.width, height: result.height };
      await repos.chats.send(id, {
        clientId: randomUUID(),
        kind: result.kind,
        ...(result.kind === 'photo' ? { photo: dims } : { video: dims }),
        file: result.blob,
        body: caption.trim() || undefined,
      });
      toast('Envoyé');
      onClose();
      router.push({ pathname: '/chat/[id]', params: { id } });
    });

  const download = () => {
    if (Platform.OS !== 'web') return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = file.name;
    a.click();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={busy ? undefined : onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { backgroundColor: c.bg2, borderColor: c.border }]}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 20 }}>Partager</Text>
        <View style={styles.grid}>
          <Choice icon="stories" label="Ma story" on={target === 'story'} onPress={() => setTarget('story')} />
          <Choice icon="pulse" label="Reel" on={target === 'reel'} disabled={result.kind !== 'video'} onPress={() => setTarget('reel')} />
          <Choice icon="image" label="Publication" on={target === 'post'} onPress={() => setTarget('post')} />
          <Choice icon="chats" label="Discussion" on={target === 'chat'} onPress={() => setTarget('chat')} />
          {Platform.OS === 'web' ? <Choice icon="download" label="Enregistrer" onPress={download} /> : null}
        </View>
        {result.kind !== 'video' && target === null ? <Text style={{ color: c.textSecondary, fontSize: 13 }}>Les Reels sont des vidéos : maintiens le déclencheur pour filmer.</Text> : null}
        {target ? (
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder={target === 'chat' ? 'Ajouter un message…' : target === 'reel' ? 'Légende, #motsdièse…' : 'Ajouter une légende…'}
            placeholderTextColor={c.textMuted}
            maxLength={target === 'story' ? 200 : 2200}
            style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.border }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
        ) : null}
        {target === 'story' ? (
          <View style={styles.row}>
            <Text style={{ flex: 1 }}>{publicStory ? 'Publique : visible dans Découvrir' : 'Amis uniquement'}</Text>
            <Switch value={publicStory} onValueChange={setPublicStory} />
          </View>
        ) : null}
        {target === 'reel' ? (
          <View style={styles.row}>
            <Text style={{ flex: 1 }}>Autoriser les remix et duos</Text>
            <Switch value={allowRemix} onValueChange={setAllowRemix} />
          </View>
        ) : null}
        {target === 'chat' ? (
          <ScrollView style={{ maxHeight: 260 }}>
            {(chats.data ?? []).map((ch) => (
              <Pressable key={ch.id} onPress={() => void sendTo(ch.id)} disabled={busy} style={styles.chatRow} accessibilityRole="button" accessibilityLabel={`Envoyer à ${ch.title}`}>
                <Face name={ch.title} seed={ch.peerId ?? ch.id} uri={ch.avatarUrl} size={44} />
                <Text style={{ flex: 1, fontFamily: fonts.semibold }}>{ch.title}</Text>
                <Glyph name="send" size={20} color={c.primaryLight} />
              </Pressable>
            ))}
            {chats.status !== 'loading' && (chats.data ?? []).length === 0 ? <Text style={{ color: c.textSecondary }}>Aucune discussion.</Text> : null}
          </ScrollView>
        ) : null}
        {error ? <Text style={{ color: c.alert }}>{error}</Text> : null}
        {target && target !== 'chat' ? (
          <Pressable onPress={() => void publish()} disabled={busy} style={[styles.cta, { backgroundColor: c.primary, opacity: busy ? 0.7 : 1 }]} accessibilityRole="button">
            {busy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ActivityIndicator color="#fff" />
                {pct !== null ? <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 16 }}>{pct < 100 ? `Envoi… ${pct} %` : 'Vérification…'}</Text> : null}
              </View>
            ) : <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 17 }}>{target === 'story' ? 'Publier la story' : target === 'reel' ? 'Publier le Reel' : 'Publier'}</Text>}
          </Pressable>
        ) : busy ? (
          <ActivityIndicator color={c.primary} />
        ) : null}
      </View>
    </Modal>
  );
}

function Choice({ icon, label, on, disabled, onPress }: { icon: GlyphName; label: string; on?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" aria-selected={on} style={{ alignItems: 'center', gap: 6, width: 76, opacity: disabled ? 0.35 : 1 }}>
      <View style={[styles.choice, { backgroundColor: on ? c.primary : c.surface, borderColor: on ? c.primaryLight : c.border }]}>
        <Glyph name={icon} size={26} color="#fff" />
      </View>
      <Text style={{ fontSize: 13, color: on ? c.text : c.textSecondary, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 640, width: '100%', alignSelf: 'center', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, padding: 20, paddingBottom: 34, gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  choice: { width: 60, height: 60, borderRadius: 30, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { height: 50, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  cta: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
});
