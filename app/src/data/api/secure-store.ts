import * as SecureStore from 'expo-secure-store';

// Jetons dans le trousseau chiffré du téléphone (Keystore Android / Keychain iOS).
export const secureGet = (key: string) => SecureStore.getItemAsync(key);
export const secureSet = (key: string, value: string) =>
  SecureStore.setItemAsync(key, value);
export const secureDelete = (key: string) => SecureStore.deleteItemAsync(key);
