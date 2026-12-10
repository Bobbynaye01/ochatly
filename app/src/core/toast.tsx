import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, Animated, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './components/Text';
import { radius, useTheme } from './theme';

let current: { id: number; text: string } | null = null;
let seq = 0;
const listeners = new Set<() => void>();

/** Petit message éphémère en bas de l'écran (« Lien copié »). */
export function toast(text: string) {
  current = { id: ++seq, text };
  listeners.forEach((l) => l());
}

export function ToastHost() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const msg = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  const [opacity] = useState(() => new Animated.Value(0));
  // Identifiant du message déjà effacé : le texte affiché se déduit du dernier message reçu.
  const [hiddenId, setHiddenId] = useState(0);
  useEffect(() => {
    if (!msg) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => setHiddenId(msg.id));
    }, 2400);
    return () => clearTimeout(timer);
  }, [msg, opacity]);
  const shown = msg && msg.id !== hiddenId ? msg.text : null;
  if (!shown) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      role="status"
      style={[styles.toast, { bottom: insets.bottom + 96, opacity, backgroundColor: c.text }]}>
      <Text variant="small" style={{ color: c.bg, textAlign: 'center' }}>
        {shown}
      </Text>
    </Animated.View>
  );
}

/** Confirmation oui / non, sur téléphone comme dans le navigateur. */
export function confirm(message: string, okLabel = 'OK', cancelLabel = 'Annuler'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(message) ?? false);
  return new Promise((resolve) =>
    Alert.alert(message, undefined, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 420,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.pill,
    zIndex: 1000,
  },
});
