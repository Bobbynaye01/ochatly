import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Glyph } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { showError } from '@/core/errors';
import { confirm } from '@/core/toast';
import { fonts, useTheme } from '@/core/theme';
import { reelsApi, type Reel, type ReelComment } from '@/data/reels';
import { Face } from '@/features/ochatly/kit';
import { agoLong } from '@/features/ochatly/time';

/** Commentaires d'un Reel (feuille qui monte du bas). */
export function ReelComments({ reel, onClose, onCount }: { reel: Reel | null; onClose: () => void; onCount: (id: string, n: number) => void }) {
  const c = useTheme();
  const data = useAsync(() => (reel ? reelsApi.comments(reel.id) : Promise.resolve([])), reel?.id ?? null);
  const [added, setAdded] = useState<ReelComment[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const list = [...added, ...(data.data ?? [])].filter((x) => !removed.includes(x.id));
  const send = async () => {
    if (!reel || !draft.trim()) return;
    try {
      const cm = await reelsApi.comment(reel.id, draft.trim());
      setAdded((a) => [cm, ...a]);
      setDraft('');
      onCount(reel.id, list.length + 1);
    } catch (e) {
      showError(e);
    }
  };
  return (
    <Modal visible={!!reel} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Fermer" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheet, { backgroundColor: c.bg2, borderColor: c.border }]}>
        <View style={styles.head}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, flex: 1, textAlign: 'center' }}>{list.length} commentaire{list.length > 1 ? 's' : ''}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer">
            <Glyph name="close" size={24} color={c.text} />
          </Pressable>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 16 }}>
          {data.status === 'loading' ? <Text style={{ color: c.textSecondary }}>Chargement…</Text> : null}
          {data.status !== 'loading' && list.length === 0 ? <Text style={{ color: c.textSecondary, textAlign: 'center' }}>Sois le premier à commenter !</Text> : null}
          {list.map((cm) => (
            <View key={cm.id} style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable onPress={() => (onClose(), router.push({ pathname: '/u/[id]', params: { id: cm.author.id } }))}>
                <Face name={cm.author.displayName} seed={cm.author.id} uri={cm.author.avatarUrl} size={40} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>
                  {cm.author.displayName} · {agoLong(cm.createdAt)}
                </Text>
                <Text style={{ fontSize: 15, lineHeight: 21 }}>{cm.body}</Text>
              </View>
              {cm.mine || reel?.mine ? (
                <Pressable
                  onPress={() =>
                    void confirm('Supprimer ce commentaire ?', 'Supprimer').then(async (ok) => {
                      if (!ok) return;
                      await reelsApi.removeComment(cm.id).then(() => {
                        setRemoved((r) => [...r, cm.id]);
                        if (reel) onCount(reel.id, list.length - 1);
                      }, showError);
                    })
                  }
                  hitSlop={8}
                  accessibilityLabel="Supprimer le commentaire">
                  <Glyph name="trash" size={18} color={c.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
        <View style={[styles.input, { borderTopColor: c.divider }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => void send()}
            placeholder="Ajouter un commentaire…"
            placeholderTextColor={c.textMuted}
            maxLength={500}
            returnKeyType="send"
            style={[styles.field, { color: c.text, backgroundColor: c.surface, borderColor: c.border }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          <Pressable onPress={() => void send()} disabled={!draft.trim()} style={[styles.send, { backgroundColor: c.primary, opacity: draft.trim() ? 1 : 0.5 }]} accessibilityLabel="Envoyer">
            <Glyph name="send" size={22} color="#fff" weight={2} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '68%', maxWidth: 640, width: '100%', alignSelf: 'center', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 6 },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, paddingBottom: 24, borderTopWidth: StyleSheet.hairlineWidth },
  field: { flex: 1, height: 48, borderRadius: 24, borderWidth: 1, paddingHorizontal: 18, fontSize: 16, fontFamily: fonts.regular },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
