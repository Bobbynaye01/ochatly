import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';
import { Icon } from '@/core/components/Icon';

/** Téléphone : la vidéo s'ouvre dans le lecteur du système (pas de lecteur natif embarqué pour l'instant). */
export function VideoPlayer({ uri, height }: { uri: string; height: number }) {
  return (
    <Pressable onPress={() => void WebBrowser.openBrowserAsync(uri)} accessibilityRole="button" accessibilityLabel="Lire la vidéo">
      <View style={{ height, borderRadius: 14, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="play-circle" size={56} color="#fff" />
      </View>
    </Pressable>
  );
}
