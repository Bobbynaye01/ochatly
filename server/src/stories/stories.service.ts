import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendshipStatus, Prisma, StoryAudience } from '@prisma/client';
import { randomUUID } from 'crypto';
import { ConversationsService } from '../conversations/conversations.service';
import { RelationsService } from '../friends/relations.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  mediaUrl,
  notBlocked,
  userCard,
  userCardSelect,
} from '../social/common';
import type { NewStoryDto } from './dto';

const TTL_MS = 24 * 3600 * 1000;

const storySelect = {
  id: true,
  userId: true,
  mediaKey: true,
  isVideo: true,
  caption: true,
  location: true,
  meta: true,
  audience: true,
  createdAt: true,
  expiresAt: true,
  user: { select: userCardSelect },
} satisfies Prisma.StorySelect;
type StoryRow = Prisma.StoryGetPayload<{ select: typeof storySelect }>;

@Injectable()
export class StoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
    private readonly conversations: ConversationsService,
  ) {}

  private async friendIds(me: string): Promise<string[]> {
    const rows = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: me }, { addresseeId: me }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return rows.map((r) =>
      r.requesterId === me ? r.addresseeId : r.requesterId,
    );
  }

  private async view(rows: StoryRow[], me: string) {
    const seen = new Set(
      (
        await this.prisma.storyView.findMany({
          where: { userId: me, storyId: { in: rows.map((r) => r.id) } },
          select: { storyId: true },
        })
      ).map((v) => v.storyId),
    );
    return rows.map(({ mediaKey, user, ...s }) => ({
      ...s,
      user: userCard(user),
      mediaUrl: mediaUrl(mediaKey)!,
      seen: s.userId === me || seen.has(s.id),
    }));
  }

  /** Regroupe par personne, non vues d'abord, puis les plus récentes. */
  private group(stories: Awaited<ReturnType<StoriesService['view']>>) {
    const map = new Map<
      string,
      { user: (typeof stories)[0]['user']; stories: typeof stories }
    >();
    for (const s of stories) {
      const g = map.get(s.userId) ?? { user: s.user, stories: [] };
      g.stories.push(s);
      map.set(s.userId, g);
    }
    return [...map.values()]
      .map((g) => ({
        ...g,
        allSeen: g.stories.every((s) => s.seen),
        latestAt: g.stories[g.stories.length - 1].createdAt,
      }))
      .sort(
        (a, b) =>
          Number(a.allSeen) - Number(b.allSeen) ||
          b.latestAt.getTime() - a.latestAt.getTime(),
      );
  }

  /** Stories de mes amis (et les miennes en tête), encore visibles. */
  async feed(me: string) {
    const friends = await this.friendIds(me);
    const rows = await this.prisma.story.findMany({
      where: {
        expiresAt: { gt: new Date() },
        OR: [{ userId: me }, { userId: { in: friends } }],
        user: notBlocked(me),
      },
      orderBy: { createdAt: 'asc' },
      select: storySelect,
    });
    const groups = this.group(await this.view(rows, me));
    const mine = groups.find((g) => g.user.id === me) ?? null;
    return { mine, friends: groups.filter((g) => g.user.id !== me) };
  }

  /** Stories publiques de personnes qui ne sont pas (encore) mes amis. */
  async discover(me: string) {
    const friends = await this.friendIds(me);
    const rows = await this.prisma.story.findMany({
      where: {
        expiresAt: { gt: new Date() },
        audience: StoryAudience.PUBLIC,
        userId: { notIn: [me, ...friends] },
        user: notBlocked(me),
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: storySelect,
    });
    return this.group(await this.view(rows, me));
  }

  async create(me: string, dto: NewStoryDto) {
    const media = await this.prisma.media.findUnique({
      where: { key: dto.mediaKey },
    });
    if (
      !media ||
      media.ownerId !== me ||
      !(media.mime.startsWith('image/') || media.mime.startsWith('video/'))
    ) {
      throw new BadRequestException('MEDIA_INVALID');
    }
    const row = await this.prisma.story.create({
      data: {
        userId: me,
        mediaKey: dto.mediaKey,
        isVideo: media.mime.startsWith('video/'),
        caption: dto.caption?.trim() || null,
        location: dto.location?.trim() || null,
        meta: dto.meta as Prisma.InputJsonValue | undefined,
        audience: dto.audience ?? StoryAudience.FRIENDS,
        expiresAt: new Date(Date.now() + TTL_MS),
      },
      select: storySelect,
    });
    return (await this.view([row], me))[0];
  }

  /** Droit de voir : l'auteur, ses amis, ou tout le monde si publique ; jamais en cas de blocage. */
  private async visible(storyId: string, me: string) {
    const s = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!s || s.expiresAt <= new Date())
      throw new NotFoundException('STORY_NOT_FOUND');
    if (s.userId === me) return s;
    if (await this.relations.isBlockedEitherWay(me, s.userId)) {
      throw new NotFoundException('STORY_NOT_FOUND');
    }
    if (
      s.audience === StoryAudience.FRIENDS &&
      !(await this.relations.areFriends(me, s.userId))
    ) {
      throw new NotFoundException('STORY_NOT_FOUND');
    }
    return s;
  }

  async markSeen(storyId: string, me: string) {
    const s = await this.visible(storyId, me);
    if (s.userId === me) return;
    await this.prisma.storyView.upsert({
      where: { storyId_userId: { storyId, userId: me } },
      create: { storyId, userId: me },
      update: {},
    });
  }

  async react(storyId: string, me: string, emoji: string) {
    const s = await this.visible(storyId, me);
    if (s.userId === me) throw new BadRequestException('OWN_STORY');
    await this.prisma.storyView.upsert({
      where: { storyId_userId: { storyId, userId: me } },
      create: { storyId, userId: me, reaction: emoji },
      update: { reaction: emoji },
    });
  }

  /** Réponse privée : arrive dans la discussion avec l'auteur (règles de messagerie habituelles). */
  async reply(storyId: string, me: string, text: string) {
    const s = await this.visible(storyId, me);
    if (s.userId === me) throw new BadRequestException('OWN_STORY');
    const conv = await this.conversations.openDirect(me, s.userId);
    const { message } = await this.conversations.send(conv.id, me, {
      clientId: `story-${randomUUID()}`,
      body: `↩︎ Story : ${text}`,
    });
    return { conversationId: conv.id, message };
  }

  async viewers(storyId: string, me: string) {
    const s = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!s) throw new NotFoundException('STORY_NOT_FOUND');
    if (s.userId !== me) throw new ForbiddenException('OWNER_ONLY');
    const rows = await this.prisma.storyView.findMany({
      where: { storyId },
      orderBy: { viewedAt: 'desc' },
      select: {
        viewedAt: true,
        reaction: true,
        user: { select: userCardSelect },
      },
    });
    return rows.map((r) => ({ ...r, user: userCard(r.user) }));
  }

  async remove(storyId: string, me: string) {
    const s = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!s) throw new NotFoundException('STORY_NOT_FOUND');
    if (s.userId !== me) throw new ForbiddenException('OWNER_ONLY');
    await this.prisma.story.delete({ where: { id: storyId } });
  }
}
