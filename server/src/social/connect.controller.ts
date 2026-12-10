import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { notBlocked, userCard, userCardSelect } from './common';

/**
 * Objectifs proposés dans le profil. Les paires complémentaires valent plus qu'un simple point commun :
 * une personne qui recrute rencontre une personne qui cherche un emploi, un mentor rencontre un mentoré…
 */
export const GOALS = [
  'cofounder',
  'mentor',
  'mentee',
  'hiring',
  'job',
  'invest',
  'funding',
  'clients',
  'network',
  'learn',
] as const;

const COMPLEMENT: Record<string, string[]> = {
  cofounder: ['cofounder'],
  mentor: ['mentee', 'learn'],
  mentee: ['mentor'],
  learn: ['mentor'],
  hiring: ['job'],
  job: ['hiring'],
  invest: ['funding'],
  funding: ['invest'],
  clients: ['network'],
  network: ['network', 'clients'],
};

@Controller('connect')
@UseGuards(AuthGuard)
export class ConnectController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Suggestions de mise en relation, avec les raisons affichées à l'utilisateur.
   * Score = 3 × objectifs complémentaires + 2 × compétences recherchées + 1 × intérêt commun + 1 si même ville.
   */
  @Get('suggestions')
  async suggestions(@CurrentUser() me: AuthUser) {
    const meRow = await this.prisma.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { skills: true, interests: true, goals: true, city: true },
    });
    const candidates = await this.prisma.user.findMany({
      where: {
        id: { not: me.id },
        emailVerifiedAt: { not: null },
        ...notBlocked(me.id),
        followers: { none: { followerId: me.id } },
      },
      select: {
        ...userCardSelect,
        skills: true,
        interests: true,
        goals: true,
        city: true,
      },
      take: 500,
      orderBy: { createdAt: 'desc' },
    });
    const myInterests = new Set(meRow.interests);
    const mySkills = new Set(meRow.skills);
    const scored = candidates
      .map((c) => {
        const goals = meRow.goals.filter((g) =>
          (COMPLEMENT[g] ?? []).some((x) => c.goals.includes(x)),
        );
        const sharedInterests = c.interests.filter((i) => myInterests.has(i));
        // Ce qu'elle sait faire et qui m'intéresse (et réciproquement).
        const skills = [
          ...c.skills.filter((s) => myInterests.has(s) && !mySkills.has(s)),
          ...meRow.skills.filter(
            (s) => c.interests.includes(s) && !c.skills.includes(s),
          ),
        ];
        const sameCity =
          !!meRow.city &&
          !!c.city &&
          meRow.city.toLowerCase() === c.city.toLowerCase();
        const score =
          3 * goals.length +
          2 * skills.length +
          sharedInterests.length +
          (sameCity ? 1 : 0);
        return {
          user: userCard(c),
          score,
          reasons: {
            goals: goals.map((g) => ({
              mine: g,
              theirs: c.goals.filter((x) => COMPLEMENT[g].includes(x)),
            })),
            sharedInterests: sharedInterests.slice(0, 5),
            skills: [...new Set(skills)].slice(0, 5),
            sameCity: sameCity ? c.city : null,
          },
          skills: c.skills.slice(0, 6),
        };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);
    return {
      profileComplete:
        meRow.goals.length + meRow.interests.length + meRow.skills.length > 0,
      items: scored,
    };
  }
}
