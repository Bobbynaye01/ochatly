#!/usr/bin/env bash
# Prépare .vercel-deploy/ : API Nest (compilée par Vercel) + PWA déjà exportée (sans temps réel).
# Usage : deploy/vercel/prepare.sh && cd .vercel-deploy && vercel deploy --prod
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT="$ROOT/.vercel-deploy"

(cd "$ROOT/app" && rm -rf dist && EXPO_PUBLIC_REALTIME=off npm run build:web)

# On garde le lien vers le projet Vercel (.vercel/) d'un déploiement à l'autre.
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .vercel -exec rm -rf {} + 2>/dev/null || mkdir -p "$OUT"
mkdir -p "$OUT/api"
cd "$ROOT/server"
cp -r src prisma tsconfig.json tsconfig.build.json nest-cli.json package-lock.json "$OUT/"
node -e '
  const p = require("./package.json");
  p.engines = { node: "22.x" };
  delete p.scripts.postinstall;
  require("fs").writeFileSync(process.argv[1], JSON.stringify(p, null, 2));
' "$OUT/package.json"
cp -r "$ROOT/app/dist" "$OUT/public"
# Vercel n'envoie jamais un dossier nommé node_modules : les polices d'Expo changent de dossier.
if [ -d "$OUT/public/assets/node_modules" ]; then
  mv "$OUT/public/assets/node_modules" "$OUT/public/assets/vendor"
  grep -rl "/assets/node_modules/" "$OUT/public" | xargs -r sed -i 's#/assets/node_modules/#/assets/vendor/#g'
  # Ni un dossier commençant par « @ » (@expo, @expo-google-fonts).
  for d in "$OUT"/public/assets/vendor/@*; do mv "$d" "$OUT/public/assets/vendor/at-$(basename "$d" | cut -c2-)"; done
  grep -rl "/assets/vendor/@" "$OUT/public" | xargs -r sed -i 's#/assets/vendor/@#/assets/vendor/at-#g'
fi
cp "$ROOT/deploy/vercel/index.js" "$OUT/api/index.js"
cp "$ROOT/deploy/vercel/vercel.json" "$OUT/vercel.json"
printf '/node_modules\n/dist\n.env*\n' > "$OUT/.vercelignore"
echo "Prêt : $OUT"
