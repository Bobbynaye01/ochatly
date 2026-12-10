/**
 * Données de démonstration d'Ochatly (Superbiz Challenge).
 * Toutes les personnes et tous les contenus créés ici sont FICTIFS et marqués `isDemo`
 * (badge « Démo » dans l'application). Relancer le script les recrée à l'identique.
 *
 *   npm run db:seed-demo
 *
 * Le compte de démonstration utilise DEMO_ACCOUNT_EMAIL (par défaut demo@ochatly.app)
 * et DEMO_ACCOUNT_PASSWORD (par défaut « ochatly-demo »).
 */
import {
  ConversationType,
  OpportunityType,
  PrismaClient,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';

const prisma = new PrismaClient();
const DEMO_EMAIL = process.env.DEMO_ACCOUNT_EMAIL ?? 'demo@ochatly.app';
const DEMO_PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD ?? 'ochatly-demo';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);
const daysFromNow = (d: number) => new Date(Date.now() + d * 24 * 3600_000);

const PEOPLE = [
  {
    key: 'demo',
    name: 'Amina Démo',
    username: 'amina.demo',
    headline: 'Fondatrice d’une startup agritech · compte de démonstration',
    city: 'Nouakchott',
    skills: ['product', 'agritech', 'pitch'],
    interests: ['startup', 'design', 'développement web', 'financement'],
    goals: ['cofounder', 'funding', 'mentee'],
    bio: 'Je construis une app qui relie les maraîchers aux restaurants. Compte de démonstration d’Ochatly.',
  },
  {
    key: 'sidi',
    name: 'Sidi Ould Ahmed',
    username: 'sidi.dev',
    headline: 'Développeur full-stack · React & NestJS',
    city: 'Nouakchott',
    skills: ['développement web', 'react', 'nestjs'],
    interests: ['startup', 'ia', 'open source'],
    goals: ['cofounder', 'job'],
    bio: 'Diplômé SupNum, je cherche un projet à impact.',
  },
  {
    key: 'fatou',
    name: 'Fatou Ndiaye',
    username: 'fatou.design',
    headline: 'Designer UI/UX · identités de marque',
    city: 'Dakar',
    skills: ['design', 'ui/ux', 'branding'],
    interests: ['startup', 'mode', 'agritech'],
    goals: ['clients', 'network'],
    bio: 'Je donne une image premium aux jeunes marques africaines.',
  },
  {
    key: 'karim',
    name: 'Karim Benali',
    username: 'karim.invest',
    headline: 'Business angel · fintech et agritech',
    city: 'Casablanca',
    skills: ['financement', 'stratégie', 'mentorat'],
    interests: ['agritech', 'fintech', 'pitch'],
    goals: ['invest', 'mentor'],
    bio: 'J’accompagne les fondateurs du Maghreb et du Sahel, du prototype à la première levée.',
  },
  {
    key: 'mariem',
    name: 'Mariem Sall',
    username: 'mariem.mkt',
    headline: 'Growth marketing · communautés en ligne',
    city: 'Nouakchott',
    skills: ['marketing', 'communauté', 'réseaux sociaux'],
    interests: ['startup', 'e-commerce'],
    goals: ['job', 'network'],
    bio: 'J’aide les marques à trouver leurs 1 000 premiers clients.',
  },
  {
    key: 'yacoub',
    name: 'Yacoub Diop',
    username: 'yacoub.data',
    headline: 'Data scientist · IA appliquée',
    city: 'Nouakchott',
    skills: ['ia', 'data', 'python'],
    interests: ['agritech', 'santé', 'enseignement'],
    goals: ['mentor', 'network'],
    bio: 'Je forme les étudiants à l’IA, le samedi matin.',
  },
  {
    key: 'lina',
    name: 'Lina Haddad',
    username: 'lina.events',
    headline: 'Organisatrice de hackathons · Tech4Good',
    city: 'Tunis',
    skills: ['événementiel', 'partenariats'],
    interests: ['startup', 'éducation', 'ia'],
    goals: ['hiring', 'network'],
    bio: 'Hackathons, bootcamps et concours pour les jeunes talents.',
  },
] as const;

type Key = (typeof PEOPLE)[number]['key'];

async function main() {
  // Repartir de zéro : seules les données de démonstration sont supprimées.
  const removed = await prisma.user.deleteMany({ where: { isDemo: true } });
  console.log(
    `Démo : ${removed.count} compte(s) de démonstration remplacé(s).`,
  );

  const passwordHash = await argon2.hash(DEMO_PASSWORD);
  const users = {} as Record<Key, string>;
  for (const p of PEOPLE) {
    const u = await prisma.user.create({
      data: {
        email: p.key === 'demo' ? DEMO_EMAIL : `${p.username}@demo.ochatly.app`,
        passwordHash,
        displayName: p.name,
        username: p.username,
        headline: p.headline,
        city: p.city,
        bio: p.bio,
        skills: [...p.skills],
        interests: [...p.interests],
        goals: [...p.goals],
        emailVerifiedAt: new Date(),
        isDemo: true,
        createdAt: hoursAgo(24 * 30),
      },
    });
    users[p.key] = u.id;
  }

  // Abonnements : la démo suit tout le monde, la plupart la suivent.
  const follows: [Key, Key][] = [
    ['demo', 'sidi'],
    ['demo', 'fatou'],
    ['demo', 'karim'],
    ['demo', 'yacoub'],
    ['demo', 'lina'],
    ['sidi', 'demo'],
    ['fatou', 'demo'],
    ['karim', 'demo'],
    ['mariem', 'demo'],
    ['yacoub', 'demo'],
    ['sidi', 'yacoub'],
    ['fatou', 'mariem'],
    ['karim', 'lina'],
    ['lina', 'yacoub'],
    ['mariem', 'sidi'],
  ];
  await prisma.follow.createMany({
    data: follows.map(([a, b]) => ({
      followerId: users[a],
      followingId: users[b],
    })),
  });

  const posts: {
    by: Key;
    h: number;
    body: string;
    likes: Key[];
    comments: [Key, string][];
  }[] = [
    {
      by: 'karim',
      h: 2,
      body: 'Fondateurs du Sahel : ce qui me convainc dans un premier rendez-vous, ce n’est pas le business plan de 40 pages. C’est un client qui paie déjà, même 10. Montrez-moi la traction, aussi petite soit-elle.\n\n#startup #financement',
      likes: ['demo', 'sidi', 'mariem', 'lina'],
      comments: [
        [
          'demo',
          'Merci Karim ! Nous avons 6 restaurants pilotes, je vous écris en privé.',
        ],
        [
          'mariem',
          'Tellement vrai. Les premiers clients valent plus que n’importe quelle slide.',
        ],
      ],
    },
    {
      by: 'demo',
      h: 5,
      body: 'Grande nouvelle : notre prototype relie maintenant 12 maraîchers de Rosso à 6 restaurants de Nouakchott 🌱 Prochaine étape : le paiement mobile. Je cherche un·e associé·e technique, intéressé·e ?\n\n#agritech #cofondateur',
      likes: ['sidi', 'fatou', 'karim', 'yacoub'],
      comments: [
        [
          'sidi',
          'Très intéressé, j’ai déjà intégré des API de paiement mobile. On en parle ?',
        ],
        ['karim', 'Bravo Amina, belle progression en un mois.'],
      ],
    },
    {
      by: 'fatou',
      h: 9,
      body: 'Avant / après : refonte complète de l’identité d’une coopérative de couscous de Thiès. Une marque claire, c’est +30 % de ventes en boutique en deux mois. Le design n’est pas un luxe, c’est un outil de vente.',
      likes: ['demo', 'mariem'],
      comments: [['mariem', 'Le nouveau packaging est superbe !']],
    },
    {
      by: 'yacoub',
      h: 14,
      body: 'Atelier gratuit samedi 10 h à SupNum : « Votre premier modèle d’IA en Python, sans maths compliquées ». 30 places, inscription dans les Opportunités d’Ochatly. #ia #formation',
      likes: ['sidi', 'lina', 'demo'],
      comments: [],
    },
    {
      by: 'lina',
      h: 20,
      body: 'Le Hackathon Tech4Good Afrique du Nord & Sahel ouvre ses candidatures ! 48 h pour résoudre un vrai problème d’eau, d’énergie ou d’agriculture. Équipes de 3 à 5, profils mixtes bienvenus.',
      likes: ['yacoub', 'karim'],
      comments: [['yacoub', 'Je viendrai comme mentor IA 💡']],
    },
    {
      by: 'mariem',
      h: 30,
      body: '3 leçons après 100 campagnes pour des PME :\n1. Une communauté WhatsApp bien animée bat une pub mal ciblée.\n2. Les vidéos de 15 secondes tournées au téléphone convertissent mieux que les productions léchées.\n3. Répondre aux commentaires en moins d’une heure double l’engagement.',
      likes: ['demo', 'fatou', 'sidi', 'karim', 'lina'],
      comments: [],
    },
    {
      by: 'sidi',
      h: 44,
      body: 'J’ai publié en open source un petit kit pour accepter les paiements mobiles dans une app web. Si vous construisez un produit en Mauritanie ou au Sénégal, servez-vous et dites-moi ce qui manque ! #opensource',
      likes: ['demo', 'yacoub'],
      comments: [['demo', 'Exactement ce qu’il nous fallait, merci !']],
    },
    {
      by: 'karim',
      h: 70,
      body: 'Le meilleur conseil que j’ai reçu : « Parle à 50 clients avant d’écrire une ligne de code. » Le deuxième meilleur : « Puis écris la ligne de code. »',
      likes: ['mariem', 'sidi', 'fatou'],
      comments: [],
    },
  ];
  const postIds: string[] = [];
  for (const p of posts) {
    const post = await prisma.post.create({
      data: {
        authorId: users[p.by],
        body: p.body,
        isDemo: true,
        createdAt: hoursAgo(p.h),
        likeCount: p.likes.length,
        commentCount: p.comments.length,
        likes: {
          create: p.likes.map((k) => ({
            userId: users[k],
            createdAt: hoursAgo(p.h - 0.5),
          })),
        },
        comments: {
          create: p.comments.map(([k, body], i) => ({
            authorId: users[k],
            body,
            isDemo: true,
            createdAt: hoursAgo(p.h - 0.2 - i * 0.3),
          })),
        },
      },
    });
    postIds.push(post.id);
  }
  // Un partage pour montrer la fonctionnalité.
  await prisma.post.create({
    data: {
      authorId: users.mariem,
      body: 'À lire par tous les fondateurs 👇',
      repostOfId: postIds[0],
      isDemo: true,
      createdAt: hoursAgo(1),
    },
  });
  await prisma.post.update({
    where: { id: postIds[0] },
    data: { repostCount: 1 },
  });

  const opp = (
    by: Key,
    type: OpportunityType,
    title: string,
    organization: string,
    description: string,
    extra: {
      location?: string;
      remote?: boolean;
      deadline?: Date;
      tags?: string[];
      h?: number;
    } = {},
  ) =>
    prisma.opportunity.create({
      data: {
        authorId: users[by],
        type,
        title,
        organization,
        description,
        location: extra.location,
        remote: extra.remote ?? false,
        deadline: extra.deadline,
        tags: extra.tags ?? [],
        isDemo: true,
        createdAt: hoursAgo(extra.h ?? 10),
      },
    });
  await opp(
    'lina',
    'CONTEST',
    'Hackathon Tech4Good Afrique du Nord & Sahel',
    'Tech4Good (fictif)',
    '48 heures pour prototyper une solution aux défis de l’eau, de l’énergie ou de l’agriculture. Mentors, repas et prix pour les trois meilleures équipes.',
    {
      location: 'Nouakchott',
      deadline: daysFromNow(18),
      tags: ['hackathon', 'impact', 'ia'],
      h: 20,
    },
  );
  await opp(
    'yacoub',
    'TRAINING',
    'Atelier : votre premier modèle d’IA en Python',
    'Club IA SupNum (fictif)',
    'Atelier pratique de 3 heures pour débutants. Apportez votre ordinateur, on repart avec un modèle qui classe des photos de cultures.',
    {
      location: 'SupNum, Nouakchott',
      deadline: daysFromNow(4),
      tags: ['ia', 'python', 'gratuit'],
      h: 14,
    },
  );
  await opp(
    'karim',
    'FUNDING',
    'Bourse d’amorçage agritech : 10 000 €',
    'Sahel Seed Fund (fictif)',
    'Financement non dilutif pour des projets agritech en phase de prototype au Sahel. Dossier court : vidéo de 2 minutes et premiers indicateurs.',
    {
      remote: true,
      deadline: daysFromNow(30),
      tags: ['agritech', 'financement'],
      h: 26,
    },
  );
  await opp(
    'sidi',
    'JOB',
    'Développeur·se React Native (CDI)',
    'PayLink Mauritanie (fictif)',
    'Rejoignez l’équipe qui construit le portefeuille mobile de demain. Expérience React ou React Native, goût du produit, français et arabe appréciés.',
    { location: 'Nouakchott', tags: ['react', 'mobile', 'fintech'], h: 36 },
  );
  await opp(
    'fatou',
    'INTERNSHIP',
    'Stage designer UI (6 mois)',
    'Studio Ndiaye (fictif)',
    'Stage pour étudiant·e en design : interfaces mobiles, chartes graphiques, ateliers clients. Télétravail possible deux jours par semaine.',
    {
      location: 'Dakar',
      remote: true,
      deadline: daysFromNow(12),
      tags: ['design', 'ui/ux'],
      h: 50,
    },
  );
  await opp(
    'karim',
    'ENTREPRENEURSHIP',
    'Programme d’incubation : 12 semaines',
    'Atlas Startup Lab (fictif)',
    'Mentorat hebdomadaire, ateliers pitch et accès à un réseau de 40 investisseurs. Pour les startups avec un prototype et au moins un client.',
    {
      location: 'Casablanca',
      remote: true,
      deadline: daysFromNow(25),
      tags: ['incubation', 'mentorat'],
      h: 60,
    },
  );

  const biz = (
    by: Key,
    name: string,
    category: string,
    tagline: string,
    description: string,
    services: string[],
    city: string,
  ) =>
    prisma.business.create({
      data: {
        ownerId: users[by],
        name,
        category,
        tagline,
        description,
        services,
        city,
        isDemo: true,
      },
    });
  await biz(
    'demo',
    'Maraîch’Express',
    'agritech',
    'Les légumes des maraîchers, livrés aux restaurants en 24 h',
    'Plateforme qui relie les maraîchers de la vallée du fleuve aux restaurants de Nouakchott : commandes groupées, prix justes, livraison suivie.',
    [
      'Approvisionnement des restaurants',
      'Commandes groupées',
      'Suivi des livraisons',
    ],
    'Nouakchott',
  );
  await biz(
    'fatou',
    'Studio Ndiaye',
    'design',
    'Identités de marque premium pour les jeunes entreprises',
    'Studio de design spécialisé dans les marques africaines : logo, charte, packaging et interfaces d’applications.',
    ['Logo et charte graphique', 'Packaging', 'Design d’applications'],
    'Dakar',
  );
  await biz(
    'mariem',
    'Sall Growth',
    'marketing',
    'Vos 1 000 premiers clients, sans gros budget',
    'Agence de growth marketing pour PME : communautés WhatsApp, contenus courts, campagnes locales mesurées.',
    ['Stratégie de lancement', 'Animation de communauté', 'Publicité locale'],
    'Nouakchott',
  );
  await biz(
    'yacoub',
    'DataSahel',
    'tech',
    'L’IA au service des PME et des ONG',
    'Tableaux de bord, prévisions et petits modèles d’IA utiles, livrés en quelques semaines.',
    ['Tableaux de bord', 'Prévisions', 'Formation IA'],
    'Nouakchott',
  );

  // Une conversation privée déjà commencée pour la démo de la messagerie.
  const conv = await prisma.conversation.create({
    data: {
      type: ConversationType.DIRECT,
      directKey: [users.demo, users.sidi].sort().join(':'),
      lastSeq: 3,
      members: {
        create: [
          { userId: users.demo, lastReadSeq: 2, lastDeliveredSeq: 3 },
          { userId: users.sidi, lastReadSeq: 3, lastDeliveredSeq: 3 },
        ],
      },
    },
  });
  const msgs: [Key, string][] = [
    [
      'sidi',
      'Salut Amina ! J’ai vu ton post, le paiement mobile c’est exactement ce que je fais.',
    ],
    ['demo', 'Super ! Tu serais dispo pour un café jeudi ?'],
    [
      'sidi',
      'Jeudi 17 h, ça me va. Je t’envoie mon kit open source d’ici là 🙌',
    ],
  ];
  for (const [i, [k, body]] of msgs.entries()) {
    await prisma.message.create({
      data: {
        conversationId: conv.id,
        seq: i + 1,
        senderId: users[k],
        clientId: randomUUID(),
        body,
        createdAt: hoursAgo(3 - i * 0.5),
      },
    });
  }

  // Quelques notifications non lues pour le compte de démonstration.
  await prisma.notification.createMany({
    data: [
      {
        userId: users.demo,
        actorId: users.sidi,
        type: 'COMMENT',
        postId: postIds[1],
        createdAt: hoursAgo(4.5),
      },
      {
        userId: users.demo,
        actorId: users.karim,
        type: 'LIKE',
        postId: postIds[1],
        createdAt: hoursAgo(4),
      },
      {
        userId: users.demo,
        actorId: users.mariem,
        type: 'FOLLOW',
        createdAt: hoursAgo(6),
      },
    ],
  });
  console.log(
    `Démo prête : connexion ${DEMO_EMAIL} / ${DEMO_PASSWORD} (ou bouton « Essayer la démo »).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
