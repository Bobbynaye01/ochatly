import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { Glyph } from '@/core/brand/icons';
import { mediaSrc } from '@/core/config';

/** Logo rond d'un club : image, ou icône groupe sur dégradé violet. */
export function ClubLogo({ uri, size = 92, official = false }: { uri: string | null; size?: number; official?: boolean }) {
  const src = mediaSrc(uri);
  if (src) {
    return <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#221D30' }} contentFit="cover" transition={120} />;
  }
  return (
    <LinearGradient
      colors={official ? ['#2A2340', '#171322'] : ['#5B2FB0', '#3B2466']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      {official ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size, borderWidth: size * 0.08, borderColor: '#fff' }} />
          <View style={{ width: size * 0.1, height: size * 0.1, borderRadius: size, backgroundColor: '#AD75FF', marginLeft: 2 }} />
        </View>
      ) : (
        <Glyph name="clubs" size={size * 0.46} color="#fff" weight={1.8} />
      )}
    </LinearGradient>
  );
}
