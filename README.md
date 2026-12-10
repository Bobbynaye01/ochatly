# Ochatly — Connect. Create. Grow.

Réseau social intelligent, livré en Progressive Web App installable (Android, iPhone, ordinateur) :
fil d'actualité, publications avec photos et vidéos, abonnements, messagerie privée en temps réel,
notifications (dont push web), recherche, **Ochatly AI** (rédaction, idées, coaching de projet),
**Opportunities** (emplois, stages, formations, concours, financements), **Connect** (mise en relation
selon compétences, intérêts et objectifs) et **Business** (vitrine d'entrepreneur).

Plan initial et choix d'architecture : [Oh Chatly — Analyse et plan de développement](https://claude.ai/artifact/RAFX449VrS2JPg3fFKjTng).
Mise en production : [docs/deploiement.md](docs/deploiement.md).

## Contenu du dépôt

| Dossier | Rôle |
| --- | --- |
| `server/` | API NestJS + WebSocket (Socket.IO), PostgreSQL via Prisma ; sert aussi la PWA en production |
| `app/` | Application Expo SDK 58 (React Native + web) : PWA, et toujours lançable sur téléphone avec Expo Go |
| `infra/` | Scripts d'initialisation de la base de développement |
| `deploy/`, `Dockerfile`, `docker-compose.prod.yml` | Image unique (PWA + API) et déploiement HTTPS avec Caddy |

## Essayer en local (PWA servie par le serveur, comme en production)

```bash
docker compose up -d                       # PostgreSQL (port 5440)
cd server && cp .env.example .env          # mettre un vrai JWT_ACCESS_SECRET
npm install && npx prisma migrate deploy
npm run db:seed-demo                       # compte démo + contenus fictifs signalés « Démo »
npm run build
cd ../app && npm install && npm run build:web
cd ../server && API_PREFIX=api WEB_DIST=../app/dist node dist/main.js
# → http://localhost:3000 (bouton « Essayer la démo » : demo@ochatly.app / ochatly-demo)
```

## Démarrer le serveur en local

```bash
docker compose up -d                 # PostgreSQL (port 5440) et Redis (port 6390)
cd server
cp .env.example .env                 # puis mettre un vrai JWT_ACCESS_SECRET
npm install
npx prisma migrate deploy
npm run db:seed                      # communautés SupNum créées d'avance
npm run start:dev                    # http://localhost:3000/health
```

En développement, les codes de vérification e-mail s'affichent dans les logs du serveur.
Nommer le premier admin : `npm run admin:grant -- prenom@supnum.mr supnum`.

## Lancer l'application

```bash
cd app
npm install
npx expo start            # QR code : à scanner avec Expo Go (Android) sur le même Wi-Fi
npx expo start --web      # aperçu dans le navigateur (http://localhost:8081)
```

Le téléphone trouve le serveur tout seul (adresse IP de l'ordinateur qui fait tourner Expo, port 3000).
En production : `EXPO_PUBLIC_API_URL=https://…`.

| Élément | Choix |
| --- | --- |
| Navigation | Expo Router (`src/app/`), écrans protégés selon la session |
| Jetons | SecureStore (trousseau chiffré du téléphone), renouvellement automatique |
| Hors ligne | SQLite (`expo-sqlite`) : historique local + file d'envoi qui survit au redémarrage |
| Temps réel | Socket.IO : messages, coches reçu/lu, « écrit… » |
| Langues | Français, anglais et arabe (mise en page droite-à-gauche), `src/core/i18n/` |
| PWA | `public/manifest.webmanifest`, `public/sw.js`, `src/core/pwa.ts` ; `npm run build:web` |

## Tests

`npm run test:e2e` lance les tests de bout en bout sur la base `ohchatly_test`
(créée automatiquement par `infra/postgres-init.sql`). Les tests refusent de vider une base
dont le nom ne finit pas par `_test`.

App : `npm run typecheck` et `npx expo lint` dans `app/`.

## API, V1 (phase 1)

| Domaine | Routes |
| --- | --- |
| Comptes | `POST /auth/register`, `/auth/verify-email`, `/auth/resend-code`, `/auth/login`, `/auth/refresh`, `/auth/logout` · `GET/DELETE /auth/sessions` · `PUT /auth/push-token` |
| Profils | `GET/PATCH /users/me` · `GET /users?q=` · `GET /users/:id` |
| Amis, blocage | `GET /friends`, `GET /friends/requests`, `POST/DELETE /friends/:userId`, `POST /friends/requests/:id/accept` · `GET /blocks`, `POST/DELETE /blocks/:userId` |
| Communautés | `GET /communities`, `GET /communities/mine`, `GET /communities/alias/:alias`, `POST /communities/join`, `PUT /communities/:unitId/members/:userId/role` |
| Conversations | `GET /conversations` · `POST /conversations/direct`, `/conversations/group` · `GET /conversations/:id` · `GET/POST /conversations/:id/messages` · `POST /conversations/:id/read`, `/delivered` |
| Messages | `POST/DELETE /messages/:id/pin` · `DELETE /messages/:id` |
| Modération | `POST /reports` · `GET /reports`, `PATCH /reports/:id` (admins) |
| Temps réel | Socket.IO avec `auth: { token }` · émis par le téléphone : `message:send`, `typing` · reçus : `message:new`, `message:updated`, `receipt`, `typing` |

Les erreurs renvoient un code stable (`EMAIL_DOMAIN_NOT_ALLOWED`, `BLOCKED`, `ANNOUNCEMENTS_ONLY`…)
que l'application traduit en français et en arabe.
