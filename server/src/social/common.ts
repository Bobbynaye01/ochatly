import { Prisma } from '@prisma/client';

/** Carte publique d'un utilisateur dans le réseau social (jamais l'e-mail). */
export const userCardSelect = {
  id: true,
  displayName: true,
  username: true,
  avatarKey: true,
  headline: true,
  isDemo: true,
} satisfies Prisma.UserSelect;

export type UserCardRow = Prisma.UserGetPayload<{
  select: typeof userCardSelect;
}>;

export const mediaUrl = (key: string | null | undefined) =>
  key ? `/media/${key}` : null;

export function userCard(u: UserCardRow) {
  const { avatarKey, ...rest } = u;
  return { ...rest, avatarUrl: mediaUrl(avatarKey) };
}

/** Exclut les personnes que j'ai bloquées ou qui m'ont bloqué (filtre sur une relation User). */
export function notBlocked(me: string): Prisma.UserWhereInput {
  return {
    blocksMade: { none: { blockedId: me } },
    blocksReceived: { none: { blockerId: me } },
  };
}

/** Mots-clés : minuscules, sans doublons, sans vide, 30 au plus. */
export function cleanTags(list: string[] | undefined, max = 30): string[] {
  return [
    ...new Set(
      (list ?? [])
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0),
    ),
  ].slice(0, max);
}
