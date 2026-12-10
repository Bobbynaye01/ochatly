/**
 * Catalogue Lens. Les filtres photo sont des réglages du shader (engine.ts) ;
 * les effets de visage sont dessinés sur les points du visage détectés par MediaPipe (effects.ts) ;
 * les ambiances sont des particules plein cadre. Tout est rendu dans le même canvas :
 * les photos et vidéos enregistrées contiennent donc exactement ce qu'on voit.
 */

export interface Grade {
  sat: number;
  contrast: number;
  bright: number;
  sepia: number;
  tint: [number, number, number];
  lift: [number, number, number];
  vignette: number;
  grain: number;
  scan: number;
  chroma: number;
}

export const NEUTRAL: Grade = { sat: 1, contrast: 1, bright: 0, sepia: 0, tint: [1, 1, 1], lift: [0, 0, 0], vignette: 0, grain: 0, scan: 0, chroma: 0 };

const g = (p: Partial<Grade>): Grade => ({ ...NEUTRAL, ...p });

export type Category = 'filters' | 'ar' | 'faces' | 'mood';

export interface LensItem {
  id: string;
  name: string;
  /** Vignette du carrousel. */
  icon: string;
  category: Category;
  grade?: Grade;
  /** Effet dessiné sur le visage (effects.ts). */
  face?: FaceEffect;
  /** Déformation (gros yeux, nez…) appliquée par le shader. */
  warp?: 'bigEyes' | 'bigNose' | 'tiny';
  /** Particules plein cadre. */
  mood?: Mood;
  /** Cadre blanc type Polaroid. */
  frame?: boolean;
}

export type FaceEffect = 'dog' | 'cat' | 'bunny' | 'fox' | 'panda' | 'glasses' | 'heartGlasses' | 'crown' | 'flowers' | 'butterflies' | 'hearts' | 'mask' | 'cartoon' | 'stars';
export type Mood = 'sparkles' | 'hearts' | 'snow' | 'glow' | 'stars';

export const LENSES: LensItem[] = [
  // Filtres photo
  { id: 'none', name: 'Original', icon: '⭕', category: 'filters' },
  { id: 'bw', name: 'Noir & blanc', icon: '🖤', category: 'filters', grade: g({ sat: 0, contrast: 1.15, grain: 0.04 }) },
  { id: 'vintage', name: 'Vintage', icon: '📻', category: 'filters', grade: g({ sat: 0.75, sepia: 0.35, contrast: 0.92, lift: [0.06, 0.04, 0.02], vignette: 0.55, grain: 0.07 }) },
  { id: 'sepia', name: 'Sépia', icon: '🟤', category: 'filters', grade: g({ sepia: 1, contrast: 1.05, vignette: 0.3 }) },
  { id: 'cinema', name: 'Cinéma', icon: '🎬', category: 'filters', grade: g({ sat: 1.1, contrast: 1.2, tint: [1.06, 0.98, 0.92], lift: [0, 0.02, 0.05], vignette: 0.6 }) },
  { id: 'golden', name: 'Heure dorée', icon: '🌅', category: 'filters', grade: g({ sat: 1.15, bright: 0.03, tint: [1.14, 1.03, 0.84], lift: [0.03, 0.015, 0], vignette: 0.3 }) },
  { id: 'neon', name: 'Néon', icon: '💜', category: 'filters', grade: g({ sat: 1.8, contrast: 1.2, tint: [1.08, 0.9, 1.18], vignette: 0.4 }) },
  { id: 'vhs', name: 'VHS', icon: '📼', category: 'filters', grade: g({ sat: 1.25, contrast: 1.05, chroma: 0.004, scan: 0.12, grain: 0.1, vignette: 0.35 }) },
  { id: 'pastel', name: 'Pastel', icon: '🍬', category: 'filters', grade: g({ sat: 0.6, contrast: 0.85, bright: 0.04, tint: [1.04, 0.98, 1.04], lift: [0.1, 0.08, 0.1] }) },
  { id: 'polaroid', name: 'Polaroid', icon: '🖼️', category: 'filters', grade: g({ sat: 0.85, contrast: 0.95, tint: [1.06, 1.02, 0.9], lift: [0.05, 0.05, 0.04], vignette: 0.25 }), frame: true },
  { id: 'film35', name: '35 mm', icon: '🎞️', category: 'filters', grade: g({ sat: 0.9, contrast: 1.12, tint: [1.05, 1, 0.94], grain: 0.14, vignette: 0.45 }) },

  // Effets AR (visage)
  { id: 'dog', name: 'Chien', icon: '🐶', category: 'ar', face: 'dog' },
  { id: 'cat', name: 'Chat', icon: '🐱', category: 'ar', face: 'cat' },
  { id: 'bunny', name: 'Lapin', icon: '🐰', category: 'ar', face: 'bunny' },
  { id: 'fox', name: 'Renard', icon: '🦊', category: 'ar', face: 'fox' },
  { id: 'panda', name: 'Panda', icon: '🐼', category: 'ar', face: 'panda' },
  { id: 'glasses', name: 'Lunettes', icon: '🕶️', category: 'ar', face: 'glasses' },
  { id: 'heartGlasses', name: 'Lunettes cœur', icon: '😍', category: 'ar', face: 'heartGlasses' },
  { id: 'crown', name: 'Couronne', icon: '👑', category: 'ar', face: 'crown' },
  { id: 'flowers', name: 'Fleurs', icon: '🌸', category: 'ar', face: 'flowers' },
  { id: 'butterflies', name: 'Papillons', icon: '🦋', category: 'ar', face: 'butterflies' },
  { id: 'hearts', name: 'Cœurs', icon: '💕', category: 'ar', face: 'hearts' },
  { id: 'mask', name: 'Masque', icon: '🎭', category: 'ar', face: 'mask' },
  { id: 'stars', name: 'Étoiles', icon: '⭐', category: 'ar', face: 'stars' },

  // Visages (déformations, dessin animé, beauté)
  { id: 'cartoon', name: 'Dessin animé', icon: '🥹', category: 'faces', warp: 'bigEyes', face: 'cartoon', grade: g({ sat: 1.35, contrast: 1.1, bright: 0.03 }) },
  { id: 'bigEyes', name: 'Gros yeux', icon: '👀', category: 'faces', warp: 'bigEyes' },
  { id: 'bigNose', name: 'Gros nez', icon: '👃', category: 'faces', warp: 'bigNose' },
  { id: 'tiny', name: 'Mini visage', icon: '🤏', category: 'faces', warp: 'tiny' },

  // Ambiance
  { id: 'sparkles', name: 'Paillettes', icon: '✨', category: 'mood', mood: 'sparkles' },
  { id: 'rainHearts', name: 'Pluie de cœurs', icon: '💗', category: 'mood', mood: 'hearts' },
  { id: 'snow', name: 'Neige', icon: '❄️', category: 'mood', mood: 'snow' },
  { id: 'glow', name: 'Lumière violette', icon: '🔮', category: 'mood', mood: 'glow', grade: g({ sat: 1.1, contrast: 1.05, tint: [1.02, 0.94, 1.1] }) },
  { id: 'night', name: 'Nuit étoilée', icon: '🌌', category: 'mood', mood: 'stars', grade: g({ bright: -0.03, contrast: 1.1, tint: [0.92, 0.94, 1.1] }) },
];

export const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'filters', label: 'Filtres' },
  { key: 'ar', label: 'Effets AR' },
  { key: 'faces', label: 'Visages' },
  { key: 'mood', label: 'Ambiance' },
];

export const lensById = (id: string) => LENSES.find((l) => l.id === id) ?? LENSES[0];
