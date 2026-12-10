import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Wordmark } from '@/core/brand/Wordmark';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { useMe } from '@/core/me';
import { fonts, useTheme } from '@/core/theme';
import { reelsApi, type Reel, type ReelTab } from '@/data/reels';
import { social, type Post } from '@/data/social';
import { Chips, Face } from '@/features/ochatly/kit';
import { PostCard } from '@/features/social/PostCard';
import { usePaged } from '@/features/social/usePaged';
import { ReelComments } from './ReelComments';
import { ReelItem } from './ReelItem';

type ViewToken = { index?: number | null; isViewable: boolean };
type Mode = 'reels' | 'posts';
type PostTab = 'foryou' | 'friends' | 'following' | 'recent';

function Segment<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} accessibilityRole="tab" aria-selected={on} style={[styles.segItem, on && { backgroundColor: '#8545EF' }]}>
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 15, fontFamily: on ? fonts.semibold : fonts.medium, opacity: on ? 1 : 0.85 }}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Fil vertical de Reels, une vidéo par écran, lecture automatique de celle qui est visible. */
function ReelsFeed({ tab, height, onSearch }: { tab: ReelTab; height: number; onSearch: (q: string) => void }) {
  const c = useTheme();
  const [items, setItems] = useState<Reel[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const [comments, setComments] = useState<Reel | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    reelsApi.feed(tab).then(
      (r) => {
        if (!alive) return;
        setItems(r.items);
        setCursor(r.nextCursor);
        setActive(0);
        setStatus('ready');
      },
      () => alive && setStatus('error'),
    );
    return () => {
      alive = false;
    };
  }, [tab, nonce]);

  const more = async () => {
    if (!cursor) return;
    const r = await reelsApi.feed(tab, cursor).catch(() => null);
    if (!r) return;
    setCursor(r.nextCursor);
    setItems((xs) => [...xs, ...r.items.filter((x) => !xs.some((y) => y.id === x.id))]);
  };

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActive(v.index);
  }, []);

  if (status !== 'ready' || items.length === 0) {
    return (
      <View style={[styles.empty, { height }]}>
        <Mascot size={110} mood={status === 'error' ? 'sad' : status === 'loading' ? 'idle' : 'invite'} label={status === 'loading' ? 'Chargement' : undefined} />
        {status === 'error' ? (
          <>
            <Text style={{ color: '#D9D2E6' }}>Impossible de charger les Reels.</Text>
            <Text onPress={() => (setStatus('loading'), setNonce((n) => n + 1))} style={{ color: c.primaryLight, fontFamily: fonts.semibold }}>
              Réessayer
            </Text>
          </>
        ) : status === 'ready' ? (
          <>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: '#fff', textAlign: 'center', paddingHorizontal: 24 }}>{tab === 'foryou' ? 'Aucun Reel pour le moment' : tab === 'friends' ? 'Tes amis n’ont pas encore publié de Reel' : 'Les créateurs que tu suis n’ont rien publié'}</Text>
            <Pressable onPress={() => router.push('/lens?for=reel')} style={[styles.cta, { backgroundColor: c.primary }]} accessibilityRole="button">
              <Glyph name="camera" size={20} color="#fff" />
              <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Créer un Reel</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    );
  }

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={(r) => r.id}
        renderItem={({ item, index }) => (
          <ReelItem
            reel={item}
            height={height}
            active={index === active}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onComments={setComments}
            onTag={onSearch}
            onRemoved={(id) => setItems((xs) => xs.filter((x) => x.id !== id))}
          />
        )}
        pagingEnabled
        snapToInterval={height}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        onEndReached={() => void more()}
        onEndReachedThreshold={1.5}
        windowSize={3}
        style={Platform.OS === 'web' ? ({ scrollSnapType: 'y mandatory' } as object) : undefined}
      />
      {muted ? (
        <Pressable onPress={() => setMuted(false)} style={styles.unmute} accessibilityRole="button" accessibilityLabel="Activer le son">
          <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>🔇 Toucher pour le son</Text>
        </Pressable>
      ) : null}
      <ReelComments reel={comments} onClose={() => setComments(null)} onCount={(id, n) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, commentCount: n } : x)))} />
    </>
  );
}

/** Publications (fil type Facebook) : zone « Quoi de neuf ? » et filtres. */
function PostsFeed({ topInset }: { topInset: number }) {
  const c = useTheme();
  const me = useMe();
  const [tab, setTab] = useState<PostTab>('foryou');
  const feed = usePaged<Post>((cursor) => social.feed(tab, cursor), tab);
  return (
    <FlatList
      data={feed.items}
      keyExtractor={(p) => p.id}
      contentContainerStyle={{ paddingTop: topInset + 8, paddingHorizontal: 14, paddingBottom: 40, maxWidth: 700, width: '100%', alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={feed.refresh} tintColor={c.primary} progressViewOffset={topInset} />}
      onEndReached={() => void feed.more()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 12 }}>
          <View style={[styles.composer, { backgroundColor: c.bg2, borderColor: c.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Face name={me?.displayName ?? '·'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={48} />
              <Pressable onPress={() => router.push('/post/new')} style={[styles.what, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="button">
                <Text style={{ color: c.textSecondary, fontSize: 16 }}>Quoi de neuf ?</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <ComposerTool icon="image" label="Photo" color="#4CD98A" onPress={() => router.push('/post/new')} />
              <ComposerTool icon="video" label="Vidéo" color="#FF6FA8" onPress={() => router.push('/post/new')} />
              <ComposerTool icon="pulse" label="Sondage" color="#FFC24B" onPress={() => router.push({ pathname: '/post/new', params: { kind: 'poll' } })} />
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => router.push('/post/new')} style={[styles.publish, { backgroundColor: c.primary }]} accessibilityRole="button">
                <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Publier</Text>
              </Pressable>
            </View>
          </View>
          <Chips<PostTab>
            items={[
              { key: 'foryou', label: 'Pour toi' },
              { key: 'friends', label: 'Amis' },
              { key: 'following', label: 'Abonnements' },
              { key: 'recent', label: 'Récent' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
      }
      renderItem={({ item }) => <PostCard post={item} onDeleted={(id) => feed.setItems((xs) => xs.filter((x) => x.id !== id))} />}
      ListEmptyComponent={
        feed.status === 'loading' ? (
          <View style={{ alignItems: 'center', paddingTop: 30 }}>
            <Mascot size={90} mood="idle" label="Chargement" />
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: 10, paddingTop: 30 }}>
            <Mascot size={100} mood={feed.status === 'error' ? 'sad' : 'invite'} />
            <Text style={{ color: c.textSecondary, textAlign: 'center' }}>
              {feed.status === 'error' ? 'Impossible de charger les publications.' : tab === 'friends' ? 'Tes amis n’ont encore rien publié.' : 'Rien à afficher pour le moment.'}
            </Text>
          </View>
        )
      }
    />
  );
}

function ComposerTool({ icon, label, color, onPress }: { icon: 'image' | 'video' | 'pulse'; label: string; color: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tool, { backgroundColor: pressed ? c.surface : 'transparent' }]} accessibilityRole="button" accessibilityLabel={label}>
      <Glyph name={icon} size={20} color={color} />
      <Text style={{ fontSize: 14, fontFamily: fonts.medium, color: c.textSecondary }}>{label}</Text>
    </Pressable>
  );
}

/** Recherche Reels : mot-dièse, son, créateur ou texte. */
function ReelSearch({ initial, onClose }: { initial: string | null; onClose: () => void }) {
  const c = useTheme();
  const [q, setQ] = useState(initial ?? '');
  const [active, setActive] = useState(0);
  const results = useAsync(() => (q.trim().length >= 1 ? reelsApi.search(q.trim()) : Promise.resolve([])), q);
  const [h, setH] = useState(0);
  return (
    <Modal visible={initial !== null} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        <View style={[styles.searchBar, { borderBottomColor: c.divider }]}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fermer la recherche">
            <Glyph name="back" size={26} color={c.text} />
          </Pressable>
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder="#mot, son, créateur…"
            placeholderTextColor={c.textMuted}
            style={[styles.searchInput, { color: c.text, backgroundColor: c.surface, borderColor: c.border }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
        </View>
        {results.status === 'loading' && q ? <Text style={{ color: c.textSecondary, padding: 20 }}>Recherche…</Text> : null}
        {results.status === 'ready' && q && (results.data ?? []).length === 0 ? <Text style={{ color: c.textSecondary, padding: 20 }}>Aucun Reel pour « {q} ».</Text> : null}
        {(results.data ?? []).length && h ? (
          <FlatList
            data={results.data ?? []}
            keyExtractor={(r) => r.id}
            renderItem={({ item, index }) => (
              <ReelItem reel={item} height={h - 70} active={index === active} muted={false} onToggleMute={() => {}} onComments={() => {}} onTag={setQ} onRemoved={() => {}} />
            )}
            pagingEnabled
            getItemLayout={(_, i) => ({ length: h - 70, offset: (h - 70) * i, index: i })}
            onViewableItemsChanged={({ viewableItems }) => viewableItems[0]?.index != null && setActive(viewableItems[0].index)}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          />
        ) : null}
      </View>
    </Modal>
  );
}

/** Onglet Pulse (maquette 06) : REELS (Pour toi / Amis / Abonnements) et PUBLICATIONS. */
export function PulseScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'posts' ? 'posts' : 'reels');
  const [tab, setTab] = useState<ReelTab>('foryou');
  const [height, setHeight] = useState(0);
  const [width, setWidth] = useState(0);
  const [search, setSearch] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const headerH = insets.top + 118;

  return (
    <View style={{ flex: 1, backgroundColor: mode === 'reels' ? '#000' : c.bg }} onLayout={(e) => {
        setHeight(e.nativeEvent.layout.height);
        setWidth(e.nativeEvent.layout.width);
      }}>
      {mode === 'reels' ? (height && focused ? <ReelsFeed tab={tab} height={height} onSearch={(q) => setSearch(q)} /> : null) : <PostsFeed topInset={headerH} />}
      <View style={[styles.header, { paddingTop: insets.top + 10 }, mode === 'posts' && { backgroundColor: c.bg }]} pointerEvents="box-none">
        <View style={styles.headerRow}>
          <Wordmark size={30} color="#fff" />
          {mode === 'reels' ? (
            <Segment<ReelTab>
              items={[
                { key: 'foryou', label: 'Pour toi' },
                { key: 'friends', label: 'Amis' },
                // Maquette 06 : deux choix sur téléphone ; « Suivis » quand la place le permet.
                ...(width >= 460 ? [{ key: 'following' as const, label: 'Suivis' }] : []),
              ]}
              value={tab}
              onChange={setTab}
            />
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable onPress={() => (mode === 'reels' ? setSearch('') : router.push('/search'))} style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Rechercher">
            <Glyph name="search" size={22} color="#fff" />
          </Pressable>
        </View>
        <View style={styles.modes} accessibilityRole="tablist">
          {(
            [
              ['reels', 'REELS'],
              ['posts', 'PUBLICATIONS'],
            ] as const
          ).map(([k, label]) => (
            <Pressable key={k} onPress={() => setMode(k)} accessibilityRole="tab" aria-selected={mode === k} style={styles.modeBtn}>
              <Text style={[styles.modeText, { opacity: mode === k ? 1 : 0.6 }]}>{label}</Text>
              <View style={[styles.modeLine, { backgroundColor: mode === k ? '#AD75FF' : 'transparent' }]} />
            </Pressable>
          ))}
        </View>
      </View>
      <ReelSearch initial={search} onClose={() => setSearch(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  segment: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(40,32,60,0.75)', borderRadius: 26, padding: 4, maxWidth: 360, alignSelf: 'center' },
  segItem: { flexGrow: 1, flexShrink: 1, paddingHorizontal: 12, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  searchBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(40,32,60,0.75)', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' },
  modes: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 8 },
  modeBtn: { alignItems: 'center', paddingVertical: 4, gap: 4 },
  modeText: { color: '#fff', fontFamily: fonts.bold, fontSize: 14, letterSpacing: 1.2 },
  modeLine: { width: 26, height: 3, borderRadius: 2 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: '#0D0A17', paddingHorizontal: 30 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 22, borderRadius: 24 },
  unmute: { position: 'absolute', alignSelf: 'center', top: 150, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20 },
  composer: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 12 },
  what: { flex: 1, height: 48, borderRadius: 24, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 18 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 38, borderRadius: 19 },
  publish: { height: 38, paddingHorizontal: 18, borderRadius: 19, justifyContent: 'center' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, height: 70, borderBottomWidth: StyleSheet.hairlineWidth },
  searchInput: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1, paddingHorizontal: 18, fontSize: 16 },
});
