/**
 * Lens sur téléphone (Expo Go) : caméra du système via expo-camera, sans effets en direct.
 * Les filtres, effets de visage et l'éditeur sont disponibles dans la PWA (LensScreen.web.tsx).
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { fonts } from '@/core/theme';
import { ShareSheet, type LensResult } from './ShareSheet';

export function LensScreen() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const params = useLocalSearchParams<{ for?: string; remix?: string }>();
  const [perm, request] = useCameraPermissions();
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [result, setResult] = useState<LensResult | null>(null);
  const cam = useRef<CameraView>(null);

  if (!perm?.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Mascot size={110} mood="invite" />
        <Text style={{ color: '#fff', textAlign: 'center' }}>Ochatly a besoin de la caméra pour Lens.</Text>
        <Pressable onPress={() => void request()} style={styles.btn}>
          <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Autoriser la caméra</Text>
        </Pressable>
      </SafeAreaView>
    );
  }
  const shoot = async () => {
    const p = await cam.current?.takePictureAsync({ quality: 0.85 });
    if (!p) return;
    const blob = await (await fetch(p.uri)).blob();
    setResult({ blob, url: p.uri, kind: 'photo', width: p.width, height: p.height });
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {focused ? <CameraView ref={cam} style={StyleSheet.absoluteFill} facing={facing} /> : null}
      <SafeAreaView style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', padding: 16 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.round} accessibilityLabel="Fermer">
            <Glyph name="close" size={26} color="#fff" />
          </Pressable>
        </View>
        <View style={{ alignItems: 'center', gap: 12, paddingBottom: 24 }}>
          <Text style={styles.note}>Filtres et effets de visage : ouvre Ochatly dans le navigateur (PWA).</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 40 }}>
            <View style={{ width: 60 }} />
            <Pressable onPress={() => void shoot()} style={styles.shutter} accessibilityLabel="Prendre une photo" />
            <Pressable onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))} style={styles.round} accessibilityLabel="Retourner la caméra">
              <Glyph name="flip" size={28} color="#fff" />
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
      <ShareSheet result={result} initial={params.for} remixOf={params.remix} onClose={() => setResult(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: '#0D0A17', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 30 },
  btn: { backgroundColor: '#8545EF', paddingHorizontal: 22, height: 48, borderRadius: 24, justifyContent: 'center' },
  round: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(30,22,45,0.65)', alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 86, height: 86, borderRadius: 43, backgroundColor: '#9A5CFF', borderWidth: 6, borderColor: '#fff' },
  note: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, fontSize: 13 },
});
