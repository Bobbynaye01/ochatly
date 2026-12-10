import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { mediaSrc } from '@/core/config';
import { t } from '@/core/i18n';
import { CONTENT_MAX, useIsWide } from '@/core/layout';
import { fonts, radius, useTheme } from '@/core/theme';
import type { UserCard } from '@/data/social';

/** Colonne centrée : pleine largeur sur téléphone, 640 px au plus sur ordinateur. */
export function Column({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }, style]}>{children}</View>;
}

/** Écran avec en-tête (retour, titre, actions) et zone sûre du haut. */
export function Screen({
  title,
  back = true,
  right,
  children,
  scroll = false,
}: {
  title?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <Column style={styles.header}>
        {back ? <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
        {title ? (
          <Text variant="heading" numberOfLines={1} style={{ flex: 1 }} role="heading">
            {title}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {right}
      </Column>
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
          <Column style={{ paddingHorizontal: 16 }}>{children}</Column>
        </ScrollView>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  badge,
  color,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: number;
  color?: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: pressed ? c.bar : c.surface }]}>
      <Icon name={icon} size={21} color={color ?? c.text} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: c.alert, borderColor: c.bg }]}>
          <Text style={{ color: '#fff', fontSize: 10, fontFamily: fonts.bold, lineHeight: 13 }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Pastille « Démo » : contenu fictif créé pour la démonstration. */
export function DemoBadge() {
  const c = useTheme();
  return (
    <View style={[styles.demo, { borderColor: `${c.flame}66`, backgroundColor: `${c.flame}1A` }]} accessibilityLabel={t('demoBadge')}>
      <Text style={{ color: c.flame, fontSize: 10, lineHeight: 14, fontFamily: fonts.bold, letterSpacing: 0.4 }}>{t('demoBadge').toUpperCase()}</Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
}) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      aria-pressed={onPress ? !!active : undefined}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? c.primary : c.surface,
          borderColor: active ? c.primary : c.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      {icon ? <Icon name={icon} size={15} color={active ? '#fff' : c.textSecondary} /> : null}
      <Text variant="small" style={{ color: active ? '#fff' : c.textSecondary, fontFamily: fonts.semibold }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function UserAvatar({ user, size = 44 }: { user: Pick<UserCard, 'id' | 'displayName' | 'avatarUrl'>; size?: number }) {
  return <Avatar name={user.displayName} seed={user.id} uri={mediaSrc(user.avatarUrl)} size={size} />;
}

/** Ligne personne : avatar, nom, titre ; toucher ouvre le profil. */
export function UserRow({ user, right, subtitle }: { user: UserCard; right?: ReactNode; subtitle?: string | null }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={() => router.push(`/u/${user.id}`)}
      accessibilityRole="link"
      style={({ pressed }) => [styles.userRow, { backgroundColor: pressed ? c.surface : 'transparent' }]}>
      <UserAvatar user={user} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
            {user.displayName}
          </Text>
          {user.isDemo ? <DemoBadge /> : null}
        </View>
        {(subtitle ?? user.headline) ? (
          <Text variant="small" tone="muted" numberOfLines={1}>
            {subtitle ?? user.headline}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

/** Bloc gris animé affiché pendant le chargement (squelette). */
export function Skeleton({ width, height, round, style }: { width?: number | `${number}%`; height: number; round?: boolean; style?: ViewStyle }) {
  const c = useTheme();
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      style={[
        { width: width ?? '100%', height, borderRadius: round ? height / 2 : 10, backgroundColor: c.surface, opacity: pulse },
        style,
      ]}
    />
  );
}

export function PostSkeleton() {
  const c = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: c.surface + '66', borderColor: c.divider, gap: 12 }]} aria-busy>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Skeleton width={44} height={44} round />
        <View style={{ flex: 1, gap: 6 }}>
          <Skeleton width="45%" height={12} />
          <Skeleton width="30%" height={10} />
        </View>
      </View>
      <Skeleton height={12} />
      <Skeleton width="85%" height={12} />
      <Skeleton width="60%" height={12} />
    </View>
  );
}

export interface SheetAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  destructive?: boolean;
}

/** Menu d'actions qui monte du bas (téléphone) ou s'ouvre au centre (ordinateur). */
export function ActionSheet({ visible, onClose, actions, title }: { visible: boolean; onClose: () => void; actions: SheetAction[]; title?: string }) {
  const c = useTheme();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('close')} />
      <View
        style={[
          wide ? styles.sheetWide : styles.sheet,
          { backgroundColor: c.surface, borderColor: c.border, paddingBottom: wide ? 8 : insets.bottom + 8 },
        ]}>
        {title ? (
          <Text variant="small" tone="muted" style={{ textAlign: 'center', paddingVertical: 10 }}>
            {title}
          </Text>
        ) : null}
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            onPress={() => {
              onClose();
              a.onPress();
            }}
            style={({ pressed }) => [styles.sheetRow, { backgroundColor: pressed ? c.bar : 'transparent' }]}>
            <Icon name={a.icon} size={22} color={a.destructive ? c.alert : c.text} />
            <Text style={{ color: a.destructive ? c.alert : c.text }}>{a.label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={onClose} accessibilityRole="button" style={[styles.sheetRow, { justifyContent: 'center' }]}>
          <Text tone="secondary" style={{ fontFamily: fonts.semibold }}>
            {t('cancel')}
          </Text>
        </Pressable>
      </View>
    </Modal>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 10 }}>
      <Text variant="tiny" tone="muted" style={{ flex: 1, textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold }}>
        {children}
      </Text>
      {right}
    </View>
  );
}

export const cardStyle = (c: ReturnType<typeof useTheme>): ViewStyle => ({
  backgroundColor: c.surface,
  borderColor: c.divider,
  borderWidth: 1,
  borderRadius: radius.card,
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demo: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.pill, borderWidth: 1 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 14 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, marginBottom: 12 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(5,8,20,0.55)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, paddingTop: 8 },
  sheetWide: { position: 'absolute', alignSelf: 'center', top: '30%', width: 380, borderRadius: 20, borderWidth: 1, paddingTop: 8 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22, height: 54 },
});
