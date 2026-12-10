import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NATIVE_DRIVER } from '@/core/animation';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { useReducedMotion } from '@/core/motion';
import { fonts, useTheme } from '@/core/theme';
import { createMenu, useCreateMenuOpen } from './createMenu';

const ITEMS: { icon: GlyphName; title: string; body: string; href: Href; colors: string }[] = [
  { icon: 'chats', title: 'Nouvelle discussion', body: 'Écrire à un ami', href: '/new', colors: '#8545EF' },
  { icon: 'stories', title: 'Nouvelle story', body: 'Visible 24 h', href: '/lens?for=story', colors: '#FF6FA8' },
  { icon: 'pulse', title: 'Nouvelle publication', body: 'Texte, photos, sondage…', href: '/post/new', colors: '#3D8BFF' },
  { icon: 'video', title: 'Nouveau Reel', body: 'Vidéo verticale courte', href: '/lens?for=reel', colors: '#FF8A2A' },
  { icon: 'group', title: 'Nouveau groupe', body: 'Discussion entre amis', href: '/group/new', colors: '#1FB98A' },
  { icon: 'clubs', title: 'Nouveau club', body: 'Communauté publique ou privée', href: '/club/new', colors: '#AD75FF' },
];

/** Panneau coulissant du bouton « + » : tout ce qu'on peut créer. */
export function CreateSheet() {
  const c = useTheme();
  const open = useCreateMenuOpen();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  const [visible, setVisible] = useState(false);
  if (open && !visible) setVisible(true);

  useEffect(() => {
    if (!visible) return;
    Animated.timing(v, {
      toValue: open ? 1 : 0,
      duration: reduce ? 0 : open ? 320 : 200,
      easing: open ? Easing.out(Easing.back(1.1)) : Easing.in(Easing.quad),
      useNativeDriver: NATIVE_DRIVER,
    }).start(({ finished }) => {
      if (finished && !open) setVisible(false);
    });
  }, [open, visible, v, reduce]);

  const go = (href: Href) => {
    createMenu.close();
    router.push(href);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={createMenu.close} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,4,12,0.62)', opacity: v }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={createMenu.close} accessibilityLabel="Fermer" />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: c.bg2,
            borderColor: c.border,
            paddingBottom: insets.bottom + 18,
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [520, 0] }) }],
          },
        ]}>
        <View style={[styles.grabber, { backgroundColor: c.border }]} />
        <Text style={styles.title}>Créer</Text>
        <View style={styles.grid}>
          {ITEMS.map((it, i) => (
            <Animated.View
              key={it.title}
              style={{
                width: '48%',
                opacity: v,
                transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [30 + i * 8, 0] }) }],
              }}>
              <Pressable
                onPress={() => go(it.href)}
                accessibilityRole="button"
                accessibilityLabel={it.title}
                style={({ pressed }) => [styles.item, { backgroundColor: c.surface, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <View style={[styles.icon, { backgroundColor: it.colors }]}>
                  <Glyph name={it.icon} size={24} color="#fff" weight={2} />
                </View>
                <Text style={styles.itemTitle}>{it.title}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 13 }}>{it.body}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxWidth: 640,
    alignSelf: 'center',
    width: '100%',
  },
  grabber: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  title: { fontFamily: fonts.bold, fontSize: 22, marginBottom: 14, marginLeft: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  item: { borderRadius: 22, padding: 16, gap: 4, minHeight: 124 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 16 },
});
