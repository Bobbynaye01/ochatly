import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { errorMessage, showError } from '@/core/errors';
import { timeAgo } from '@/core/format';
import { t, useLang } from '@/core/i18n';
import { useIsWide } from '@/core/layout';
import { useMe } from '@/core/me';
import { confirm, toast } from '@/core/toast';
import { fonts, radius, useTheme } from '@/core/theme';
import { social, uploadMedia, type Comment, type PickedFile, type PostKind } from '@/data/social';
import { pickMedia } from './pickMedia';
import { PostCard } from './PostCard';
import { Column, DemoBadge, IconButton, Screen, UserAvatar } from './ui';

const MAX_MEDIA = 10;
const MAX_BODY = 5000;

/** Nouvelle publication : texte, jusqu'à 4 photos ou vidéos, aide de l'IA. Texte prérempli possible (?text=). */
export function ComposerScreen() {
  const c = useTheme();
  useLang();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const params = useLocalSearchParams<{ text?: string; clubId?: string; clubName?: string; kind?: string }>();
  const [body, setBody] = useState(params.text ?? '');
  const [kind, setKind] = useState<PostKind | null>((params.kind as PostKind) || null);
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [files, setFiles] = useState<(PickedFile & { video: boolean })[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const picked = await pickMedia({ video: true, multiple: MAX_MEDIA - files.length });
    setFiles((f) => [...f, ...picked.map((p) => ({ ...p, video: p.mimeType.startsWith('video/') }))].slice(0, MAX_MEDIA));
  };

  const publish = async () => {
    if (!body.trim() && files.length === 0) return setError(t('errPostEmpty'));
    setBusy(true);
    setError(null);
    try {
      const media = [];
      for (const f of files) {
        const up = await uploadMedia(f);
        media.push({ key: up.key, type: up.type });
      }
      const pollOptions = options.map((o) => o.trim()).filter(Boolean);
      if (kind === 'poll' && pollOptions.length < 2) throw new Error('Un sondage a besoin d’au moins deux choix.');
      const url = link.trim();
      if (url && !/^https?:\/\/\S+\.\S+/.test(url)) throw new Error('Le lien doit commencer par http:// ou https://');
      const post = await social.createPost({
        body: body.trim() || undefined,
        media,
        ...(kind ? { kind } : {}),
        ...(title.trim() && (kind === 'article' || kind === 'news' || kind === 'announcement') ? { title: title.trim() } : {}),
        ...(kind === 'poll' ? { pollOptions } : {}),
        ...(url ? { linkUrl: url } : {}),
        ...(params.clubId ? { clubId: params.clubId } : {}),
      });
      toast(t('postPublished'));
      router.back();
      setTimeout(() => router.push(`/post/${post.id}`), 50);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const card = (
    <View style={[wide ? styles.modal : { flex: 1 }, { backgroundColor: c.bg, borderColor: c.border }]}>
      <View style={styles.composerTop}>
        <IconButton icon="close" label={t('close')} onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{t('newPost')}</Text>
          {params.clubName ? (
            <Text variant="tiny" style={{ color: c.primaryLight }}>
              dans {params.clubName}
            </Text>
          ) : null}
        </View>
        <Button
          title={t('publish')}
          loading={busy}
          disabled={!body.trim() && !files.length}
          onPress={() => void publish()}
          style={{ height: 40, paddingHorizontal: 18 }}
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {KINDS.map((k) => {
            const on = kind === k.key;
            return (
              <Pressable
                key={k.label}
                onPress={() => setKind(k.key)}
                accessibilityRole="button"
                aria-pressed={on}
                style={[styles.kindChip, { backgroundColor: on ? c.primary : c.surface, borderColor: on ? c.primary : c.border }]}
              >
                <Text variant="small" style={{ color: on ? '#fff' : c.textSecondary, fontFamily: fonts.semibold }}>
                  {k.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {kind === 'article' || kind === 'news' || kind === 'announcement' ? (
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Titre"
            placeholderTextColor={c.textMuted}
            maxLength={140}
            accessibilityLabel="Titre"
            style={[
              styles.titleInput,
              { color: c.text, borderColor: c.border, fontFamily: fonts.bold },
              Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            ]}
          />
        ) : null}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {me ? <UserAvatar user={me} size={44} /> : null}
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={t('postPlaceholder')}
            placeholderTextColor={c.textMuted}
            multiline
            autoFocus
            maxLength={MAX_BODY}
            accessibilityLabel={t('postPlaceholder')}
            style={[styles.input, { color: c.text, fontFamily: fonts.regular }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
        </View>
        {kind === 'poll' ? (
          <View style={{ gap: 8 }}>
            {options.map((o, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={o}
                  onChangeText={(v) => setOptions((xs) => xs.map((x, j) => (j === i ? v : x)))}
                  placeholder={`Choix ${i + 1}`}
                  placeholderTextColor={c.textMuted}
                  maxLength={80}
                  accessibilityLabel={`Choix ${i + 1}`}
                  style={[
                    styles.titleInput,
                    { flex: 1, color: c.text, borderColor: c.border, fontSize: 16 },
                    Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
                  ]}
                />
                {options.length > 2 ? (
                  <Pressable onPress={() => setOptions((xs) => xs.filter((_, j) => j !== i))} accessibilityLabel={`Retirer le choix ${i + 1}`} hitSlop={8}>
                    <Icon name="close" size={20} color={c.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {options.length < 6 ? (
              <Pressable onPress={() => setOptions((xs) => [...xs, ''])} accessibilityRole="button">
                <Text style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>+ Ajouter un choix</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <TextInput
          value={link}
          onChangeText={setLink}
          placeholder="Lien (facultatif) : https://…"
          placeholderTextColor={c.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          maxLength={500}
          accessibilityLabel="Lien"
          style={[styles.titleInput, { color: c.text, borderColor: c.border, fontSize: 15 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
        {files.length ? (
          <View style={styles.thumbs}>
            {files.map((f, i) => (
              <View key={f.uri} style={styles.thumb}>
                {f.video ? (
                  <View style={[styles.thumbImg, { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }]}>
                    <Icon name="videocam" size={28} color="#fff" />
                  </View>
                ) : (
                  <Image source={{ uri: f.uri }} style={styles.thumbImg} contentFit="cover" />
                )}
                <Pressable
                  onPress={() => setFiles((xs) => xs.filter((_, j) => j !== i))}
                  accessibilityRole="button"
                  accessibilityLabel={t('removeMedia')}
                  style={styles.remove}
                >
                  <Icon name="close" size={16} color="#fff" />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {error ? (
          <Text tone="alert" variant="small" role="alert">
            {error}
          </Text>
        ) : null}
        {busy && files.length ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <Text variant="small" tone="muted">
              {t('uploading')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.tools, { borderTopColor: c.divider, paddingBottom: wide ? 12 : insets.bottom + 12 }]}>
        <Pressable
          onPress={() => void add()}
          disabled={files.length >= MAX_MEDIA}
          accessibilityRole="button"
          style={[styles.tool, { backgroundColor: c.surface, opacity: files.length >= MAX_MEDIA ? 0.5 : 1 }]}
        >
          <Icon name="images-outline" size={20} color={c.online} />
          <Text variant="small" style={{ fontFamily: fonts.semibold }}>
            {t('addMedia')}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: '/ai', params: { task: body.trim() ? 'improve' : 'post', input: body } })}
          accessibilityRole="button"
          style={[styles.tool, { backgroundColor: `${c.primary}22` }]}
        >
          <Icon name="sparkles" size={20} color={c.primaryLighter} />
          <Text variant="small" style={{ fontFamily: fonts.semibold }}>
            {t('aiHelp')}
          </Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Text variant="tiny" tone={body.length > MAX_BODY - 200 ? 'alert' : 'muted'}>
          {body.length}/{MAX_BODY}
        </Text>
      </View>
    </View>
  );

  if (wide) {
    return (
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => router.back()} accessibilityLabel={t('close')} />
        {card}
      </View>
    );
  }
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {card}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const KINDS: { key: PostKind | null; label: string }[] = [
  { key: null, label: 'Publication' },
  { key: 'poll', label: 'Sondage' },
  { key: 'article', label: 'Article' },
  { key: 'news', label: 'Actualité' },
  { key: 'creation', label: 'Création' },
  { key: 'announcement', label: 'Annonce' },
];

/** Texte avec les mentions @nom surlignées. */
function WithMentions({ text }: { text: string }) {
  const c = useTheme();
  const parts = text.split(/(@[\p{L}\p{N}_.]{2,30})/u);
  return (
    <Text variant="callout">
      {parts.map((part, i) =>
        part.startsWith('@') ? (
          <Text key={i} variant="callout" style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function CommentRow({ cm, canDelete, onDeleted, onReply }: { cm: Comment; canDelete: boolean; onDeleted: () => void; onReply: () => void }) {
  const c = useTheme();
  const [liked, setLiked] = useState(!!cm.liked);
  const [count, setCount] = useState(cm.likeCount ?? 0);
  const like = async () => {
    const on = !liked;
    setLiked(on);
    setCount((n) => n + (on ? 1 : -1));
    try {
      await social.likeComment(cm.id, on);
    } catch (e) {
      setLiked(!on);
      setCount((n) => n + (on ? -1 : 1));
      showError(e);
    }
  };
  const remove = async () => {
    if (!(await confirm(t('deleteComment'), t('deleteComment'), t('cancel')))) return;
    try {
      await social.deleteComment(cm.id);
      onDeleted();
    } catch (e) {
      showError(e);
    }
  };
  const report = async () => {
    if (!(await confirm(t('reportConfirm'), t('report'), t('cancel')))) return;
    try {
      await social.report('COMMENT', cm.id);
      toast(t('reported'));
    } catch (e) {
      showError(e);
    }
  };
  return (
    <View style={[styles.comment, cm.parentId ? { marginLeft: 46 } : null]}>
      <Pressable onPress={() => router.push(`/u/${cm.author.id}`)} accessibilityRole="link" accessibilityLabel={cm.author.displayName}>
        <UserAvatar user={cm.author} size={cm.parentId ? 30 : 36} />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={[styles.bubble, { backgroundColor: c.surface }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text variant="small" style={{ fontFamily: fonts.bold, flexShrink: 1 }} numberOfLines={1}>
              {cm.author.displayName}
            </Text>
            {cm.isDemo ? <DemoBadge /> : null}
            <Text variant="tiny" tone="muted">
              {timeAgo(cm.createdAt)}
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={() => void (canDelete ? remove() : report())}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={canDelete ? t('deleteComment') : t('report')}
            >
              <Icon name={canDelete ? 'trash-outline' : 'flag-outline'} size={15} color={c.textMuted} />
            </Pressable>
          </View>
          <WithMentions text={cm.body} />
        </View>
        <View style={{ flexDirection: 'row', gap: 16, paddingLeft: 12 }}>
          <Text
            variant="tiny"
            onPress={() => void like()}
            style={{ color: liked ? c.alert : c.textSecondary, fontFamily: fonts.semibold }}
            accessibilityRole="button"
          >
            {liked ? '❤️ ' : ''}J’aime{count ? ` · ${count}` : ''}
          </Text>
          <Text variant="tiny" onPress={onReply} style={{ color: c.textSecondary, fontFamily: fonts.semibold }} accessibilityRole="button">
            Répondre
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Ordre d'affichage : chaque commentaire suivi de ses réponses. */
function threaded(list: Comment[]) {
  const roots = list.filter((x) => !x.parentId);
  const out: Comment[] = [];
  for (const r of roots) out.push(r, ...list.filter((x) => x.parentId === r.id));
  // Réponses dont le parent a disparu : en fin de liste.
  return [...out, ...list.filter((x) => x.parentId && !roots.some((r) => r.id === x.parentId))];
}

/** Publication seule + commentaires. */
export function PostDetailScreen() {
  const c = useTheme();
  useLang();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => Promise.all([social.post(id), social.comments(id)]), id);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const list = comments ?? data.data?.[1] ?? [];
  const shown = threaded(list);
  const post = data.data?.[0];

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const cm = await social.comment(id, body, replyTo?.id);
      setComments([...list, cm]);
      setDraft('');
      setReplyTo(null);
    } catch (e) {
      showError(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen title={t('viewPost')}>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' || !post ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <FlatList
            data={shown}
            keyExtractor={(x) => x.id}
            ListHeaderComponent={
              <Column style={{ paddingHorizontal: 16 }}>
                <PostCard post={post} detail onDeleted={() => router.back()} />
                <Text variant="tiny" tone="muted" style={{ textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold, marginVertical: 8 }}>
                  {t('commentsTitle')} · {list.length}
                </Text>
              </Column>
            }
            renderItem={({ item }) => (
              <Column style={{ paddingHorizontal: 16 }}>
                <CommentRow
                  cm={item}
                  canDelete={item.mine || post.mine}
                  onDeleted={() => setComments(list.filter((x) => x.id !== item.id && x.parentId !== item.id))}
                  onReply={() => {
                    setReplyTo(item);
                    const handle = item.author.username ? `@${item.author.username} ` : `@${item.author.displayName.split(' ')[0]} `;
                    setDraft((d) => (d.startsWith(handle) ? d : handle + d));
                  }}
                />
              </Column>
            )}
            ListEmptyComponent={
              <Text tone="muted" style={{ textAlign: 'center', padding: 20 }}>
                {t('noComments')}
              </Text>
            }
            contentContainerStyle={{ paddingBottom: 24 }}
          />
          {replyTo ? (
            <Column style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8 }}>
              <Text variant="tiny" tone="muted" style={{ flex: 1 }}>
                Réponse à {replyTo.author.displayName}
              </Text>
              <Pressable onPress={() => setReplyTo(null)} accessibilityLabel="Annuler la réponse" hitSlop={8}>
                <Icon name="close" size={16} color={c.textMuted} />
              </Pressable>
            </Column>
          ) : null}
          <Column style={{ ...styles.reply, borderTopColor: c.divider, paddingBottom: insets.bottom + 10 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('commentPlaceholder')}
              placeholderTextColor={c.textMuted}
              maxLength={1000}
              multiline
              accessibilityLabel={t('commentPlaceholder')}
              onSubmitEditing={() => void send()}
              submitBehavior="submit"
              style={[
                styles.replyInput,
                { backgroundColor: c.surface, color: c.text, borderColor: c.border },
                Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
              ]}
            />
            <Pressable
              onPress={() => void send()}
              disabled={!draft.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel={t('send')}
              style={[styles.sendBtn, { backgroundColor: draft.trim() ? c.primary : c.surface }]}
            >
              {sending ? <ActivityIndicator color="#fff" /> : <Icon name="send" size={18} color={draft.trim() ? '#fff' : c.textMuted} />}
            </Pressable>
          </Column>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kindChip: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  titleInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 48, fontSize: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(5,8,20,0.6)', alignItems: 'center', justifyContent: 'flex-start', paddingTop: '8%' },
  modal: { width: 600, maxWidth: '94%', maxHeight: '84%', minHeight: 360, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  composerTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  input: { flex: 1, fontSize: 18, lineHeight: 26, minHeight: 140, textAlignVertical: 'top', paddingTop: 8 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 110, height: 110 },
  thumbImg: { width: 110, height: 110, borderRadius: 14 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: radius.pill },
  comment: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  bubble: { flex: 1, padding: 12, borderRadius: 16, gap: 4 },
  reply: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  replyInput: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 11, fontSize: 15 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
