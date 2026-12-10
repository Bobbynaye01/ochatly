/**
 * Donne le rôle ADMIN de la plateforme (modération : supprimer Reels, publications,
 * commentaires ; file des signalements). Personne ne peut se l'attribuer depuis l'app.
 *
 * Usage : npm run admin:platform -- <email> ["Nom affiché"]
 * - le compte existe : il devient ADMIN, son mot de passe ne change pas ;
 * - sinon il est créé (e-mail vérifié) avec un mot de passe aléatoire affiché une seule fois.
 * Retirer le rôle : npm run admin:platform -- <email> --retirer
 */
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const [raw, arg] = process.argv.slice(2);
  if (!raw)
    throw new Error(
      'Usage : npm run admin:platform -- <email> ["Nom affiché" | --retirer]',
    );
  const email = raw.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });

  if (arg === '--retirer') {
    if (!existing) throw new Error(`Aucun compte ${email}.`);
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: UserRole.USER },
    });
    console.log(`${email} n'est plus administrateur.`);
    return;
  }

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: UserRole.ADMIN },
    });
    console.log(
      `${email} est maintenant administrateur (mot de passe inchangé).`,
    );
    return;
  }

  const password = randomBytes(12).toString('base64url');
  await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(password),
      displayName: arg || 'Modération Ochatly',
      emailVerifiedAt: new Date(),
      role: UserRole.ADMIN,
    },
  });
  console.log(`Compte administrateur créé : ${email}`);
  console.log(`Mot de passe (affiché une seule fois) : ${password}`);
}

main()
  .catch((e: Error) => {
    console.error(e.message);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
