# Image de production d'Ochatly : la PWA (export web d'Expo) et l'API NestJS dans un seul conteneur.
# L'API est servie sous /api, la PWA à la racine, Socket.IO sous /socket.io.

# 1. PWA
FROM node:22-bookworm-slim AS web
WORKDIR /app
ENV EXPO_NO_TELEMETRY=1 CI=1
COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/ ./
RUN npm run build:web

# 2. Serveur
FROM node:22-bookworm-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /server
COPY server/package.json server/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY server/ ./
RUN npx prisma generate \
  && npm run build \
  && npx tsc prisma/seed-demo.ts --outDir dist-seed --module commonjs --target es2022 --esModuleInterop --skipLibCheck
# Dépendances de production seulement, plus le CLI Prisma pour appliquer les migrations au démarrage.
RUN PRISMA=$(node -p "require('./package.json').devDependencies.prisma") \
  && npm prune --omit=dev --no-audit --no-fund \
  && npm install --no-save --no-audit --no-fund "prisma@$PRISMA" \
  && npx prisma generate

# 3. Image finale
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/server
ENV NODE_ENV=production PORT=3000 API_PREFIX=api WEB_DIST=/srv/web UPLOAD_DIR=/data/uploads
COPY --from=server /server/package.json ./
COPY --from=server /server/node_modules ./node_modules
COPY --from=server /server/prisma ./prisma
COPY --from=server /server/dist ./dist
COPY --from=server /server/dist-seed ./dist-seed
COPY --from=web /app/dist /srv/web
RUN mkdir -p /data/uploads && chown -R node:node /data /srv
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Les migrations sont appliquées à chaque démarrage (sans effet si la base est à jour).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
