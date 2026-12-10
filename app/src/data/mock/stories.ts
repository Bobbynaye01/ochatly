import type { NewStory, Story, StoryGroup, StoryViewer } from '../models';
import { ME } from './conversation';

// Stories fictives : photos libres de droits (picsum), avec miniature floue (blurhash).
const H = 3600_000;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const expires = (h: number) => new Date(Date.now() + (24 - h) * H).toISOString();

let n = 0;
function story(userId: string, seed: string, hoursAgo: number, p: Partial<Story> = {}): Story {
  return {
    id: `s-${++n}`,
    userId,
    media: { uri: `https://picsum.photos/seed/${seed}/720/1280`, width: 720, height: 1280, blurhash: 'L9AS}j^-0K9F%L%2-;M{~q%2xuRj' },
    text: null,
    audience: 'everyone',
    createdAt: ago(hoursAgo),
    expiresAt: expires(hoursAgo),
    seen: false,
    ...p,
  };
}

const groups: StoryGroup[] = [
  {
    userId: 'u-mariem',
    name: 'Mariem',
    closeFriend: true,
    stories: [
      story('u-mariem', 'ohchatly-plage', 5, { text: { value: 'Coucher de soleil à Nouakchott', x: 0.5, y: 0.7, color: '#FFFFFF', background: true } }),
      story('u-mariem', 'ohchatly-the', 2, { audience: 'close', text: { value: 'Le thé de 17 h ☕', x: 0.5, y: 0.25, color: '#FFFFFF', background: false } }),
    ],
  },
  { userId: 'u-sidi', name: 'Sidi', closeFriend: false, stories: [story('u-sidi', 'ohchatly-match', 1, { text: { value: 'Allez les Mourabitounes !', x: 0.5, y: 0.8, color: '#FFFFFF', background: true } })] },
  { userId: 'u-khadijetou', name: 'Khadijetou', closeFriend: true, stories: [story('u-khadijetou', 'ohchatly-livres', 7, { audience: 'close' })] },
  { userId: 'u-cheikh', name: 'Cheikh', closeFriend: false, stories: [story('u-cheikh', 'ohchatly-desert', 9, { seen: true })] },
  {
    userId: 'u-aminetou',
    name: 'Aminetou',
    closeFriend: false,
    stories: [story('u-aminetou', 'ohchatly-marche', 12, { seen: true }), story('u-aminetou', 'ohchatly-ville', 11, { seen: true })],
  },
  { userId: 'u-yahya', name: 'Yahya', closeFriend: false, stories: [story('u-yahya', 'ohchatly-code', 15, { seen: true })] },
];

const mine: (Story & { publishedAt: number })[] = [];
const POSSIBLE_VIEWERS = [
  { userId: 'u-mariem', name: 'Mariem Mint Ahmed', reaction: '❤️' },
  { userId: 'u-sidi', name: 'Sidi Ould Mohamed', reaction: null },
  { userId: 'u-khadijetou', name: 'Khadijetou Brahim', reaction: '😂' },
  { userId: 'u-cheikh', name: 'Cheikh Diallo', reaction: null },
  { userId: 'u-yahya', name: 'Yahya Ould Ely', reaction: null },
];
const CLOSE = new Set(['u-mariem', 'u-khadijetou']);
const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const unseen = (g: StoryGroup) => g.stories.some((s) => !s.seen);

export const mockStories = {
  feed: () =>
    delay(
      [...groups]
        .sort((a, b) => Number(unseen(b)) - Number(unseen(a)))
        .map((g) => ({ ...g, stories: g.stories.map((s) => ({ ...s })) })),
      350,
    ),
  markSeen(storyId: string) {
    for (const g of groups) for (const s of g.stories) if (s.id === storyId) s.seen = true;
    return delay(undefined, 50);
  },
  reply: () => delay(undefined, 300),
  react: () => delay(undefined, 150),
  mine: () => delay(mine.map(({ publishedAt: _p, ...s }) => ({ ...s })), 250),
  /** Les vues arrivent petit à petit après la publication (une toutes les 4 s). */
  viewers(storyId: string): Promise<StoryViewer[]> {
    const s = mine.find((x) => x.id === storyId);
    if (!s) return delay([], 200);
    const count = Math.min(POSSIBLE_VIEWERS.length, Math.floor((Date.now() - s.publishedAt) / 4000) + 1);
    return delay(
      POSSIBLE_VIEWERS.filter((v) => s.audience === 'everyone' || CLOSE.has(v.userId))
        .slice(0, count)
        .map((v, i) => ({ ...v, viewedAt: new Date(s.publishedAt + (i + 1) * 4000).toISOString() })),
      250,
    );
  },
  publish(input: NewStory): Promise<Story> {
    const s = { ...story(ME, 'mine', 0, { media: input.media, text: input.text, audience: input.audience, seen: true }), publishedAt: Date.now() };
    mine.push(s);
    const { publishedAt: _p, ...out } = s;
    return delay(out, 600);
  },
  remove(storyId: string) {
    const i = mine.findIndex((s) => s.id === storyId);
    if (i >= 0) mine.splice(i, 1);
    return delay(undefined, 200);
  },
};
