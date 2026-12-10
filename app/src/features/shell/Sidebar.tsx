import { Image } from 'expo-image';
import { router, usePathname, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { useMe, useUnread } from '@/core/me';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { UserAvatar } from '@/features/social/ui';

const logo = require('../../../assets/brand/logo_256.png');

interface Item {
  href: Href;
  match: (p: string) => boolean;
  icon: IconName;
  active: IconName;
  label: () => string;
  badge?: boolean;
}

const ITEMS: Item[] = [
  { href: '/', match: (p) => p === '/' || p.startsWith('/chat'), icon: 'chatbubbles-outline', active: 'chatbubbles', label: () => 'Chats' },
  { href: '/stories', match: (p) => p.startsWith('/stories') || p.startsWith('/story'), icon: 'aperture-outline', active: 'aperture', label: () => 'Stories' },
  { href: '/lens', match: (p) => p.startsWith('/lens'), icon: 'camera-outline', active: 'camera', label: () => 'Lens' },
  { href: '/clubs', match: (p) => p.startsWith('/clubs') || p.startsWith('/club/'), icon: 'people-outline', active: 'people', label: () => 'Clubs' },
  { href: '/pulse', match: (p) => p.startsWith('/pulse') || p.startsWith('/post') || p.startsWith('/reel'), icon: 'albums-outline', active: 'albums', label: () => 'Pulse' },
  { href: '/search', match: (p) => p.startsWith('/search'), icon: 'search-outline', active: 'search', label: () => t('search') },
  { href: '/notifications', match: (p) => p.startsWith('/notifications'), icon: 'notifications-outline', active: 'notifications', label: () => t('notifications'), badge: true },
  { href: '/profile', match: (p) => p === '/profile', icon: 'person-circle-outline', active: 'person-circle', label: () => t('tabProfile') },
  { href: '/settings', match: (p) => p.startsWith('/settings'), icon: 'settings-outline', active: 'settings', label: () => t('settings') },
];

/** Navigation principale sur ordinateur et tablette en paysage. */
export function Sidebar() {
  const c = useTheme();
  useLang();
  const path = usePathname();
  const me = useMe();
  const unread = useUnread();
  return (
    <View style={[styles.wrap, { borderEndColor: c.divider, backgroundColor: c.bg }]} role="navigation">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 4, flexGrow: 1 }}>
        <Pressable onPress={() => router.navigate('/')} style={styles.brand} accessibilityRole="link" accessibilityLabel="Ochatly">
          <Image source={logo} style={{ width: 40, height: 40, borderRadius: 12 }} />
          <View>
            <Text style={{ fontFamily: fonts.extrabold, fontSize: 22, letterSpacing: -0.6, color: c.text }}>Ochatly</Text>
            <Text variant="tiny" tone="muted">Connect. Create. Grow.</Text>
          </View>
        </Pressable>
        {ITEMS.map((it) => {
          const on = it.match(path);
          return (
            <Pressable
              key={String(it.href)}
              onPress={() => router.navigate(it.href)}
              accessibilityRole="link"
              aria-current={on ? 'page' : undefined}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.item,
                { backgroundColor: on ? `${c.primary}26` : pressed || hovered ? c.surface : 'transparent' },
              ]}>
              <Icon name={on ? it.active : it.icon} size={23} color={on ? c.primaryLighter : c.textSecondary} />
              <Text style={{ flex: 1, color: on ? c.text : c.textSecondary, fontFamily: on ? fonts.bold : fonts.medium, fontSize: 16 }}>{it.label()}</Text>
              {it.badge && unread > 0 ? (
                <View style={[styles.badge, { backgroundColor: c.alert }]}>
                  <Text style={{ color: '#fff', fontSize: 11, fontFamily: fonts.bold }}>{unread > 99 ? '99+' : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => router.push('/post/new')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.publish, { backgroundColor: c.primary, opacity: pressed ? 0.9 : 1 }, blueShadow(0.8)]}>
          <Icon name="add" size={22} color="#fff" />
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 16 }}>{t('newPost')}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {me ? (
          <Pressable onPress={() => router.navigate('/profile')} style={({ pressed }) => [styles.me, { backgroundColor: pressed ? c.surface : 'transparent' }]}>
            <UserAvatar user={me} size={38} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="small" numberOfLines={1} style={{ fontFamily: fonts.bold, color: c.text }}>{me.displayName}</Text>
              <Text variant="tiny" tone="muted" numberOfLines={1}>{me.username ? `@${me.username}` : me.email}</Text>
            </View>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 264, borderEndWidth: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 12, marginBottom: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 48, paddingHorizontal: 14, borderRadius: radius.pill },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  publish: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: radius.pill, marginTop: 14 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, marginTop: 12 },
});
