# Déployer Ochatly

Une seule image Docker contient la PWA (export web d'Expo) et l'API NestJS :

| Chemin | Contenu |
| --- | --- |
| `/` | PWA (index.html, service worker, manifeste, icônes) |
| `/api/…` | API REST (même origine : pas de CORS, cookies et jetons simples) |
| `/socket.io` | Temps réel (messages, notifications) |

Caddy fournit le HTTPS (certificat Let's Encrypt automatique), indispensable au service worker,
à l'installation et aux notifications push.

## 1. Serveur

- Une machine Linux avec Docker (2 Go de RAM suffisent pour la démo).
- Un nom de domaine dont l'enregistrement A/AAAA pointe vers la machine ; ports 80 et 443 ouverts.

## 2. Configuration

```bash
git clone <dépôt> ochatly && cd ochatly
cp deploy/.env.prod.example deploy/.env.prod
openssl rand -hex 32   # → POSTGRES_PASSWORD
openssl rand -hex 32   # → JWT_ACCESS_SECRET
nano deploy/.env.prod  # OCHATLY_DOMAIN, secrets, options
```

| Variable | Effet |
| --- | --- |
| `OCHATLY_DOMAIN` | Domaine public (ex. `ochatly.mr`) |
| `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET` | Secrets obligatoires |
| `EMAIL_VERIFICATION` | `off` (défaut) : compte actif dès l'inscription. `on` exige un code e-mail : brancher d'abord un fournisseur d'e-mail (`MAIL_MODE=log` écrit seulement le code dans les journaux) |
| `ANTHROPIC_API_KEY` | Active Ochatly AI. La clé reste sur le serveur ; sans elle, l'app affiche « Assistant non configuré » |
| `AI_DAILY_LIMIT` | Demandes IA par personne et par jour (30 par défaut) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Active les notifications push : `npx web-push generate-vapid-keys` |
| `DEMO_ACCOUNT_PASSWORD` | Mot de passe du compte démo (défaut `ochatly-demo`) |

## 3. Lancement

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
# Contenus de démonstration (comptes fictifs marqués « Démo ») :
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec app node dist-seed/seed-demo.js
```

Les migrations de base de données sont appliquées à chaque démarrage du conteneur.
Vérification : `curl https://<domaine>/api/health` → `{"status":"ok"}`.

Nommer un administrateur (accès à la modération) :

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec db \
  psql -U ochatly -c "update users set role='ADMIN' where email='admin@exemple.com'"
```

## 4. Mise à jour

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
```

Chaque export web change la version du service worker : les personnes qui ont installé l'app
voient « Nouvelle version disponible — Mettre à jour ».

## 5. Sauvegardes

- Base : `docker compose … exec db pg_dump -U ochatly ochatly > sauvegarde.sql`
- Médias : volume Docker `uploads` (`/data/uploads` dans le conteneur)

## Autres hébergeurs

L'image écoute sur le port 3000 ; derrière n'importe quel proxy HTTPS (Render, Railway, Fly.io, VPS),
fournir `DATABASE_URL` (PostgreSQL 16) et les variables ci-dessus, et monter un volume sur `/data/uploads`.

## Variante Vercel (déploiement actuel : https://ochatly.vercel.app)

Vercel sert la PWA depuis son CDN et l'API Nest comme une fonction serverless (`api/index.js` → `server/src/serverless.ts`).

| Élément | Choix |
| --- | --- |
| Base | PostgreSQL Supabase (projet `ochatly`, Paris), rôle et schéma dédiés `ochatly`, via le pooler `aws-1-eu-west-3.pooler.supabase.com` (port 6543 + `pgbouncer=true` pour la fonction, 5432 pour les migrations) |
| Médias | Vercel Blob (`BLOB_READ_WRITE_TOKEN`), activé automatiquement quand le jeton existe |
| Temps réel | Pas de WebSocket sur Vercel : PWA construite avec `EXPO_PUBLIC_REALTIME=off`, la conversation ouverte relit les nouveaux messages toutes les 4 s |
| Région des fonctions | `cdg1` (Paris), proche de la base |

Redéployer :

```bash
deploy/vercel/prepare.sh            # exporte la PWA et assemble .vercel-deploy/
cd .vercel-deploy && vercel deploy --prod
```

Migrations et données de démo (depuis `server/`, avec l'URL de la base en port 5432) :

```bash
DATABASE_URL='postgresql://ochatly.<ref>:<mot de passe>@aws-1-eu-west-3.pooler.supabase.com:5432/postgres?schema=ochatly&sslmode=require' npx prisma migrate deploy
DATABASE_URL='…' npx ts-node prisma/seed-demo.ts
```

Limites propres à Vercel : corps de requête limité à 4,5 Mo par Vercel (photos lourdes et vidéos plus grosses refusées),
pas de « … écrit » ni de compteur de notifications en direct, première requête plus lente après une période d'inactivité.
