import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { fonts, radius as R, useTheme } from '../theme';
import { Text } from './Text';

// Dégradés bleu nuit / bleu / rose / vert / orange, choisis de façon stable selon l'identifiant.
const GRADIENTS: [string, string][] = [
  ['#8545EF', '#CBA8FF'],
  ['#B04BFF', '#8545EF'],
  ['#FF5C7A', '#FF8A3D'],
  ['#1FB98A', '#3DD9A0'],
  ['#FF8A00', '#FF3D6E'],
  ['#5B2BB8', '#AD75FF'],
];

export type StoryRing = 'unseen' | 'close' | 'seen' | null;

/**
 * Avatar à initiales sur dégradé : rond pour les personnes, carré arrondi (17) pour
 * les groupes et communautés. Anneau de story et pastille « en ligne » en option.
 */
export function Avatar({
  name,
  seed,
  size = 52,
  shape = 'round',
  ring = null,
  online = false,
  uri,
}: {
  name: string;
  seed: string;
  size?: number;
  shape?: 'round' | 'square';
  ring?: StoryRing;
  online?: boolean;
  uri?: string | null;
}) {
  const c = useTheme();
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const colors = GRADIENTS[h % GRADIENTS.length];
  const initials = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w)) // ignore « – », « · », chiffres…
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  const br = shape === 'round' ? size / 2 : (R.avatarGroup * size) / 52;
  const ringColor = ring === 'unseen' ? c.primary : ring === 'close' ? c.online : ring === 'seen' ? c.border : null;
  const gap = ring ? 3 : 0;
  const outer = size + (ring ? 2 * (gap + 2.5) : 0);

  const face = uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: br }} contentFit="cover" transition={150} />
  ) : (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: br, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: size * 0.36, lineHeight: size * 0.44 }}>
        {initials}
      </Text>
    </LinearGradient>
  );

  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      {ringColor ? (
        <View
          style={{
            position: 'absolute',
            width: outer,
            height: outer,
            borderRadius: shape === 'round' ? outer / 2 : br + gap + 2.5,
            borderWidth: 2.5,
            borderColor: ringColor,
          }}
        />
      ) : null}
      {face}
      {online ? (
        <View
          accessibilityLabel="en ligne"
          style={{
            position: 'absolute',
            end: ring ? gap + 1 : 0,
            bottom: ring ? gap + 1 : 0,
            width: size * 0.28,
            height: size * 0.28,
            borderRadius: size,
            backgroundColor: c.online,
            borderWidth: 2.5,
            borderColor: c.bg,
          }}
        />
      ) : null}
    </View>
  );
}
