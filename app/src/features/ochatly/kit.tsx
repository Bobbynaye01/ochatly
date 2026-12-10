import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { NATIVE_DRIVER } from '@/core/animation';
import { flameTier, FlameGlyph, Glyph, type GlyphName } from '@/core/brand/icons';
import { Wordmark } from '@/core/brand/Wordmark';
import { mediaSrc } from '@/core/config';
import { useMe } from '@/core/me';
import { useReducedMotion } from '@/core/motion';
import { fonts, useTheme } from '@/core/theme';
import { Text } from '@/core/components/Text';

/** Dégradé des anneaux de story non vue (pêche → rose → violet, comme les maquettes). */
export const STORY_RING = ['#FFB38A', '#FF6FA8', '#B062FF', '#8545EF'] as const;

const AVATAR_GRADIENTS: [string, string][] = [
  ['#8545EF', '#CBA8FF'],
  ['#B04BFF', '#6A2FD0'],
  ['#FF6FA8', '#FF9A5A'],
  ['#1FB98A', '#3DD9A0'],
  ['#FF8A2A', '#FF4D6E'],
  ['#5B2BB8', '#AD75FF'],
];

/** Photo de profil ronde (initiales sur dégradé sans photo). Anneau de story en option. */
export function Face({
  name,
  seed,
  uri,
  size = 56,
  ring = null,
  shape = 'round',
  style,
}: {
  name: string;
  seed: string;
  uri?: string | null;
  size?: number;
  ring?: 'story' | 'seen' | 'me' | 'violet' | null;
  shape?: 'round' | 'squircle';
  style?: ViewStyle;
}) {
  const c = useTheme();
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const initials = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  const br = shape === 'round' ? size / 2 : size * 0.3;
  const src = mediaSrc(uri);
  const face = src ? (
    <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: br, backgroundColor: c.surface }} contentFit="cover" transition={150} />
  ) : (
    <LinearGradient
      colors={AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: br, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: size * 0.36, lineHeight: size * 0.44 }}>{initials || '·'}</Text>
    </LinearGradient>
  );
  if (!ring) return <View style={style}>{face}</View>;
  const pad = Math.max(3, size * 0.055);
  const outer = size + pad * 2 + 4;
  const colors: readonly [string, string, ...string[]] =
    ring === 'story' ? STORY_RING : ring === 'seen' ? [c.border, c.border] : [c.primaryLight, c.primary];
  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ width: outer, height: outer, borderRadius: shape === 'round' ? outer / 2 : br + pad + 2, alignItems: 'center', justifyContent: 'center' }, style]}>
      <View style={{ padding: pad, borderRadius: shape === 'round' ? outer : br + pad, backgroundColor: c.bg }}>{face}</View>
    </LinearGradient>
  );
}

/** Bouton rond (fond de surface), icône au trait. */
export function RoundButton({
  icon,
  label,
  onPress,
  size = 42,
  tone = 'surface',
  iconSize,
}: {
  icon: GlyphName;
  label: string;
  onPress?: () => void;
  size?: number;
  tone?: 'surface' | 'primary' | 'glass';
  iconSize?: number;
}) {
  const c = useTheme();
  const bg = tone === 'primary' ? c.primary : tone === 'glass' ? 'rgba(20,14,34,0.55)' : c.surface;
  // Fond clair en mode clair : l'icône prend la couleur du texte (sinon blanc sur blanc).
  const fg = tone === 'surface' ? c.text : '#fff';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] },
      ]}>
      <Glyph name={icon} size={iconSize ?? size * 0.46} color={fg} weight={2} />
    </Pressable>
  );
}

/** En-tête des onglets : logotype, bouton « + » (menu de création) et photo du compte. */
export function TopHeader({ onPlus }: { onPlus: () => void }) {
  const me = useMe();
  return (
    <View style={styles.top}>
      <Wordmark size={28} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RoundButton icon="plus" label="Créer" onPress={onPlus} />
        <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Mon profil">
          <Face name={me?.displayName ?? '·'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={38} ring="violet" />
        </Pressable>
      </View>
    </View>
  );
}

export function SectionHeader({ title, count, action, onAction }: { title: string; count?: number; action?: string; onAction?: () => void }) {
  const c = useTheme();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>
        {title}
        {count !== undefined ? <Text style={[styles.sectionTitle, { color: c.textSecondary, fontFamily: fonts.semibold }]}> ({count})</Text> : null}
      </Text>
      {action ? (
        <Text onPress={onAction} accessibilityRole="button" style={{ color: c.primary, fontFamily: fonts.semibold, fontSize: 14 }}>
          {action}
        </Text>
      ) : null}
    </View>
  );
}

/** Champ de recherche en pilule (bordure fine), comme dans les maquettes. */
export function SearchField({ value, onChange, placeholder, onFocus }: { value: string; onChange: (v: string) => void; placeholder: string; onFocus?: () => void }) {
  const c = useTheme();
  return (
    <View style={[styles.search, { borderColor: c.border, backgroundColor: `${c.surface}99` }]}>
      <Glyph name="search" size={18} color={c.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={placeholder}
        style={[styles.searchInput, { color: c.text }]}
        returnKeyType="search"
      />
      {value ? (
        <Pressable onPress={() => onChange('')} accessibilityLabel="Effacer" hitSlop={8}>
          <Glyph name="close" size={18} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Filtres en pilules ; l'actif est violet plein. `badge` : petit compteur violet. */
export function Chips<T extends string>({
  items,
  value,
  onChange,
  stretch = false,
}: {
  items: { key: T; label: string; badge?: number }[];
  value: T;
  onChange: (k: T) => void;
  stretch?: boolean;
}) {
  const c = useTheme();
  const row = items.map((it) => {
    const active = it.key === value;
    return (
      <Pressable
        key={it.key}
        onPress={() => onChange(it.key)}
        accessibilityRole="tab"
        aria-selected={active}
        style={[styles.chip, stretch && { flexGrow: 1, flexShrink: 1, paddingHorizontal: 10 }, { backgroundColor: active ? c.primary : c.surface }]}>
        <Text numberOfLines={1} style={{ color: active ? '#fff' : c.text, fontFamily: active ? fonts.semibold : fonts.medium, fontSize: 14, flexShrink: 1 }}>
          {it.label}
        </Text>
        {it.badge ? <Badge n={it.badge} /> : null}
      </Pressable>
    );
  });
  if (stretch) return <View style={{ flexDirection: 'row', gap: 10 }}>{row}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {row}
    </ScrollView>
  );
}

export function Badge({ n, size = 20 }: { n: number; size?: number }) {
  const c = useTheme();
  return (
    <View style={{ minWidth: size, height: size, borderRadius: size / 2, paddingHorizontal: 6, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: size * 0.56, lineHeight: size * 0.75 }}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

/** Flamme + jours. Clignote doucement quand elle risque de s'éteindre aujourd'hui. */
export function FlameCount({ days, atRisk = false, size = 20 }: { days: number; atRisk?: boolean; size?: number }) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!atRisk || reduce) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [atRisk, reduce, pulse]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLabel={`Flamme : ${days} jour${days > 1 ? 's' : ''}${atRisk ? ', à entretenir aujourd’hui' : ''}`}>
      <Animated.View style={{ opacity: pulse }}>
        <FlameGlyph size={size} tier={flameTier(days)} />
      </Animated.View>
      <Text style={{ color: c.textSecondary, fontFamily: fonts.medium, fontSize: size * 0.85 }}>{days}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 42, borderRadius: 21, borderWidth: 1, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, height: 40, outlineStyle: 'none' } as object,
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, paddingHorizontal: 16, borderRadius: 17 },
});
