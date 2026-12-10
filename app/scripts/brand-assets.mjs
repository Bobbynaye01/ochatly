// Génère les fichiers de marque à partir de src/core/brand/art.ts :
// icônes PWA, favicon, apple-touch-icon, déclinaisons du logo (couleur, clair, sombre, monochrome).
// Usage : node scripts/brand-assets.mjs [dossier-sortie-svg]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS, PATHS, VIEWBOX } from '../src/core/brand/art.ts';

const vb = `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`;

/** Dessin de la mascotte (sans fond). `mono` : une seule couleur. */
export function mascot({ mono = null, wink = true } = {}) {
  const ink = mono ?? COLORS.ink;
  const e = (o, fill) => `<ellipse cx="${o.cx}" cy="${o.cy}" rx="${o.rx}" ry="${o.ry}" fill="${fill}"/>`;
  const c = (o, fill) => `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" fill="${fill}"/>`;
  if (mono) {
    return `<g fill="none" stroke="${mono}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
<path d="${PATHS.head}"/>
</g>
${e(PATHS.eyeLeft, mono)}
${wink ? `<path d="${PATHS.wink}" fill="none" stroke="${mono}" stroke-width="7" stroke-linecap="round"/>` : e(PATHS.eyeRight, mono)}
<path d="${PATHS.smile}" fill="${mono}"/>
<path d="${PATHS.scarfTop}" fill="${mono}"/><path d="${PATHS.scarfBottom}" fill="${mono}" opacity=".85"/><path d="${PATHS.tail}" fill="${mono}" opacity=".85"/>`;
  }
  return `<defs>
<radialGradient id="face" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="${COLORS.faceFrom}"/><stop offset="1" stop-color="${COLORS.faceTo}"/></radialGradient>
</defs>
<path d="${PATHS.head}" fill="url(#face)" stroke="${COLORS.outline}" stroke-width="9"/>
<path d="${PATHS.shine}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".95"/>
${e(PATHS.eyeLeft, ink)}${c(PATHS.eyeLeftGlint, '#fff')}
${wink ? `<path d="${PATHS.wink}" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/>` : e(PATHS.eyeRight, ink) + c(PATHS.eyeRightGlint, '#fff')}
<path d="${PATHS.smile}" fill="${ink}"/><path d="${PATHS.tongue}" fill="${COLORS.tongue}"/>
<path d="${PATHS.scarfBottom}" fill="${COLORS.scarfShade}"/><path d="${PATHS.scarfTop}" fill="${COLORS.scarf}"/>
${PATHS.scarfFolds.map((d) => `<path d="${d}" fill="none" stroke="${COLORS.scarfLine}" stroke-width="1.8" stroke-linecap="round"/>`).join('')}
<path d="${PATHS.tail}" fill="${COLORS.scarf}"/><path d="${PATHS.tailFold}" fill="none" stroke="${COLORS.scarfLine}" stroke-width="1.6" stroke-linecap="round"/>
${PATHS.fringe.map((d) => `<path d="${d}" stroke="${COLORS.scarfLine}" stroke-width="1.8" stroke-linecap="round"/>`).join('')}`;
}

/** Icône d'application : carré arrondi violet nuit, mascotte centrée. `maskable` : marge de sécurité. */
export function appIcon({ maskable = false, rounded = true } = {}) {
  const pad = maskable ? 0.17 : 0.11;
  const size = 512;
  const inner = size * (1 - 2 * pad);
  // Cadre du dessin sans la place du chapeau : la mascotte remplit l'icône.
  const box = { x: 22, y: 24, w: 156, h: 186 };
  const scale = inner / box.h;
  const tx = (size - box.w * scale) / 2 - box.x * scale;
  const ty = (size - box.h * scale) / 2 - box.y * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
<defs><radialGradient id="bg" cx="30%" cy="18%" r="95%"><stop offset="0" stop-color="#3A1F6E"/><stop offset=".55" stop-color="#1B1030"/><stop offset="1" stop-color="#0D0A17"/></radialGradient></defs>
<rect width="${size}" height="${size}" rx="${rounded && !maskable ? 114 : 0}" fill="url(#bg)"/>
<g transform="translate(${tx} ${ty}) scale(${scale})">${mascot()}</g>
</svg>`;
}

export function logoSvg(opts = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${mascot(opts)}</svg>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'assets/brand/svg';
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'mascotte.svg'), logoSvg());
  writeFileSync(join(out, 'mascotte-yeux-ouverts.svg'), logoSvg({ wink: false }));
  writeFileSync(join(out, 'mascotte-mono-blanc.svg'), logoSvg({ mono: '#FFFFFF' }));
  writeFileSync(join(out, 'mascotte-mono-violet.svg'), logoSvg({ mono: '#8545EF' }));
  writeFileSync(join(out, 'mascotte-mono-nuit.svg'), logoSvg({ mono: '#15102B' }));
  writeFileSync(join(out, 'icone.svg'), appIcon());
  writeFileSync(join(out, 'icone-maskable.svg'), appIcon({ maskable: true }));
  console.log(`SVG écrits dans ${out}`);
}
