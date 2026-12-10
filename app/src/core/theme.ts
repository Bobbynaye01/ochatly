import { Platform, useColorScheme, type TextStyle, type ViewStyle } from 'react-native';
import { useSyncExternalStore } from 'react';

// Direction artistique Ochatly (maquettes docs/maquettes) : noir-violet, violet électrique.
const dark = {
  bg: '#0D0A17',
  /** Fond secondaire : barres, panneaux. */
  bg2: '#171322',
  surface: '#221D30',
  bar: '#171322',
  border: '#2F2842',
  divider: '#211B2E',
  primary: '#8545EF',
  primaryLight: '#AD75FF',
  primaryLighter: '#CBA8FF',
  text: '#F8F7FC',
  textSecondary: '#B5ACC4',
  textMuted: '#8B829B',
  online: '#3DD9A0',
  alert: '#FF5C7A',
  flame: '#FF8A2A',
  flameFrom: '#FFC23D',
  flameTo: '#FF5B1F',
  gold: '#F5C451',
  onPrimary: '#FFFFFF',
  ink: '#0D0A17',
  /** Écharpe de la mascotte. */
  cream: '#EFE6D3',
};

export type Palette = typeof dark;

// Thème clair (réglage), mêmes rôles.
const light: Palette = {
  ...dark,
  bg: '#F7F5FC',
  bg2: '#FFFFFF',
  surface: '#EFEBF8',
  bar: '#FFFFFF',
  border: '#E1DAF0',
  divider: '#ECE7F6',
  primary: '#7A38E8',
  text: '#15102B',
  textSecondary: '#5D5470',
  textMuted: '#857C96',
};

export const radius = { field: 15, button: 16, card: 18, back: 14, avatarGroup: 17, bar: 34, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
};

export const type = {
  title: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  callout: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  tiny: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

/** Lueur violette douce des boutons principaux et du logo. */
export function blueShadow(strength = 1): ViewStyle {
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${8 * strength}px ${24 * strength}px rgba(133,69,239,${0.35 * strength})` } as ViewStyle,
    default: {
      shadowColor: '#8545EF',
      shadowOpacity: 0.35 * strength,
      shadowRadius: 16 * strength,
      shadowOffset: { width: 0, height: 8 * strength },
      elevation: 6 * strength,
    },
  })!;
}

// Réglage du thème : 'dark' par défaut, 'light' ou 'system' au choix dans le profil.
type ThemeChoice = 'dark' | 'light' | 'system';
let choice: ThemeChoice = 'dark';
const listeners = new Set<() => void>();
export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  listeners.forEach((l) => l());
}

/** Mode effectivement affiché (« système » résolu). */
export function useThemeMode(): 'dark' | 'light' {
  const system = useColorScheme();
  const current = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => choice,
  );
  return current === 'system' ? (system === 'light' ? 'light' : 'dark') : current;
}

export function useTheme(): Palette {
  return useThemeMode() === 'light' ? light : dark;
}
