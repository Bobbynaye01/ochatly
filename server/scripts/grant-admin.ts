/**
 * Nomme le premier administrateur d'une unité (personne ne peut le faire depuis l'app).
 * Usage : npm run admin:grant -- prenom@supnum.mr supnum
 */
import { MemberRole, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const [email, path] = process.argv.slice(2);
  if (!email || !path) {
    throw new Error(
      'Usage : npm run admin:grant -- <email> <chemin, ex. supnum>',
    );
  }
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: email.toLowerCase() },
  });
  const unit = await prisma.orgUnit.findUniqueOrThrow({ where: { path } });
  await prisma.membership.upsert({
    where: { userId_unitId: { userId: user.id, unitId: unit.id } },
    create: { userId: user.id, unitId: unit.id, role: MemberRole.ADMIN },
    update: { role: MemberRole.ADMIN },
  });
  console.log(
    `${email} est admin de ${path}. Rejoindre les conversations : via l'API /communities/.../role.`,
  );
}

main()
  .catch((e: Error) => {
    console.error(e.message);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
