/**
 * Communautés SupNum créées d'avance (année universitaire 2026-2027).
 * À VÉRIFIER avec l'administration : la liste exacte des filières et leurs sigles.
 * Chaque promotion est nommée par son année de sortie ; les alias L1/L2/L3 pointent
 * vers la bonne promotion et se changent chaque septembre (voir rotateAliases).
 */
import { ConversationType, OrgUnitKind, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ACADEMIC_YEAR_END = 2027; // année 2026-2027 : les L3 sortent en 2027
const PROGRAMS = [
  {
    slug: 'dsi',
    name: 'Développement des systèmes d’information',
    alias: 'DSI',
  },
  { slug: 'rss', name: 'Réseaux, systèmes et sécurité', alias: 'RSS' },
  { slug: 'cnm', name: 'Création numérique et multimédia', alias: 'CNM' },
];
const LEVELS = ['L3', 'L2', 'L1'];

async function unit(
  kind: OrgUnitKind,
  slug: string,
  name: string,
  path: string,
  parentId: string | null,
  graduationYear?: number,
) {
  const u = await prisma.orgUnit.upsert({
    where: { path },
    create: { kind, slug, name, path, parentId, graduationYear },
    update: { name },
  });
  await prisma.conversation.upsert({
    where: { unitId: u.id },
    create: { type: ConversationType.COMMUNITY, unitId: u.id, title: name },
    update: { title: name },
  });
  return u;
}

async function main() {
  const root = await unit(
    OrgUnitKind.INSTITUTION,
    'supnum',
    'SupNum',
    'supnum',
    null,
  );
  await prisma.orgAlias.upsert({
    where: { alias: 'SupNum' },
    create: { alias: 'SupNum', unitId: root.id },
    update: { unitId: root.id },
  });
  for (const p of PROGRAMS) {
    const program = await unit(
      OrgUnitKind.PROGRAM,
      p.slug,
      p.name,
      `supnum.${p.slug}`,
      root.id,
    );
    await prisma.orgAlias.upsert({
      where: { alias: p.alias },
      create: { alias: p.alias, unitId: program.id },
      update: { unitId: program.id },
    });
    for (let i = 0; i < LEVELS.length; i++) {
      const year = ACADEMIC_YEAR_END + i;
      const promo = await unit(
        OrgUnitKind.PROMOTION,
        `promo${year}`,
        `${p.alias} promo ${year}`,
        `supnum.${p.slug}.promo${year}`,
        program.id,
        year,
      );
      const alias = `${p.alias}-${LEVELS[i]}`;
      await prisma.orgAlias.upsert({
        where: { alias },
        create: { alias, unitId: promo.id },
        update: { unitId: promo.id },
      });
    }
  }
  const units = await prisma.orgUnit.count();
  console.log(`Seed terminé : ${units} communautés.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
