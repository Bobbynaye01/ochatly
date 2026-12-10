import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Paliers fêtés dans l'app (animation) ; ils changent aussi l'apparence de la flamme. */
export const FLAME_MILESTONES = [3, 7, 30, 100, 200, 365];

const DAY = 86_400_000;
/** Jour UTC (heure de Nouakchott) à minuit. */
export const dayOf = (d: Date) => new Date(Math.floor(d.getTime() / DAY) * DAY);

export interface FlameView {
  days: number;
  best: number;
  /** Personne n'a encore complété la journée : la flamme s'éteint à minuit UTC. */
  atRisk: boolean;
  /** Ce qu'il manque aujourd'hui : « me » (à moi d'écrire), « peer », ou les deux. */
  waitingFor: 'me' | 'peer' | 'both' | null;
  startedAt: string | null;
}

type StreakRow = {
  count: number;
  best: number;
  lastDay: Date | null;
  pendingDay: Date | null;
  pendingUserId: string | null;
  startedAt: Date | null;
};

/** Valeur affichée d'une flamme, à l'instant `now`. `null` si éteinte ou jamais allumée. */
export function flameView(
  s: StreakRow | null,
  me: string,
  now = new Date(),
): FlameView | null {
  if (!s || !s.lastDay || s.count === 0) return null;
  const today = dayOf(now).getTime();
  const last = s.lastDay.getTime();
  if (last < today - DAY) return null; // un jour entier sans échange réciproque : éteinte
  const doneToday = last === today;
  let waitingFor: FlameView['waitingFor'] = null;
  if (!doneToday) {
    const pendingToday = s.pendingDay?.getTime() === today;
    waitingFor = !pendingToday
      ? 'both'
      : s.pendingUserId === me
        ? 'peer'
        : 'me';
  }
  return {
    days: s.count,
    best: s.best,
    atRisk: !doneToday,
    waitingFor,
    startedAt: s.startedAt?.toISOString().slice(0, 10) ?? null,
  };
}

@Injectable()
export class StreaksService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * À appeler dans la transaction d'envoi d'un message privé (verrou déjà pris sur la conversation).
   * Renvoie le nouveau compteur et le palier atteint, ou `null` si rien n'a changé.
   */
  async onMessage(
    tx: Prisma.TransactionClient,
    conversationId: string,
    senderId: string,
    at: Date,
  ): Promise<{ days: number; milestone: number | null } | null> {
    const today = dayOf(at);
    const s = await tx.streak.findUnique({ where: { conversationId } });
    if (s?.lastDay?.getTime() === today.getTime()) return null; // journée déjà comptée

    const pendingToday = s?.pendingDay?.getTime() === today.getTime();
    if (!pendingToday || s?.pendingUserId === senderId) {
      // Premier des deux à écrire aujourd'hui : on attend l'autre.
      await tx.streak.upsert({
        where: { conversationId },
        create: { conversationId, pendingDay: today, pendingUserId: senderId },
        update: { pendingDay: today, pendingUserId: senderId },
      });
      return null;
    }
    // L'autre avait écrit aujourd'hui : la journée est complète.
    const continues =
      s?.lastDay && s.lastDay.getTime() === today.getTime() - DAY;
    const count = continues ? s.count + 1 : 1;
    await tx.streak.update({
      where: { conversationId },
      data: {
        count,
        best: Math.max(s?.best ?? 0, count),
        lastDay: today,
        startedAt: continues ? s.startedAt : today,
        pendingDay: null,
        pendingUserId: null,
      },
    });
    return {
      days: count,
      milestone: FLAME_MILESTONES.includes(count) ? count : null,
    };
  }
}
