import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { mediaUrl, notBlocked, userCard, userCardSelect } from './common';
import { NotificationsService } from './notifications.service';

export interface MediaRef {
  key: string;
  type: 'image' | 'video';
}

export const postInclude = {
  author: { select: userCardSelect },
  club: { select: { id: true, name: true, logoKey: true } },
  repostOf: {
    include: {
      author: { select: userCardSelect },
      club: { select: { id: true, name: true, logoKey: true } },
    },
  },
} satisfies Prisma.PostInclude;

export const REACTIONS = [
  'like',
  'love',
  'haha',
  'wow',
  'support',
  'sad',
] as const;
export type Reaction = (typeof REACTIONS)[number];
export const POST_KINDS = [
  'poll',
  'article',
  'announcement',
  'news',
  'creation',
] as const;

interface Extras {
  liked: Map<string, string>;
  saved: Set<string>;
  votes: Map<string, number>;
  tallies: Map<string, number[]>;
  reactionCounts: Map<string, Record<string, number>>;
}

type PostRow = Prisma.PostGetPayload<{ include: typeof postInclude }>;
type PostCore = Omit<PostRow, 'repostOf'>;

const PAGE = 20;

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Publications visibles par `me` : ni supprimées, ni masquées, ni d'une personne bloquée. */
  visibleWhere(me: string): Prisma.PostWhereInput {
    return {
      deletedAt: null,
      hiddenAt: null,
      author: notBlocked(me),
      // Publications de club privé : réservées à ses membres.
      OR: [
        { clubId: null },
        { club: { visibility: 'PUBLIC', hiddenAt: null } },
        { club: { members: { some: { userId: me } } } },
      ],
    };
  }

  private async friendIds(me: string) {
    const rows = await this.prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: me }, { addresseeId: me }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return rows.map((r) =>
      r.requesterId === me ? r.addresseeId : r.requesterId,
    );
  }

  private mediaView(media: Prisma.JsonValue) {
    return ((media as unknown as MediaRef[]) ?? []).map((m) => ({
      type: m.type,
      url: mediaUrl(m.key)!,
    }));
  }

  private core(p: PostCore, me: string, x: Extras) {
    const tally = x.tallies.get(p.id);
    return {
      id: p.id,
      author: userCard(p.author),
      body: p.body,
      kind: p.kind,
      title: p.title,
      linkUrl: p.linkUrl,
      club: p.club
        ? {
            id: p.club.id,
            name: p.club.name,
            logoUrl: mediaUrl(p.club.logoKey),
          }
        : null,
      poll: p.pollOptions.length
        ? {
            options: p.pollOptions,
            counts: p.pollOptions.map((_, i) => tally?.[i] ?? 0),
            total: (tally ?? []).reduce((a, b) => a + b, 0),
            myVote: x.votes.get(p.id) ?? null,
          }
        : null,
      media: this.mediaView(p.media),
      likeCount: p.likeCount,
      commentCount: p.commentCount,
      repostCount: p.repostCount,
      liked: x.liked.has(p.id),
      myReaction: x.liked.get(p.id) ?? null,
      reactions: x.reactionCounts.get(p.id) ?? {},
      saved: x.saved.has(p.id),
      mine: p.authorId === me,
      isDemo: p.isDemo,
      createdAt: p.createdAt,
    };
  }

  /** Mise en forme d'une liste, avec « j'aime » de `me` calculés en une requête. */
  async views(rows: PostRow[], me: string) {
    const ids = rows.flatMap((p) => [
      p.id,
      ...(p.repostOf ? [p.repostOf.id] : []),
    ]);
    const [likes, saves, votes, tallies, reactions] = await Promise.all([
      this.prisma.postLike.findMany({
        where: { userId: me, postId: { in: ids } },
        select: { postId: true, reaction: true },
      }),
      this.prisma.postSave.findMany({
        where: { userId: me, postId: { in: ids } },
        select: { postId: true },
      }),
      this.prisma.pollVote.findMany({
        where: { userId: me, postId: { in: ids } },
        select: { postId: true, option: true },
      }),
      this.prisma.pollVote.groupBy({
        by: ['postId', 'option'],
        where: { postId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.postLike.groupBy({
        by: ['postId', 'reaction'],
        where: { postId: { in: ids } },
        _count: { _all: true },
      }),
    ]);
    const x: Extras = {
      liked: new Map(likes.map((l) => [l.postId, l.reaction])),
      saved: new Set(saves.map((v) => v.postId)),
      votes: new Map(votes.map((v) => [v.postId, v.option])),
      tallies: new Map(),
      reactionCounts: new Map(),
    };
    for (const t of tallies) {
      const arr = x.tallies.get(t.postId) ?? [];
      arr[t.option] = t._count._all;
      x.tallies.set(t.postId, arr);
    }
    for (const r of reactions) {
      const rec = x.reactionCounts.get(r.postId) ?? {};
      rec[r.reaction] = r._count._all;
      x.reactionCounts.set(r.postId, rec);
    }
    return rows.map((p) => ({
      ...this.core(p, me, x),
      repostOf:
        p.repostOf && !p.repostOf.deletedAt && !p.repostOf.hiddenAt
          ? this.core(p.repostOf, me, x)
          : null,
    }));
  }

  private async validateMedia(me: string, media: MediaRef[]) {
    if (media.length === 0) return;
    const found = await this.prisma.media.findMany({
      where: { ownerId: me, key: { in: media.map((m) => m.key) } },
    });
    for (const m of media) {
      const f = found.find((x) => x.key === m.key);
      if (!f || !f.mime.startsWith(m.type === 'image' ? 'image/' : 'video/')) {
        throw new BadRequestException('MEDIA_NOT_FOUND');
      }
    }
  }

  async create(
    me: string,
    input: {
      body?: string;
      media?: MediaRef[];
      repostOfId?: string;
      kind?: string;
      title?: string;
      pollOptions?: string[];
      linkUrl?: string;
      clubId?: string;
    },
  ) {
    const body = input.body?.trim() || null;
    const media = input.media ?? [];
    const pollOptions = (input.pollOptions ?? [])
      .map((o) => o.trim())
      .filter(Boolean);
    if (!body && media.length === 0 && !input.repostOfId) {
      throw new BadRequestException('POST_EMPTY');
    }
    if (
      input.kind === 'poll' &&
      (pollOptions.length < 2 || pollOptions.length > 6)
    ) {
      throw new BadRequestException('POLL_OPTIONS');
    }
    if (input.clubId) {
      const member = await this.prisma.clubMember.findUnique({
        where: { clubId_userId: { clubId: input.clubId, userId: me } },
        select: { role: true },
      });
      if (!member) throw new ForbiddenException('MEMBERS_ONLY');
      // Annonce dans un club : modérateurs et plus.
      if (input.kind === 'announcement' && member.role === 'MEMBER') {
        throw new ForbiddenException('ANNOUNCEMENTS_ONLY');
      }
    }
    await this.validateMedia(me, media);
    let original: { id: string; authorId: string } | null = null;
    if (input.repostOfId) {
      const target = await this.prisma.post.findFirst({
        where: { id: input.repostOfId, ...this.visibleWhere(me) },
        select: { id: true, authorId: true, repostOfId: true },
      });
      if (!target) throw new NotFoundException('POST_NOT_FOUND');
      // Partager un partage = partager l'original.
      original = target.repostOfId
        ? await this.prisma.post.findUniqueOrThrow({
            where: { id: target.repostOfId },
            select: { id: true, authorId: true },
          })
        : target;
    }
    const post = await this.prisma.$transaction(async (tx) => {
      const p = await tx.post.create({
        data: {
          authorId: me,
          body,
          media: media as unknown as Prisma.InputJsonValue,
          repostOfId: original?.id,
          kind: input.kind ?? null,
          title: input.title?.trim() || null,
          pollOptions: input.kind === 'poll' ? pollOptions : [],
          linkUrl: input.linkUrl?.trim() || null,
          clubId: input.clubId ?? null,
        },
        include: postInclude,
      });
      if (original) {
        await tx.post.update({
          where: { id: original.id },
          data: { repostCount: { increment: 1 } },
        });
      }
      return p;
    });
    if (original) {
      await this.notifications.notify({
        userId: original.authorId,
        actorId: me,
        type: NotificationType.REPOST,
        postId: original.id,
      });
    }
    return (await this.views([post], me))[0];
  }

  async get(me: string, id: string) {
    const p = await this.prisma.post.findFirst({
      where: { id, ...this.visibleWhere(me) },
      include: postInclude,
    });
    if (!p) throw new NotFoundException('POST_NOT_FOUND');
    return (await this.views([p], me))[0];
  }

  async remove(me: string, id: string, isAdmin: boolean) {
    const p = await this.prisma.post.findFirst({
      where: { id, deletedAt: null },
    });
    if (!p) throw new NotFoundException('POST_NOT_FOUND');
    if (p.authorId !== me && !isAdmin)
      throw new ForbiddenException('NOT_AUTHOR');
    await this.prisma.$transaction(async (tx) => {
      await tx.post.update({ where: { id }, data: { deletedAt: new Date() } });
      if (p.repostOfId) {
        await tx.post.updateMany({
          where: { id: p.repostOfId, repostCount: { gt: 0 } },
          data: { repostCount: { decrement: 1 } },
        });
      }
    });
  }

  /** Réagir (J'aime, J'adore, Haha, Wow, Soutien, Triste) ou retirer sa réaction (`reaction` nul). */
  async like(me: string, id: string, on: boolean, reaction: Reaction = 'like') {
    const p = await this.prisma.post.findFirst({
      where: { id, ...this.visibleWhere(me) },
      select: { id: true, authorId: true },
    });
    if (!p) throw new NotFoundException('POST_NOT_FOUND');
    const created = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.postLike.findUnique({
        where: { userId_postId: { userId: me, postId: id } },
      });
      if (on) {
        if (existing) {
          if (existing.reaction !== reaction) {
            await tx.postLike.update({
              where: { userId_postId: { userId: me, postId: id } },
              data: { reaction },
            });
          }
          return false;
        }
        await tx.postLike.create({
          data: { userId: me, postId: id, reaction },
        });
        await tx.post.update({
          where: { id },
          data: { likeCount: { increment: 1 } },
        });
        return true;
      }
      if (existing) {
        await tx.postLike.delete({
          where: { userId_postId: { userId: me, postId: id } },
        });
        await tx.post.update({
          where: { id },
          data: { likeCount: { decrement: 1 } },
        });
      }
      return false;
    });
    if (created) {
      await this.notifications.notify({
        userId: p.authorId,
        actorId: me,
        type: NotificationType.LIKE,
        postId: id,
      });
    }
    return await this.get(me, id);
  }

  /** Voter dans un sondage (un vote par personne, modifiable). */
  async vote(me: string, id: string, option: number) {
    const p = await this.prisma.post.findFirst({
      where: { id, ...this.visibleWhere(me) },
      select: { pollOptions: true },
    });
    if (!p) throw new NotFoundException('POST_NOT_FOUND');
    if (option < 0 || option >= p.pollOptions.length)
      throw new BadRequestException('POLL_OPTION');
    await this.prisma.pollVote.upsert({
      where: { postId_userId: { postId: id, userId: me } },
      create: { postId: id, userId: me, option },
      update: { option },
    });
    return this.get(me, id);
  }

  async save(me: string, id: string, on: boolean) {
    await this.get(me, id);
    if (on) {
      await this.prisma.postSave.createMany({
        data: [{ userId: me, postId: id }],
        skipDuplicates: true,
      });
    } else {
      await this.prisma.postSave.deleteMany({
        where: { userId: me, postId: id },
      });
    }
    return { saved: on };
  }

  async saved(me: string) {
    const rows = await this.prisma.post.findMany({
      where: { ...this.visibleWhere(me), saves: { some: { userId: me } } },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return this.views(rows, me);
  }

  /** Fil « Amis » ou « Récent » (chronologiques). */
  async chrono(me: string, tab: 'friends' | 'recent', before?: string) {
    const friends = tab === 'friends' ? await this.friendIds(me) : null;
    const rows = await this.prisma.post.findMany({
      where: {
        ...this.visibleWhere(me),
        ...(friends ? { authorId: { in: [...friends, me] } } : {}),
        ...(before ? { createdAt: { lt: new Date(before) } } : {}),
      },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      take: PAGE,
    });
    return this.page(rows, me);
  }

  /** Publications d'un club (membres seulement pour un club privé, via visibleWhere). */
  async byClub(me: string, clubId: string, before?: string) {
    const rows = await this.prisma.post.findMany({
      where: {
        ...this.visibleWhere(me),
        clubId,
        ...(before ? { createdAt: { lt: new Date(before) } } : {}),
      },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      take: PAGE,
    });
    return this.page(rows, me);
  }

  /** Fil « Abonnements » : chronologique, personnes suivies + moi. Curseur = date ISO. */
  async following(me: string, before?: string) {
    const rows = await this.prisma.post.findMany({
      where: {
        ...this.visibleWhere(me),
        OR: [
          { authorId: me },
          { author: { followers: { some: { followerId: me } } } },
        ],
        ...(before ? { createdAt: { lt: new Date(before) } } : {}),
      },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      take: PAGE,
    });
    return this.page(rows, me);
  }

  /**
   * Fil « Pour toi » : candidats récents (14 jours) classés par un score lisible :
   * fraîcheur × (1 + engagement) × bonus si je suis l'auteur ou si nous partageons des centres d'intérêt.
   * Pagination par rang (`offset`), le classement est stable sur une session courte.
   */
  async forYou(me: string, offset = 0) {
    const meRow = await this.prisma.user.findUniqueOrThrow({
      where: { id: me },
      select: { interests: true, skills: true },
    });
    const mine = new Set([...meRow.interests, ...meRow.skills]);
    const followed = new Set(
      (
        await this.prisma.follow.findMany({
          where: { followerId: me },
          select: { followingId: true },
        })
      ).map((f) => f.followingId),
    );
    const since = new Date(Date.now() - 14 * 24 * 3600 * 1000);
    const candidates = await this.prisma.post.findMany({
      where: { ...this.visibleWhere(me), createdAt: { gte: since } },
      select: {
        id: true,
        authorId: true,
        createdAt: true,
        likeCount: true,
        commentCount: true,
        repostCount: true,
        author: { select: { interests: true, skills: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 400,
    });
    const now = Date.now();
    const scored = candidates
      .map((c) => {
        const hours = (now - c.createdAt.getTime()) / 3_600_000;
        const fresh = 1 / Math.pow(hours + 2, 1.2);
        const engagement =
          1 + Math.log1p(c.likeCount + 2 * c.commentCount + 3 * c.repostCount);
        const shared = [...c.author.interests, ...c.author.skills].filter((t) =>
          mine.has(t),
        ).length;
        const affinity =
          (followed.has(c.authorId) ? 2 : 1) *
          (1 + 0.25 * Math.min(shared, 4)) *
          (c.authorId === me ? 1.5 : 1);
        return { id: c.id, score: fresh * engagement * affinity };
      })
      .sort((a, b) => b.score - a.score);
    const ids = scored.slice(offset, offset + PAGE).map((s) => s.id);
    const rows = await this.prisma.post.findMany({
      where: { id: { in: ids } },
      include: postInclude,
    });
    rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    return {
      items: await this.views(rows, me),
      next: offset + PAGE < scored.length ? String(offset + PAGE) : null,
    };
  }

  async byAuthor(me: string, authorId: string, before?: string) {
    const rows = await this.prisma.post.findMany({
      where: {
        ...this.visibleWhere(me),
        authorId,
        ...(before ? { createdAt: { lt: new Date(before) } } : {}),
      },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      take: PAGE,
    });
    return this.page(rows, me);
  }

  private async page(rows: PostRow[], me: string) {
    return {
      items: await this.views(rows, me),
      next:
        rows.length === PAGE
          ? rows[rows.length - 1].createdAt.toISOString()
          : null,
    };
  }

  // --- Commentaires -------------------------------------------------------

  async comments(me: string, postId: string) {
    await this.get(me, postId);
    const rows = await this.prisma.comment.findMany({
      where: {
        postId,
        deletedAt: null,
        hiddenAt: null,
        author: notBlocked(me),
      },
      include: { author: { select: userCardSelect } },
      orderBy: { createdAt: 'asc' },
      take: 300,
    });
    const liked = new Set(
      (
        await this.prisma.commentLike.findMany({
          where: { userId: me, commentId: { in: rows.map((r) => r.id) } },
          select: { commentId: true },
        })
      ).map((l) => l.commentId),
    );
    return rows.map((c) => ({
      ...this.commentView(c, me),
      liked: liked.has(c.id),
    }));
  }

  private commentView(
    c: Prisma.CommentGetPayload<{
      include: { author: { select: typeof userCardSelect } };
    }>,
    me: string,
  ) {
    return {
      id: c.id,
      postId: c.postId,
      body: c.body,
      parentId: c.parentId,
      likeCount: c.likeCount,
      liked: false,
      author: userCard(c.author),
      mine: c.authorId === me,
      isDemo: c.isDemo,
      createdAt: c.createdAt,
    };
  }

  async likeComment(me: string, id: string, on: boolean) {
    const c = await this.prisma.comment.findFirst({
      where: {
        id,
        deletedAt: null,
        hiddenAt: null,
        post: this.visibleWhere(me),
      },
      select: { id: true },
    });
    if (!c) throw new NotFoundException('COMMENT_NOT_FOUND');
    await this.prisma.$transaction(async (tx) => {
      const r = on
        ? await tx.commentLike.createMany({
            data: [{ commentId: id, userId: me }],
            skipDuplicates: true,
          })
        : await tx.commentLike.deleteMany({
            where: { commentId: id, userId: me },
          });
      if (r.count) {
        await tx.comment.update({
          where: { id },
          data: { likeCount: { increment: on ? 1 : -1 } },
        });
      }
    });
    return { liked: on };
  }

  async comment(me: string, postId: string, body: string, parentId?: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, ...this.visibleWhere(me) },
      select: { authorId: true },
    });
    if (!post) throw new NotFoundException('POST_NOT_FOUND');
    let parent: { authorId: string } | null = null;
    if (parentId) {
      // Un seul niveau de réponses : répondre à une réponse rattache au commentaire d'origine.
      const p = await this.prisma.comment.findFirst({
        where: { id: parentId, postId, deletedAt: null },
        select: { id: true, parentId: true, authorId: true },
      });
      if (!p) throw new NotFoundException('COMMENT_NOT_FOUND');
      parentId = p.parentId ?? p.id;
      parent = p;
    }
    const c = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { postId, authorId: me, body: body.trim(), parentId },
        include: { author: { select: userCardSelect } },
      });
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
      });
      return created;
    });
    await this.notifications.notify({
      userId: post.authorId,
      actorId: me,
      type: NotificationType.COMMENT,
      postId,
    });
    if (parent && parent.authorId !== post.authorId) {
      await this.notifications.notify({
        userId: parent.authorId,
        actorId: me,
        type: NotificationType.COMMENT,
        postId,
      });
    }
    return this.commentView(c, me);
  }

  async removeComment(me: string, id: string, isAdmin: boolean) {
    const c = await this.prisma.comment.findFirst({
      where: { id, deletedAt: null },
      include: { post: { select: { authorId: true } } },
    });
    if (!c) throw new NotFoundException('COMMENT_NOT_FOUND');
    // L'auteur du commentaire, l'auteur de la publication ou un modérateur.
    if (c.authorId !== me && c.post.authorId !== me && !isAdmin) {
      throw new ForbiddenException('NOT_AUTHOR');
    }
    await this.prisma.$transaction([
      this.prisma.comment.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
      this.prisma.post.updateMany({
        where: { id: c.postId, commentCount: { gt: 0 } },
        data: { commentCount: { decrement: 1 } },
      }),
    ]);
  }
}
