// Après `expo export -p web` : identifiant de version unique dans le service worker,
// pour que les navigateurs détectent la nouvelle version et proposent « Mettre à jour ».
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const sw = join(dist, 'sw.js');
if (!existsSync(sw)) {
  console.error(`${sw} introuvable : lancer d'abord expo export -p web`);
  process.exit(1);
}
const id = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD_ID__', id));
console.log(`Service worker : version ${id}`);
