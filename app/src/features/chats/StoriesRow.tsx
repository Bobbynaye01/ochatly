import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { Avatar } from '@/core/components/Avatar';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import type { Story, StoryGroup, User } from '@/data/models';

/** « Ta story » (+ pour en créer), puis les amis : anneau bleu (non vue), vert (amis proches), gris (vue). */
export function StoriesRow({ me, mine, groups }: { me: User | null; mine: Story[]; groups: StoryGroup[] }) {
  const c = useTheme();
  const hasMine = mine.length > 0;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
      <Pressable
        onPress={() => router.push(hasMine ? { pathname: '/story/[userId]', params: { userId: 'me' } } : '/story/create')}
        style={{ alignItems: 'center', gap: 6, width: 72 }}
        accessibilityRole="button"
        accessibilityLabel={hasMine ? t('myStory') : t('addToStory')}>
        <View>
          <Avatar name={me?.displayName ?? '?'} seed={me?.id ?? 'me'} size={62} uri={me?.avatarUrl} ring={hasMine ? 'unseen' : 'seen'} />
          {/* Repère visuel seulement (pas de bouton dans un bouton) : toucher le cercle suffit. */}
          <View
            style={{
              position: 'absolute',
              end: 0,
              bottom: 0,
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: c.primary,
              borderWidth: 2.5,
              borderColor: c.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Icon name="add" size={15} color="#fff" />
          </View>
        </View>
        <Text variant="tiny" tone="secondary" numberOfLines={1}>
          {t('yourStory')}
        </Text>
      </Pressable>
      {groups.map((g) => {
        const seen = g.stories.every((s) => s.seen);
        return (
          <Pressable
            key={g.userId}
            onPress={() => router.push({ pathname: '/story/[userId]', params: { userId: g.userId } })}
            style={{ alignItems: 'center', gap: 6, width: 72 }}
            accessibilityRole="button"
            accessibilityLabel={g.name}>
            <Avatar name={g.name} seed={g.userId} size={62} ring={seen ? 'seen' : g.closeFriend ? 'close' : 'unseen'} />
            <Text variant="tiny" tone={seen ? 'muted' : 'default'} numberOfLines={1}>
              {g.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
