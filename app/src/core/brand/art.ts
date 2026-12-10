// Géométrie de la mascotte Ochatly, redessinée en vecteurs d'après le logo original
// (docs/maquettes/Ochatly/07_Logo_original.png) : tête ronde blanche, contour coloré,
// sourire ouvert, clin d'œil, écharpe crème. Partagée par l'app (react-native-svg)
// et par scripts/brand-assets.mjs (icônes, favicon, déclinaisons).
//
// Repère : viewBox « 0 -24 200 236 » (place au-dessus pour le chapeau de fête).

export const VIEWBOX = { x: 0, y: -24, w: 200, h: 236 };

/** Point du dessin → origine de transformation en % du calque (pour les animations). */
export const origin = (x: number, y: number) =>
  `${((x - VIEWBOX.x) / VIEWBOX.w) * 100}% ${((y - VIEWBOX.y) / VIEWBOX.h) * 100}%`;

export const COLORS = {
  outline: '#8545EF',
  outlineLight: '#AD75FF',
  faceFrom: '#FFFFFF',
  faceTo: '#E6E1F5',
  ink: '#17122C',
  tongue: '#FF6B8A',
  scarf: '#EFE6D3',
  scarfShade: '#E2D6BC',
  scarfLine: '#C9BB9B',
  spark: '#AD75FF',
};

export const PATHS = {
  head: 'M100 28 C143 28 172 58 172 98 C172 138 142 166 100 166 C58 166 28 138 28 98 C28 58 57 28 100 28 Z',
  shine: 'M57 64 C64 48 78 39 95 36',
  eyeLeft: { cx: 80, cy: 92, rx: 9.5, ry: 12.5 },
  eyeLeftGlint: { cx: 83.5, cy: 86.5, r: 3.6 },
  eyeRight: { cx: 122, cy: 92, rx: 9.5, ry: 12.5 },
  eyeRightGlint: { cx: 125.5, cy: 86.5, r: 3.6 },
  wink: 'M108.5 97 C112 86 127 83.5 135.5 93.5',
  smile: 'M84 107 C98 113 114 112 126 104 C126.5 122 116.5 134 104.5 134 C92.5 134 84 123 84 107 Z',
  tongue: 'M93 126 C98 119.5 110.5 119 117 124 C112 131.5 99.5 133 93 126 Z',
  frown: 'M88 127 C95 117 113 117 120 127',
  scarfTop:
    'M30 133 C62 151 138 151 170 129 C175 137 175 146 170 152 C138 172 62 172 30 154 C25.5 147 25.5 139 30 133 Z',
  scarfBottom:
    'M35 154 C65 172 135 172 167 152 C171.5 159 170.5 166 165.5 172 C134 190 66 190 37 174 C32 167 32 160 35 154 Z',
  scarfFolds: [
    'M46 145 C80 160 122 158 158 141',
    'M52 165 C84 179 122 177 154 163',
    'M70 139 C92 149 120 147 140 136',
  ],
  tail: 'M131 163 C146 169 155 182 157 199 L144.5 201 C142.5 187 136 177 123 170 Z',
  tailFold: 'M136 170 C143 178 147 187 149 197',
  fringe: ['M146 201 L145.5 208', 'M149.5 200.6 L149.5 207.6', 'M153 200.2 L153.5 207.2', 'M156.5 199.6 L157.5 206.4'],
  // Étincelle à quatre branches, près de l'œil qui cligne.
  spark: 'M156 50 L160 63 L173 67 L160 71 L156 84 L152 71 L139 67 L152 63 Z',
  hat: 'M70 40 L100 -20 L126 34 C108 42 88 44 70 40 Z',
  hatStripes: ['M80 20 L113 8', 'M74 32 L120 20'],
  hatPompom: { cx: 100, cy: -18, r: 7 },
};
