import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { mediaSrc } from '@/core/config';
import { useMe } from '@/core/me';
import { fonts, useTheme } from '@/core/theme';
import { storiesApi, storyNav, type StoryGroupItem } from '@/data/stories';
import { createMenu } from './createMenu';
import { Chips, Face, SectionHeader, TopHeader } from './kit';
import { agoLong } from './time';

type Tab = 'friends' | 'discover';

/** Vignette verticale d'une personne : dernière story, anneau, nom, heure. */
function StoryTile({ g, width, onPress }: { g: StoryGroupItem; width: number; onPress: () => void }) {
  const c = useTheme();
  const last = g.stories[g.stories.length - 1];
  const thumb = mediaSrc(last.mediaUrl);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Stories de ${g.user.displayName}`} style={({ pressed }) => [{ width, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <View style={[styles.tile, { width, height: width * 1.6, backgroundColor: c.surface, borderColor: g.allSeen ? c.border : c.primary }]}>
        {last.isVideo ? (
          <LinearGradient colors={['#3B2466', '#171322']} style={StyleSheet.absoluteFill}>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="play" size={40} color="#ffffffcc" />
            </View>
          </LinearGradient>
        ) : (
          <Image source={{ uri: thumb ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        )}
        <LinearGradient colors={['transparent', 'rgba(8,5,16,0.85)']} style={styles.tileShade} />
        <View style={styles.tileAvatar}>
          <Face name={g.user.displayName} seed={g.user.id} uri={g.user.avatarUrl} size={40} ring={g.allSeen ? 'seen' : 'story'} />
        </View>
        <View style={styles.tileText}>
          <Text numberOfLines={1} style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 15 }}>
            {g.user.displayName}
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>
            {agoLong(g.latestAt)} · {g.stories.length}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/** Onglet Stories : ma story, celles de mes amis, et les stories publiques à découvrir. */
export function StoriesHome() {
  const c = useTheme();
  const me = useMe();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('friends');
  const [refreshing, setRefreshing] = useState(false);
  const data = useAsync(() => Promise.all([storiesApi.feed(), storiesApi.discover().catch(() => [])]));
  const [feed = { mine: null, friends: [] }, discover = []] = data.data ?? [];
  const first = useRef(true);
  const { refresh } = data;
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      refresh();
    }, [refresh]),
  );
  const list = tab === 'friends' ? feed.friends : discover;
  const cols = Math.min(4, Math.max(2, Math.floor((Math.min(width, 900) - 40) / 170)));
  const tileW = (Math.min(width, 900) - 40 - (cols - 1) * 12) / cols;
  const open = (groups: StoryGroupItem[], i: number) => {
    storyNav.set(groups.slice(i));
    router.push({ pathname: '/story/[userId]', params: { userId: groups[i].user.id } });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32, gap: 20, maxWidth: 900, width: '100%', alignSelf: 'center' }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.primary}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.resolve(refresh()).finally(() => setRefreshing(false));
            }}
          />
        }>
        <TopHeader onPlus={createMenu.open} />
        <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 4 }}>
          <Text style={{ fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 }}>Stories</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14 }}>Des moments qui disparaissent après 24 h.</Text>
        </View>

        <Pressable
          onPress={() => (feed.mine ? open([feed.mine], 0) : router.push('/lens?for=story'))}
          style={[styles.mine, { backgroundColor: c.surface, borderColor: c.border }]}
          accessibilityRole="button">
          <View>
            <Face name={me?.displayName ?? '·'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={60} ring={feed.mine ? 'violet' : null} />
            <View style={[styles.plus, { backgroundColor: c.primary, borderColor: c.surface }]}>
              <Glyph name="plus" size={14} color="#fff" weight={2.6} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 18 }}>Ma story</Text>
            <Text style={{ color: c.textSecondary, fontSize: 14 }}>
              {feed.mine ? `${feed.mine.stories.length} en ligne · touchez pour voir qui l’a vue` : 'Partage une photo ou une vidéo avec tes amis'}
            </Text>
          </View>
          <Pressable onPress={() => router.push('/lens?for=story')} hitSlop={8} style={[styles.camBtn, { backgroundColor: c.primary }]} accessibilityLabel="Nouvelle story">
            <Glyph name="camera" size={22} color="#fff" />
          </Pressable>
        </Pressable>

        <View style={{ paddingHorizontal: 20 }}>
          <Chips<Tab>
            items={[
              { key: 'friends', label: 'Amis', badge: feed.friends.filter((g) => !g.allSeen).length || undefined },
              { key: 'discover', label: 'Découvrir' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          <SectionHeader title={tab === 'friends' ? 'Stories de tes amis' : 'Stories publiques'} count={list.length} />
        </View>
        {data.status === 'loading' ? (
          <View style={{ alignItems: 'center', paddingTop: 20 }}>
            <Mascot size={90} mood="idle" label="Chargement" />
          </View>
        ) : list.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 30 }}>
            <Mascot size={110} mood="invite" />
            <Text style={{ fontFamily: fonts.bold, fontSize: 18 }}>{tab === 'friends' ? 'Aucune story pour le moment' : 'Rien à découvrir pour l’instant'}</Text>
            <Text style={{ color: c.textSecondary, textAlign: 'center' }}>
              {tab === 'friends' ? 'Quand tes amis publient, leurs stories apparaissent ici pendant 24 h.' : 'Les stories publiques des autres membres apparaîtront ici.'}
            </Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 }}>
            {list.map((g, i) => (
              <StoryTile key={g.user.id} g={g} width={tileW} onPress={() => open(list, i)} />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  mine: { marginHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 24, borderWidth: 1 },
  plus: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  camBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tile: { borderRadius: 22, overflow: 'hidden', borderWidth: 2 },
  tileShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '50%' },
  tileAvatar: { position: 'absolute', left: 10, top: 10 },
  tileText: { position: 'absolute', left: 12, right: 12, bottom: 12 },
});
