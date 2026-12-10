import { useWindowDimensions } from 'react-native';

/** Largeur à partir de laquelle on passe à la mise en page ordinateur (barre latérale). */
export const WIDE = 960;

export function useIsWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

/** Largeur maximale de la colonne de contenu (fil, profil…). */
export const CONTENT_MAX = 640;
