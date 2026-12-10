import type { Device, NotificationSettings, PrivacySettings, ProfileOverview, User } from '../models';
import { memberships, takenUsernames } from './data';
import { mockFriends } from './social';

const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

let me: User = { id: 'u-me', displayName: 'Ahmed Salem', username: 'ahmed.salem', bio: null, avatarUrl: null, status: 'En révision' };
let privacy: PrivacySettings = {
  whoCanMessage: 'everyone',
  whoSeesStories: 'friends',
  whoSeesOnline: 'friends',
  whoSeesFlames: 'friends',
  readReceipts: true,
};
let notifications: NotificationSettings = {
  messages: true,
  groups: true,
  mentions: true,
  streaks: true,
  closeStories: true,
  preview: true,
  mutedMentionCommunities: ['city-nkc'],
};
let devices: Device[] = [
  { id: 'd-1', name: 'Cet appareil', lastActiveAt: ago(0), current: true },
  { id: 'd-2', name: 'Samsung Galaxy A14', lastActiveAt: ago(60 * 26), current: false },
  { id: 'd-3', name: 'Navigateur · Chrome', lastActiveAt: ago(60 * 24 * 6), current: false },
];

export const mockProfile = {
  isUsernameAvailable: (u: string) => delay(u === me.username || !takenUsernames.has(u.toLowerCase()), 380),
  saveProfile(input: { displayName: string; username: string; bio: string | null; avatarUri: string | null; status?: string | null }) {
    me = {
      ...me,
      displayName: input.displayName,
      username: input.username,
      bio: input.bio,
      avatarUrl: input.avatarUri,
      status: input.status === undefined ? me.status : input.status,
    };
    return delay({ ...me }, 450);
  },
  async overview(): Promise<ProfileOverview> {
    const [friends, flames] = await Promise.all([mockFriends.friends(), mockFriends.flames()]);
    return {
      user: { ...me },
      friends: friends.length,
      flames: flames.length,
      bestFlame: flames.reduce((m, f) => Math.max(m, f.best), 0),
      communities: memberships.length,
    };
  },
  privacy: () => delay({ ...privacy }, 250),
  setPrivacy(patch: Partial<PrivacySettings>) {
    privacy = { ...privacy, ...patch };
    return delay({ ...privacy }, 150);
  },
  notifications: () => delay({ ...notifications }, 250),
  setNotifications(patch: Partial<NotificationSettings>) {
    notifications = { ...notifications, ...patch };
    return delay({ ...notifications }, 150);
  },
  devices: () => delay(devices.map((d) => ({ ...d })), 300),
  revokeDevice(id: string) {
    devices = devices.filter((d) => d.id !== id || d.current);
    return delay(undefined, 250);
  },
  deleteAccount: () => delay(undefined, 600),
};
