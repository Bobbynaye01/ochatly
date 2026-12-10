import type { Announcement, ChatPreview, Community, CommunityRole, Interest } from '../models';

// Données fictives réalistes : noms mauritaniens, communautés variées (pas seulement des écoles).
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export const interests: Interest[] = [
  { id: 'tech', label: { fr: 'Tech', ar: 'تقنية' }, icon: 'code-slash-outline' },
  { id: 'football', label: { fr: 'Football', ar: 'كرة القدم' }, icon: 'football-outline' },
  { id: 'business', label: { fr: 'Entrepreneuriat', ar: 'ريادة الأعمال' }, icon: 'briefcase-outline' },
  { id: 'music', label: { fr: 'Musique', ar: 'موسيقى' }, icon: 'musical-notes-outline' },
  { id: 'food', label: { fr: 'Cuisine', ar: 'طبخ' }, icon: 'restaurant-outline' },
  { id: 'faith', label: { fr: 'Spiritualité', ar: 'روحانيات' }, icon: 'moon-outline' },
  { id: 'travel', label: { fr: 'Voyage', ar: 'سفر' }, icon: 'airplane-outline' },
];

export const communities: Community[] = [
  // Villes
  { id: 'city-nkc', type: 'city', name: 'Nouakchott', parentId: null, verified: true, memberCount: 18420 },
  { id: 'city-ndb', type: 'city', name: 'Nouadhibou', parentId: null, verified: true, memberCount: 4210 },
  { id: 'city-atr', type: 'city', name: 'Atar', parentId: null, verified: true, memberCount: 860 },
  // Écoles et leur structure propre
  { id: 'sch-supnum', type: 'school', name: 'SupNum – Institut supérieur du numérique', parentId: null, verified: true, memberCount: 1240 },
  { id: 'sch-una', type: 'school', name: 'Université de Nouakchott', parentId: null, verified: true, memberCount: 9800 },
  { id: 'sch-iscae', type: 'school', name: 'ISCAE', parentId: null, verified: true, memberCount: 2100 },
  { id: 'sch-esp', type: 'school', name: 'École supérieure polytechnique', parentId: null, verified: true, memberCount: 1500 },
  { id: 'sup-dsi', type: 'school', name: 'Développement des systèmes d’information (DSI)', parentId: 'sch-supnum', verified: true, memberCount: 420 },
  { id: 'sup-rss', type: 'school', name: 'Réseaux, systèmes et sécurité (RSS)', parentId: 'sch-supnum', verified: true, memberCount: 390 },
  { id: 'sup-cnm', type: 'school', name: 'Création numérique et multimédia (CNM)', parentId: 'sch-supnum', verified: true, memberCount: 300 },
  ...['dsi', 'rss', 'cnm'].flatMap((p) =>
    [
      { level: 'L1', year: 2029 },
      { level: 'L2', year: 2028 },
      { level: 'L3', year: 2027 },
    ].map(({ level, year }) => ({
      id: `sup-${p}-${level.toLowerCase()}`,
      type: 'school' as const,
      name: level,
      parentId: `sup-${p}`,
      verified: true,
      graduationYear: year,
      memberCount: 90 + year % 7 * 11,
    })),
  ),
  { id: 'una-fst', type: 'school', name: 'Faculté des sciences et techniques', parentId: 'sch-una', verified: true },
  { id: 'una-flsh', type: 'school', name: 'Lettres et sciences humaines', parentId: 'sch-una', verified: true },
  { id: 'una-fst-l1', type: 'school', name: 'L1', parentId: 'una-fst', verified: true, graduationYear: 2029 },
  { id: 'una-fst-l2', type: 'school', name: 'L2', parentId: 'una-fst', verified: true, graduationYear: 2028 },
  { id: 'una-flsh-l1', type: 'school', name: 'L1', parentId: 'una-flsh', verified: true, graduationYear: 2029 },
  // Entreprises
  { id: 'co-mauritel', type: 'company', name: 'Mauritel', parentId: null, verified: true, memberCount: 640 },
  { id: 'co-snim', type: 'company', name: 'SNIM', parentId: null, verified: true, memberCount: 1900 },
  { id: 'co-bmci', type: 'company', name: 'BMCI', parentId: null, verified: false, memberCount: 310 },
  // Passions
  { id: 'int-dev', type: 'interest', name: 'Développeurs de Mauritanie', parentId: null, verified: false, memberCount: 3200 },
  { id: 'int-foot', type: 'interest', name: 'Supporters des Mourabitounes', parentId: null, verified: false, memberCount: 7400 },
  { id: 'int-cuisine', type: 'interest', name: 'Cuisine mauritanienne', parentId: null, verified: false, memberCount: 2100 },
];

export const takenUsernames = new Set(['ahmed', 'admin', 'oh', 'chatly', 'mohamed', 'fatimetou', 'supnum', 'aicha']);

export const conversations: ChatPreview[] = [
  {
    id: 'c-mariem', type: 'DIRECT', title: 'Mariem Mint Ahmed', online: true, closeFriend: true, pinned: true, muted: false,
    unread: 2, flame: { days: 128, atRisk: false }, typing: true,
    lastMessage: { kind: 'text', text: 'On se retrouve à 18 h ?', mine: false, status: 'delivered' }, updatedAt: ago(2),
  },
  {
    id: 'c-promo', type: 'COMMUNITY', title: 'RSS · L2 promo 2028', online: false, closeFriend: false, pinned: true, muted: false,
    unread: 14, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'Examen de réseaux lundi 8 h, salle 3', mine: false, status: 'delivered', senderName: 'Délégué' }, updatedAt: ago(25),
  },
  {
    id: 'c-sidi', type: 'DIRECT', title: 'Sidi Ould Mohamed', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 0, flame: { days: 42, atRisk: true }, typing: false,
    lastMessage: { kind: 'voice', text: '', mine: true, status: 'read', durationSec: 34 }, updatedAt: ago(60 * 20),
  },
  {
    id: 'c-famille', type: 'GROUP', title: 'Famille Ahmed Salem', online: false, closeFriend: false, pinned: false, muted: true,
    unread: 5, flame: null, typing: false,
    lastMessage: { kind: 'photo', text: '', mine: false, status: 'delivered', senderName: 'Maman' }, updatedAt: ago(45),
  },
  {
    id: 'c-khadijetou', type: 'DIRECT', title: 'Khadijetou Brahim', online: true, closeFriend: true, pinned: false, muted: false,
    unread: 0, flame: { days: 7, atRisk: false }, typing: false,
    lastMessage: { kind: 'text', text: 'Merci pour les notes du cours !', mine: true, status: 'read' }, updatedAt: ago(90),
  },
  {
    id: 'c-dev', type: 'GROUP', title: 'Projet appli mobile', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 1, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'J’ai poussé la maquette sur le dépôt', mine: false, status: 'delivered', senderName: 'Yahya' }, updatedAt: ago(150),
  },
  {
    id: 'c-aminetou', type: 'DIRECT', title: 'Aminetou Sow', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 0, flame: { days: 9, atRisk: true }, typing: false,
    lastMessage: { kind: 'text', text: 'Bonne nuit', mine: false, status: 'read' }, updatedAt: ago(60 * 26),
  },
  {
    id: 'c-cheikh', type: 'DIRECT', title: 'Cheikh Diallo', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 0, flame: { days: 29, atRisk: true }, typing: false,
    lastMessage: { kind: 'text', text: 'Ok, je t’envoie ça demain', mine: true, status: 'delivered' }, updatedAt: ago(60 * 50),
  },
  {
    id: 'c-com-supnum', type: 'COMMUNITY', title: 'SupNum', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 1, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'Inscriptions au second semestre jusqu’au 15 novembre', mine: false, status: 'delivered', senderName: 'Administration' }, updatedAt: ago(60 * 5),
  },
  {
    id: 'c-com-nkc', type: 'COMMUNITY', title: 'Nouakchott', online: false, closeFriend: false, pinned: false, muted: true,
    unread: 23, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'Quelqu’un connaît un bon réparateur de téléphones à Ksar ?', mine: false, status: 'delivered', senderName: 'Oumar' }, updatedAt: ago(60 * 8),
  },
  {
    id: 'c-com-rss', type: 'COMMUNITY', title: 'Réseaux, systèmes et sécurité (RSS)', online: false, closeFriend: false, pinned: false, muted: false,
    unread: 0, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'Les TP de sécurité réseau commencent la semaine prochaine', mine: false, status: 'delivered', senderName: 'Dr. Ahmedou' }, updatedAt: ago(60 * 30),
  },
  {
    id: 'c-com-dev', type: 'COMMUNITY', title: 'Développeurs de Mauritanie', online: false, closeFriend: false, pinned: false, muted: true,
    unread: 8, flame: null, typing: false,
    lastMessage: { kind: 'text', text: 'Meetup Flutter vs React Native samedi ?', mine: false, status: 'delivered', senderName: 'Ely' }, updatedAt: ago(60 * 26),
  },
];

// ——— Mes communautés (rôle, discussion, alias de mention) ———

export const memberships: { communityId: string; role: CommunityRole; conversationId: string }[] = [
  { communityId: 'sch-supnum', role: 'member', conversationId: 'c-com-supnum' },
  { communityId: 'sup-rss', role: 'member', conversationId: 'c-com-rss' },
  { communityId: 'sup-rss-l2', role: 'delegate', conversationId: 'c-promo' },
  { communityId: 'city-nkc', role: 'member', conversationId: 'c-com-nkc' },
  { communityId: 'int-dev', role: 'member', conversationId: 'c-com-dev' },
];

export const aliases: Record<string, string> = {
  'sch-supnum': 'SupNum',
  'sup-rss': 'RSS',
  'sup-rss-l2': 'RSS-L2',
  'sup-dsi-l2': 'DSI-L2',
  'city-nkc': 'Nouakchott',
  'int-dev': 'DevMauritanie',
};

export const announcements: Record<string, Announcement[]> = {
  'sch-supnum': [
    { id: 'a1', body: 'Inscriptions au second semestre jusqu’au 15 novembre, au bureau de la scolarité.', authorName: 'Administration SupNum', createdAt: ago(60 * 5) },
    { id: 'a2', body: 'Journée portes ouvertes samedi de 9 h à 13 h.', authorName: 'Administration SupNum', createdAt: ago(60 * 50) },
  ],
  'sup-rss': [{ id: 'a3', body: 'Les TP de sécurité réseau commencent la semaine prochaine (salle B2).', authorName: 'Dr. Ahmedou', createdAt: ago(60 * 30) }],
  'sup-rss-l2': [{ id: 'a4', body: 'Examen de réseaux lundi 8 h, salle 3. Apportez votre carte d’étudiant.', authorName: 'Délégué RSS-L2', createdAt: ago(25) }],
  'city-nkc': [{ id: 'a5', body: 'Coupure d’eau prévue jeudi matin à Tevragh Zeina.', authorName: 'Modération Nouakchott', createdAt: ago(60 * 20) }],
};
