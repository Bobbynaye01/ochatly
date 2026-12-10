import { Prisma } from '@prisma/client';

// Champs d'un utilisateur visibles par les autres : jamais l'e-mail ni le mot de passe.
export const publicUserSelect = {
  id: true,
  displayName: true,
  bio: true,
} satisfies Prisma.UserSelect;
