import { Platform } from 'react-native';

/** Animations natives sur téléphone ; le navigateur n'a pas de module natif (évite l'avertissement). */
export const NATIVE_DRIVER = Platform.OS !== 'web';
