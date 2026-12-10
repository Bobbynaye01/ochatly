import {
  Body,
  Controller,
  Get,
  NotFoundException,
  BadRequestException,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { IsBoolean } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { RelationsService } from '../friends/relations.service';
import { PrismaService } from '../prisma/prisma.service';
import { notBlocked, userCard, userCardSelect } from './common';
import { NotificationsService } from './notifications.service';

class FollowDto {
  @IsBoolean() follow!: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('profiles')
@UseGuards(AuthGuard)
export class ProfilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Profil public par identifiant ou nom d'utilisateur. */
  @Get(':ref')
  async profile(@CurrentUser() me: AuthUser, @Param('ref') ref: string) {
    const where = UUID.test(ref)
      ? { id: ref }
      : { username: ref.toLowerCase() };
    const u = await this.prisma.user.findFirst({
      where: { ...where, emailVerifiedAt: { not: null }, ...notBlocked(me.id) },
      select: {
        ...userCardSelect,
        bio: true,
        city: true,
        website: true,
        skills: true,
        interests: true,
        goals: true,
        createdAt: true,
        _count: {
          select: {
            followers: true,
            following: true,
            posts: { where: { deletedAt: null, hiddenAt: null } },
          },
        },
      },
    });
    if (!u) throw new NotFoundException('USER_NOT_FOUND');
    const [following, followsMe] = await Promise.all([
      this.prisma.follow.count({
        where: { followerId: me.id, followingId: u.id },
      }),
      this.prisma.follow.count({
        where: { followerId: u.id, followingId: me.id },
      }),
    ]);
    const { _count, ...rest } = u;
    return {
      ...userCard(rest),
      bio: rest.bio,
      city: rest.city,
      website: rest.website,
      skills: rest.skills,
      interests: rest.interests,
      goals: rest.goals,
      createdAt: rest.createdAt,
      followerCount: _count.followers,
      followingCount: _count.following,
      postCount: _count.posts,
      following: following > 0,
      followsMe: followsMe > 0,
      isMe: u.id === me.id,
    };
  }

  @Put(':id/follow')
  async follow(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FollowDto,
  ) {
    if (id === me.id) throw new BadRequestException('CANNOT_FOLLOW_SELF');
    const exists = await this.prisma.user.count({
      where: { id, emailVerifiedAt: { not: null } },
    });
    if (!exists || (await this.relations.isBlockedEitherWay(me.id, id))) {
      throw new NotFoundException('USER_NOT_FOUND');
    }
    if (dto.follow) {
      const r = await this.prisma.follow.createMany({
        data: [{ followerId: me.id, followingId: id }],
        skipDuplicates: true,
      });
      if (r.count) {
        await this.notifications.notify({
          userId: id,
          actorId: me.id,
          type: NotificationType.FOLLOW,
        });
      }
    } else {
      await this.prisma.follow.deleteMany({
        where: { followerId: me.id, followingId: id },
      });
    }
    const followerCount = await this.prisma.follow.count({
      where: { followingId: id },
    });
    return { following: dto.follow, followerCount };
  }

  @Get(':id/followers')
  async followers(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const rows = await this.prisma.follow.findMany({
      where: { followingId: id, follower: notBlocked(me.id) },
      include: { follower: { select: userCardSelect } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => userCard(r.follower));
  }

  @Get(':id/following')
  async followingList(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: id, following: notBlocked(me.id) },
      include: { following: { select: userCardSelect } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((r) => userCard(r.following));
  }
}
