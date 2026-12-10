// Aperçu web (développement) : pas de trousseau, on utilise localStorage.
export const secureGet = (key: string) =>
  Promise.resolve(globalThis.localStorage?.getItem(key) ?? null);
export const secureSet = (key: string, value: string) => {
  globalThis.localStorage?.setItem(key, value);
  return Promise.resolve();
};
export const secureDelete = (key: string) => {
  globalThis.localStorage?.removeItem(key);
  return Promise.resolve();
};
