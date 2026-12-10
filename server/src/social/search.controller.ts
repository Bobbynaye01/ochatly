import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { mediaUrl, notBlocked, userCard, userCardSelect } from './common';
import { postInclude, PostsService } from './posts.service';

class SearchQuery {
  @IsString() @Length(2, 60) q!: string;
}

@Controller('search')
@UseGuards(AuthGuard)
export class SearchController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
  ) {}

  /** Recherche globale : personnes, publications, opportunités, entreprises. */
  @Get()
  async search(@CurrentUser() me: AuthUser, @Query() { q }: SearchQuery) {
    const text = { contains: q.trim(), mode: 'insensitive' as const };
    const tag = q.trim().toLowerCase().replace(/^#/, '');
    const [users, posts, opportunities, businesses] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          emailVerifiedAt: { not: null },
          ...notBlocked(me.id),
          OR: [
            { displayName: text },
            { username: { contains: tag } },
            { headline: text },
            { skills: { has: tag } },
          ],
        },
        select: userCardSelect,
        take: 10,
      }),
      this.prisma.post.findMany({
        where: { ...this.posts.visibleWhere(me.id), body: text },
        include: postInclude,
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.opportunity.findMany({
        where: {
          hiddenAt: null,
          author: notBlocked(me.id),
          OR: [{ title: text }, { organization: text }, { tags: { has: tag } }],
        },
        select: {
          id: true,
          type: true,
          title: true,
          organization: true,
          location: true,
          deadline: true,
          isDemo: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.business.findMany({
        where: {
          hiddenAt: null,
          owner: notBlocked(me.id),
          OR: [{ name: text }, { tagline: text }, { category: text }],
        },
        select: {
          id: true,
          name: true,
          tagline: true,
          category: true,
          logoKey: true,
          isDemo: true,
        },
        take: 10,
      }),
    ]);
    return {
      users: users.map(userCard),
      posts: await this.posts.views(posts, me.id),
      opportunities,
      businesses: businesses.map(({ logoKey, ...b }) => ({
        ...b,
        logoUrl: mediaUrl(logoKey),
      })),
    };
  }
}
