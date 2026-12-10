# Routes back-end manquantes pour le front-end

Ce document liste ce que l'application mobile attend et que le serveur (`server/`) ne fournit pas encore.
Le front-end fonctionne avec des **données fictives** (`EXPO_PUBLIC_DATA=mock`, par défaut) ou avec le
vrai serveur (`EXPO_PUBLIC_DATA=api`) : voir la section 12 pour ce qui est déjà branché.
Chaque route ci-dessous correspond à une méthode de `app/src/data/repositories.ts` ;
`app/src/data/api/repositories.ts` renvoie l'erreur `API_MISSING: <route>` tant qu'elle n'existe pas.

Conventions : JSON, jetons `Authorization: Bearer <accessToken>`, erreurs `{ "message": "CODE_STABLE" }`
comme le serveur actuel.

---

## 1. Inscription et connexion par code (téléphone OU e-mail, sans mot de passe)

Aujourd'hui : e-mail uniquement, limité à `ALLOWED_EMAIL_DOMAINS` (`supnum.mr`), mot de passe obligatoire.
L'app est ouverte à tout le monde : n'importe quelle adresse e-mail, ou un numéro de téléphone.

### `POST /auth/code`
Envoie un code à 6 chiffres par SMS ou e-mail. Même route pour l'inscription et la connexion.

```json
{ "method": "phone", "target": "+22222123456" }
{ "method": "email", "target": "ahmed.salem@gmail.com" }
```
Réponse : `204`. Erreurs : `INVALID_PHONE`, `INVALID_EMAIL`, `TOO_MANY_REQUESTS` (limite par cible et par IP).

### `POST /auth/code/verify`
```json
{ "method": "phone", "target": "+22222123456", "code": "123456", "deviceName": "Oh Chatly Android" }
```
Réponse `200` :
```json
{
  "accessToken": "…",
  "refreshToken": "…",
  "expiresIn": 900,
  "isNewUser": true,
  "user": null
}
```
`user` est rempli (`User`, voir §2) quand le compte existe déjà ; `isNewUser: true` envoie l'app vers l'étape « Ton profil ».
Erreurs : `INVALID_CODE`, `CODE_EXPIRED`.

---

## 2. Profil

```ts
User { id: string; displayName: string; username: string; bio: string | null; avatarUrl: string | null }
```
Champs à ajouter au modèle `User` : `username` (unique, `^[a-z0-9._]{3,20}$`), `avatarUrl`, `phone` (privé, jamais renvoyé aux autres).
`email` devient facultatif. **Aucun champ filière / niveau dans `User`** : ces informations vivent dans l'adhésion à une communauté de type école (§4).

### `GET /users/username-available?username=ahmed.salem`
Réponse : `{ "available": true }` (facultatif : `"suggestions": ["ahmed.salem2", "ahmed_salem"]`).

### `POST /media/upload-url` (photo de profil)
```json
{ "kind": "avatar", "contentType": "image/jpeg", "size": 184320 }
```
Réponse : `{ "uploadUrl": "https://…signé…", "key": "avatars/…" }` — l'app envoie le fichier directement au stockage.

### `PUT /users/me/profile`
```json
{ "displayName": "Ahmed Salem", "username": "ahmed.salem", "bio": "Fan des Mourabitounes", "avatarKey": "avatars/…" }
```
Réponse : `User`. Erreurs : `USERNAME_TAKEN`, `USERNAME_INVALID`.

---

## 3. Centres d'intérêt

### `GET /interests`
```json
[{ "id": "tech", "label": { "fr": "Tech", "ar": "تقنية" }, "icon": "code-slash-outline" }]
```
### `PUT /users/me/interests`
`{ "ids": ["tech", "football"] }` → `204`.

---

## 4. Communautés génériques

Aujourd'hui : arbre réservé aux écoles (`OrgUnit` : INSTITUTION › DEPARTMENT › PROGRAM › PROMOTION),
une seule promotion par utilisateur. Modèle attendu :

```ts
Community {
  id: string;
  type: 'school' | 'company' | 'city' | 'interest' | 'other';
  name: string;
  parentId: string | null;   // ex. école › filière › niveau (promo)
  verified: boolean;          // communauté officielle
  memberCount?: number;
  graduationYear?: number;    // sous-communauté « promo » d'une école
}
```
Migration proposée : `OrgUnit` → `Community` avec `type: 'school'`, et suppression de la règle « une seule promotion ».

### `GET /communities/search?q=mauri&type=company`
Communautés de premier niveau (`parentId = null`) dont le nom correspond. `type` facultatif.
**`q` vide + `type`** : les principales communautés de ce type (liste des écoles avant toute saisie).
Réponse : `Community[]`.

### `GET /communities/:id/children`
Structure propre à une école (filières, puis niveaux / promos). Réponse : `Community[]`.

### `GET /communities/suggested-city`
Ville proposée (par indicatif du numéro ou position approximative). Réponse : `Community | null`.

### `POST /communities/:id/join`
```json
{ "schoolEmail": "ahmed@supnum.mr" }
```
`schoolEmail` facultatif : s'il est fourni, le serveur envoie un code à cette adresse ; l'adhésion reste
utilisable tout de suite, le badge « vérifié » arrive après confirmation :

### `POST /communities/:id/verify-email/confirm`
`{ "code": "123456" }` → `{ "verified": true }`.

---

## 5. Écran Discussions

### `GET /conversations` — champs à ajouter à chaque élément
| Champ | Type | Rôle |
| --- | --- | --- |
| `pinned` | boolean | Section « Épinglées » (par membre) |
| `muted` | boolean | Icône cloche barrée, badge gris (existe déjà via `mutedUntil`) |
| `peer.online` | boolean | Pastille verte |
| `closeFriend` | boolean | Filtre « Amis proches » |
| `flame` | `{ days: number, atRisk: boolean } \| null` | Badge flamme (rose si `atRisk`) |
| `lastMessage.kind` | `'text' \| 'voice' \| 'photo'` | Icône micro / photo |
| `lastMessage.durationSec` | number | « Message vocal · 0:34 » |
| `lastMessage.mine` | boolean | Coches devant le texte |
| `lastMessage.status` | `'sent' \| 'delivered' \| 'read'` | Double coche bleue si lu (calculable depuis les curseurs existants) |

### `GET /stories/feed`
```json
[{ "userId": "…", "name": "Mariem", "seen": false, "closeFriend": true }]
```

### `GET /streaks/at-risk`
Flammes qui s'éteignent aujourd'hui (heure de Nouakchott, règle du doc de cadrage).
```json
[{ "userId": "…", "name": "Sidi", "days": 42, "conversationId": "…" }]
```

### Temps réel (Socket.IO)
- `presence` : `{ "userId": "…", "online": true }` pour les pastilles « en ligne ».
- `typing` existe déjà.

---

## 6. Écran Conversation

Le serveur gère déjà les messages **texte** (numéro d'ordre, `clientId` sans doublon, réponse, curseurs lu/reçu,
suppression). Il manque :

### Modèle de message attendu
```ts
Message {
  id, conversationId, seq, senderId, clientId, createdAt, deletedAt,   // existent
  senderName: string;                                                 // existe via sender.displayName
  kind: 'text' | 'photo' | 'voice';
  body: string | null;
  photo: { url: string; width: number; height: number; blurhash: string } | null;
  voice: { url: string; durationSec: number; waveform: number[] /* 36 valeurs 0–1 */ } | null;
  replyTo: { id: string; senderName: string; kind: 'text'|'photo'|'voice'; preview: string } | null;
  forwarded: boolean;
  reactions: { emoji: string; count: number; mine: boolean }[];
  status: 'sent' | 'delivered' | 'read';   // pour mes messages, calculé depuis les curseurs des autres membres
}
```
`blurhash` : miniature floue de quelques octets affichée avant le téléchargement (économie de données).

### Envoi de médias
1. `POST /media/upload-url` `{ "kind": "photo" | "voice", "contentType": "image/jpeg", "size": 184320 }`
   → `{ "uploadUrl": "…", "key": "…" }` (envoi direct vers le stockage, reprenable).
2. `POST /conversations/:id/messages`
```json
{ "clientId": "…", "kind": "voice", "mediaKey": "voice/…", "durationSec": 23, "waveform": [0.2, 0.8], "replyToId": null }
{ "clientId": "…", "kind": "photo", "mediaKey": "photos/…", "width": 1280, "height": 960, "body": "légende" }
{ "clientId": "…", "kind": "text", "body": "…", "forwardedFromId": "id-du-message-transféré" }
```
Le serveur calcule `blurhash` pour les photos.

### Réactions
`PUT /messages/:id/reaction` `{ "emoji": "❤️" }` (ou `null` pour retirer) → `Message`.
Une réaction par personne et par message. Événement temps réel `message:updated` (existe déjà).

### Détail de conversation
`GET /conversations/:id` : ajouter `online` (privée), `flame`, `memberCount` (existe), `canPost` (existe).

### Temps réel
`receipt` existe ; l'app a besoin que `message:updated` soit aussi émis quand le statut d'un de mes messages
change (reçu → lu), ou de calculer ce statut depuis `receipt` (prévu côté app si plus simple).

---

## 7. Stories

Rien n'existe côté serveur. Modèle attendu :
```ts
Story {
  id: string; userId: string;
  media: { url: string; width: number; height: number; blurhash: string };
  text: { value: string; x: number; y: number; color: string; background: boolean } | null; // x, y entre 0 et 1
  audience: 'everyone' | 'close';
  createdAt: string; expiresAt: string;   // createdAt + 24 h
  seen: boolean;                           // pour moi
}
StoryGroup { userId: string; name: string; closeFriend: boolean; stories: Story[] }
StoryViewer { userId: string; name: string; viewedAt: string; reaction: string | null }
```

| Route | Corps | Réponse |
| --- | --- | --- |
| `GET /stories/feed` | — | `StoryGroup[]` : amis uniquement, stories non expirées, `audience: 'close'` seulement si je suis dans les amis proches de l'auteur ; groupes non vus en premier |
| `POST /stories/:id/view` | — | `204` (une vue par personne) |
| `POST /stories/:id/reply` | `{ "text": "Trop beau !" }` | `204` — arrive comme message dans la conversation privée avec l'auteur, avec un aperçu de la story |
| `POST /stories/:id/reaction` | `{ "emoji": "❤️" }` | `204` — visible dans la liste des vues de l'auteur |
| `GET /stories/mine` | — | `Story[]` encore actives |
| `GET /stories/:id/viewers` | — | `StoryViewer[]` (auteur seulement) |
| `POST /stories` | `{ "mediaKey": "stories/…", "width": 720, "height": 1280, "text": {…} \| null, "audience": "close" }` | `Story` (média envoyé avant via `POST /media/upload-url` avec `kind: "story"`) |
| `DELETE /stories/:id` | — | `204` |

Tâche de fond : suppression des stories et de leurs fichiers à expiration (24 h), comme prévu dans le doc de cadrage.
Prérequis : la liste « Amis proches » (`GET/PUT /friends/close`), prévue à l'étape Amis.

---

## 8. Amis, amis proches et flammes

Existe déjà : demandes d'ami par identifiant (`POST /friends/:userId`, `POST /friends/requests/:id/accept`,
`DELETE /friends/:userId`), liste d'amis et de demandes, blocage (`POST/DELETE /blocks/:userId`, `GET /blocks`).

### Champs à ajouter
```ts
Friend {
  id, displayName,              // existent
  username: string;             // §2
  online: boolean;              // présence (Redis), si la confidentialité le permet
  closeFriend: boolean;
  flame: { days: number; atRisk: boolean } | null;
  conversationId: string | null; // conversation privée existante
}
PublicProfile { id, displayName, username, mutualFriends: number, relation: 'none'|'friend'|'outgoing'|'incoming' }
FriendRequest { id, user: PublicProfile, createdAt }
```
`GET /friends/requests` doit renvoyer `PublicProfile` (avec `username` et `mutualFriends`).

### Routes
| Route | Corps | Réponse |
| --- | --- | --- |
| `GET /users/search?username=lal` | — | `PublicProfile[]` (préfixe du nom d'utilisateur ou du nom, sans les personnes bloquées) |
| `GET /users/by-username/:username` | — | `PublicProfile` — utilisé par le QR code `ohchatly://add/<username>` |
| `DELETE /friends/requests/:id` | — | `204` — refuser une demande reçue ou annuler une demande envoyée (aujourd'hui : `DELETE /friends/:userId` fait les deux) |
| `PUT /friends/:userId/close` | `{ "close": true }` | `204` — liste « amis proches » (stories privées) |
| `GET /friends/close` | — | `string[]` (identifiants) |
| `GET /streaks` | — | `{ friend: Friend, flame: { days, atRisk }, best: number }[]` trié par `days` décroissant |

### Règle des flammes (doc de cadrage)
- La flamme continue si chacun des deux a écrit à l'autre au moins une fois dans la journée (heure de Nouakchott).
- `atRisk: true` : la journée a commencé et au moins l'un des deux n'a pas encore écrit.
- Mise à jour à chaque message (une écriture par jour et par personne), pas de calcul global la nuit.

### Temps réel
- Événement `streak:updated` dans la conversation : `{ "conversationId": "…", "flame": { "days": 30, "atRisk": false }, "milestone": 30 }`.
  `milestone` vaut 7, 30, 100 ou 365 le jour où le palier est atteint (sinon `null`) : l'app lance l'animation.
- Notification vers 20 h si une flamme risque de s'éteindre (désactivable dans les réglages).

---

## 9. Groupes

Existe : `POST /conversations/group { title, memberIds }` (amis uniquement, le créateur est admin),
rôles `ConversationMember.role` (`MEMBER` / `ADMIN`), `mutedUntil`.

```ts
GroupInfo {
  id: string; title: string; photoUrl: string | null;
  members: { id: string; displayName: string; role: 'admin' | 'member'; online: boolean; isMe: boolean }[];
  myRole: 'admin' | 'member';
  mutedUntil: string | null;   // date ISO ou 'always'
}
```
| Route | Corps | Réponse / droits |
| --- | --- | --- |
| `GET /groups/:id` | — | `GroupInfo` (membres seulement) |
| `PATCH /groups/:id` | `{ "title": "…", "photoKey": "groups/…" }` | `204` — admin |
| `POST /groups/:id/members` | `{ "userIds": ["…"] }` | `204` — admin, amis de l'admin, message système « X a ajouté Y » |
| `DELETE /groups/:id/members/:userId` | — | `204` — admin |
| `PUT /groups/:id/members/:userId/role` | `{ "role": "admin" }` | `204` — admin ; le dernier admin ne peut pas se retirer le rôle |
| `DELETE /groups/:id/members/me` | — | `204` — quitter ; si plus d'admin, le plus ancien membre le devient |
| `PUT /conversations/:id/mute` | `{ "until": "2026-11-10T…Z" }` ou `"always"` ou `null` | `204` — tout membre ; coupe les notifications push |
| `GET /conversations` | — | ajouter `mutedUntil` (existe) et `pinned` |

## 10. Communautés (suite)

Existe : arbre école, `GET /communities/mine`, `PUT /communities/:unitId/members/:userId/role`, alias (`@RSS-L2`),
annonces réservées aux délégués/enseignants/admins hors promotion, épinglage de messages.

| Route | Corps | Réponse |
| --- | --- | --- |
| `GET /communities/mine` | — | `{ community: Community, role: 'member'|'delegate'|'teacher'|'admin', conversationId, alias, unread }[]` (tous types, §4) |
| `GET /communities/:id` | — | `{ community, parent, joined, role, conversationId, alias, announcements: { id, body, authorName, createdAt }[], children: (Community & { joined })[] }` |
| `DELETE /communities/:id/membership` | — | `204` — quitter |
| `GET /conversations/:id/mention-suggestions?q=RS` | — | `{ alias, name, memberCount, allowed }[]` — `allowed` si délégué / enseignant / admin de la communauté |
| `GET /conversations/:id` | — | ajouter `communityId` et `pinned: { body, senderName } | null` (dernière annonce épinglée) |

Mentions (doc de cadrage) : `@alias` dans un message notifie tous les membres de la communauté (envoi en
tâche de fond), seulement si l'auteur en a le droit, avec une limite de quelques mentions par jour ;
chaque membre peut couper les mentions d'une communauté.

---

## 11. Profil et réglages

Existe : `GET/PATCH /users/me` (nom, bio, langue, `whoCanMessage`, `whoSeesOnline`), `GET /auth/sessions`,
`DELETE /auth/sessions/:id` (déjà branchés côté app pour « Appareils connectés »).

| Route | Corps | Réponse |
| --- | --- | --- |
| `GET /users/me/overview` | — | `{ user: User (avec status), friends, flames, bestFlame, communities }` |
| `PUT /users/me/profile` | ajouter `"status": "Au travail" \| null` (40 caractères max) | `User` |
| `GET /users/me/privacy` | — | `{ whoCanMessage, whoSeesStories: 'friends'\|'close', whoSeesOnline, whoSeesFlames, readReceipts: boolean }` |
| `PATCH /users/me/privacy` | champs partiels ci-dessus | même forme |
| `GET /users/me/notification-settings` | — | `{ messages, groups, mentions, streaks, closeStories, preview: boolean, mutedMentionCommunities: string[] }` |
| `PATCH /users/me/notification-settings` | champs partiels | même forme |
| `DELETE /users/me` | — | `204` — supprime compte, messages et médias (loi sur les données personnelles), révoque toutes les sessions |

Règles côté serveur :
- `readReceipts: false` : ne pas envoyer mes curseurs « lu » aux autres, et ne pas m'envoyer les leurs.
- `whoSeesFlames`, `whoSeesOnline` : filtrer `flame` et `online` dans les réponses destinées aux autres.
- Langue, thème, économie de données et téléchargement automatique restent **sur l'appareil** (aucune route).

---

## 12. Branchement sur le serveur actuel (étape 7)

Lancer l'app sur le vrai serveur : `EXPO_PUBLIC_DATA=api npx expo start`
(adresse du serveur : `EXPO_PUBLIC_API_URL`, sinon l'IP de l'ordinateur sur le port 3000 ;
sur le web, l'origine d'Expo doit figurer dans `CORS_ORIGINS`).

### Déjà branché (routes existantes, aucune modification du serveur)
| Écran | Routes utilisées |
| --- | --- |
| Inscription par e-mail + code | `POST /auth/register`, `POST /auth/verify-email` (voir « pont » ci-dessous) |
| Profil (nom, bio) | `GET/PATCH /users/me` |
| Discussions | `GET /conversations` |
| Conversation (texte) | `GET /conversations/:id`, `GET …/messages?beforeSeq=`, `POST …/messages`, `POST …/read`, `DELETE /messages/:id` |
| Temps réel | Socket.IO : `message:new`, `message:updated`, `receipt`, `typing` (reçu **et** envoyé) |
| Amis | `GET /friends`, `GET /friends/requests`, `POST /friends/:userId`, `POST /friends/requests/:id/accept`, `DELETE /friends/:userId` (refuser, annuler, retirer), `GET/POST/DELETE /blocks` |
| Recherche de personnes | `GET /users?q=` (par **nom** : pas encore de noms d'utilisateur) |
| Nouveau groupe, infos du groupe | `POST /conversations/group`, `GET /conversations/:id` |
| Communautés (école → filière → promo) | `GET /communities`, `GET /communities/mine`, `POST /communities/join`, annonces = messages épinglés |
| Confidentialité | `PATCH /users/me` (`whoCanMessage`, `whoSeesOnline`) |
| Appareils, déconnexion | `GET/DELETE /auth/sessions`, `POST /auth/logout` |

Tout le reste répond « Bientôt sur le serveur » dans l'app (photos, vocaux, réactions, stories, flammes,
amis proches, QR code, centres d'intérêt, villes, entreprises, gestion des groupes, notifications,
suppression du compte) : formes attendues aux sections 1 à 11.

### Pont temporaire à retirer avec la section 1
Le serveur demande un mot de passe, l'app n'en a pas. À l'inscription, l'app envoie un mot de passe
aléatoire jamais montré, puis vérifie le code reçu par e-mail. Conséquence : **un compte déjà vérifié ne
peut pas se reconnecter** après une déconnexion (message « Ce compte existe déjà… »). Le téléphone et
les adresses hors `@supnum.mr` sont refusés avec un message clair.

Gardés sur le téléphone en attendant les sections 2 et 11 : nom d'utilisateur, photo de profil, statut.

### Écarts trouvés en branchant (petits ajouts côté serveur)
| Route | Ce qui manque | Contournement actuel dans l'app |
| --- | --- | --- |
| Envoi d'un message | Le serveur avance en silence le curseur « lu » de l'auteur, sans événement `receipt` | L'app considère qu'un message reçu de X veut dire « X a lu ce qui précède ». Mieux : émettre `receipt` |
| `GET /conversations/:id/messages` | Sans paramètre, renvoie les 50 **plus anciens** | L'app demande `beforeSeq = lastSeq + 1`. Mieux : les plus récents par défaut |
| `GET /auth/sessions` | `current: boolean` | L'app lit l'identifiant de session (`sid`) dans le jeton d'accès |
| `GET /friends/requests` | `createdAt` de chaque demande | Affiché « à l'instant » |
| `GET /conversations` | `lastMessage.status` (voir §5) | Coche simple dans la liste jusqu'à l'ouverture |
| `GET /communities` | Niveau lisible d'une promo (`level: "L2"`) | La promo s'affiche « RSS promo 2028 » au lieu de « L2 » |
| Liste et détail | `peer.online` (voir §5) | Toujours « vu récemment » |
