import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Adresse du serveur. Par défaut, on reprend l'adresse IP de l'ordinateur qui fait tourner
 * Expo : un téléphone sur le même Wi-Fi trouve le serveur sans réglage.
 * En production : EXPO_PUBLIC_API_URL=https://api.ohchatly.mr
 */
function guessApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  if (Platform.OS === 'web') {
    // PWA construite (expo export) : l'API est servie par le même serveur, sous /api.
    const loc = typeof window !== 'undefined' ? window.location : null;
    if (loc && (!__DEV__ || !['localhost', '127.0.0.1'].includes(loc.hostname))) return `${loc.origin}/api`;
    // Développement (Metro sur 8081) : serveur Nest local.
    return 'http://localhost:3000';
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:3000`;
}

export const API_URL = guessApiUrl();

/** Adresse complète d'un média renvoyé par le serveur (« /media/… »). */
export const mediaSrc = (path: string | null | undefined): string | null =>
  path ? (/^https?:/.test(path) ? path : `${API_URL}${path}`) : null;
