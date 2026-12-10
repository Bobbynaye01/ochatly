import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RelationsService } from '../friends/relations.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  mediaUrl,
  notBlocked,
  userCard,
  userCardSelect,
} from '../social/common';

const reelSelect = {
  id: true,
  userId: true,
  mediaKey: true,
  caption: true,
  soundName: true,
  hashtags: true,
  allowRemix: true,
  durationSec: true,
  likeCount: true,
  commentCount: true,
  shareCount: true,
  saveCount: true,
  viewCount: true,
  createdAt: true,
  user: { select: userCardSelect },
  remixOf: { select: { id: true, user: { select: { displayName: true } } } },
} satisfies Prisma.ReelSelect;

type ReelRow = Prisma.ReelGetPayload<{ select: typeof reelSelect }>;

export type ReelTab = 'foryou' | 'following' | 'friends';

const PAGE = 10;

/** Mots-dièse extraits de la légende : #mot → « mot ». */
export function hashtagsOf(text: string | null | undefined): string[] {
  return [
    ...new Set(
      [...(text ?? '').matchAll(/#([\p{L}\p{N}_]{2,40})/gu)].map((m) =>
        m[1].toLowerCase(),
      ),
    ),
  ].slice(0, 15);
}

@Injectable()
export class ReelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
  ) {}

  private visibleWhere(me: string): Prisma.ReelWhereInput {
    return { deletedAt: null, hiddenAt: null, user: notBlocked(me) };
  }

  private async views(rows: ReelRow[], me: string) {
    const ids = rows.map((r) => r.id);
    const [likes, saves, following] = await Promise.all([
      this.prisma.reelLike.findMany({
        where: { userId: me, reelId: { in: ids } },
        select: { reelId: true },
      }),
      this.prisma.reelSave.findMany({
        where: { userId: me, reelId: { in: ids } },
        select: { reelId: true },
      }),
      this.prisma.follow.findMany({
        where: {
          followerId: me,
          followingId: { in: rows.map((r) => r.userId) },
        },
        select: { followingId: true },
      }),
    ]);
    const L = new Set(likes.map((l) => l.reelId));
    const S = new Set(saves.map((s) => s.reelId));
    const F = new Set(following.map((f) => f.followingId));
    return rows.map((r) => ({
      id: r.id,
      user: userCard(r.user),
      videoUrl: mediaUrl(r.mediaKey)!,
      caption: r.caption,
      soundName: r.soundName ?? `Son original · ${r.user.displayName}`,
      hashtags: r.hashtags,
      allowRemix: r.allowRemix,
      durationSec: r.durationSec,
      likeCount: r.likeCount,
      commentCount: r.commentCount,
      shareCount: r.shareCount,
      saveCount: r.saveCount,
      viewCount: r.viewCount,
      liked: L.has(r.id),
      saved: S.has(r.id),
      following: F.has(r.userId),
      mine: r.userId === me,
      remixOf: r.remixOf
        ? { id: r.remixOf.id, author: r.remixOf.user.displayName }
        : null,
      createdAt: r.createdAt,
    }));
  }

  /**
   * Fil Reels. « Pour toi » : classement simple (engagement amorti par l'âge), paginé par décalage.
   * « Abonnements » et « Amis » : chronologique.
   */
  async feed(me: string, tab: ReelTab, offset = 0) {
    let where: Prisma.ReelWhereInput = this.visibleWhere(me);
    if (tab === 'following') {
      where = {
        ...where,
        user: { ...notBlocked(me), followers: { some: { followerId: me } } },
      };
    } else if (tab === 'friends') {
      const friends = await this.relations.friendIds(me);
      where = { ...where, userId: { in: friends } };
    }
    if (tab !== 'foryou') {
      const rows = await this.prisma.reel.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: PAGE,
        select: reelSelect,
      });
      return {
        items: await this.views(rows, me),
        nextCursor: rows.length === PAGE ? String(offset + PAGE) : null,
      };
    }
    // Candidats récents (30 jours), triés en mémoire par score.
    const candidates = await this.prisma.reel.findMany({
      where: {
        ...where,
        createdAt: { gte: new Date(Date.now() - 30 * 86400_000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: reelSelect,
    });
    const now = Date.now();
    const score = (r: ReelRow) => {
      const hours = (now - r.createdAt.getTime()) / 3600_000;
      const eng =
        r.likeCount +
        3 * r.commentCount +
        4 * r.shareCount +
        2 * r.saveCount +
        0.05 * r.viewCount;
      return (1 + Math.log1p(eng)) / Math.pow(hours + 2, 0.8);
    };
    const ranked = candidates
      .sort((a, b) => score(b) - score(a))
      .slice(offset, offset + PAGE);
    return {
      items: await this.views(ranked, me),
      nextCursor:
        offset + PAGE < candidates.length ? String(offset + PAGE) : null,
    };
  }

  async get(me: string, id: string) {
    const r = await this.prisma.reel.findFirst({
      where: { id, ...this.visibleWhere(me) },
      select: reelSelect,
    });
    if (!r) throw new NotFoundException('REEL_NOT_FOUND');
    return (await this.views([r], me))[0];
  }

  async byUser(me: string, userId: string) {
    const rows = await this.prisma.reel.findMany({
      where: { userId, ...this.visibleWhere(me) },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: reelSelect,
    });
    return this.views(rows, me);
  }

  async saved(me: string) {
    const rows = await this.prisma.reel.findMany({
      where: { ...this.visibleWhere(me), saves: { some: { userId: me } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: reelSelect,
    });
    return this.views(rows, me);
  }

  /** Recherche : mot-dièse exact (#mot), son ou texte de légende. */
  async search(me: string, q: string) {
    const term = q.trim().replace(/^#/, '').toLowerCase();
    if (!term) return [];
    const rows = await this.prisma.reel.findMany({
      where: {
        ...this.visibleWhere(me),
        OR: [
          { hashtags: { has: term } },
          { caption: { contains: term, mode: 'insensitive' } },
          { soundName: { contains: term, mode: 'insensitive' } },
          {
            user: {
              OR: [
                { displayName: { contains: term, mode: 'insensitive' } },
                { username: { contains: term, mode: 'insensitive' } },
              ],
            },
          },
        ],
      },
      orderBy: { likeCount: 'desc' },
      take: 30,
      select: reelSelect,
    });
    return this.views(rows, me);
  }

  async create(
    me: string,
    dto: {
      mediaKey: string;
      caption?: string;
      soundName?: string;
      remixOfId?: string;
      allowRemix?: boolean;
      durationSec?: number;
    },
  ) {
    const media = await this.prisma.media.findFirst({
      where: { key: dto.mediaKey, ownerId: me, mime: { startsWith: 'video/' } },
    });
    if (!media) throw new BadRequestException('MEDIA_NOT_FOUND');
    if (dto.remixOfId) {
      const orig = await this.prisma.reel.findFirst({
        where: { id: dto.remixOfId, ...this.visibleWhere(me) },
        select: { allowRemix: true },
      });
      if (!orig) throw new NotFoundException('REEL_NOT_FOUND');
      if (!orig.allowRemix) throw new ForbiddenException('REMIX_DISABLED');
    }
    const caption = dto.caption?.trim() || null;
    const r = await this.prisma.reel.create({
      data: {
        userId: me,
        mediaKey: dto.mediaKey,
        caption,
        soundName: dto.soundName?.trim() || null,
        hashtags: hashtagsOf(caption),
        remixOfId: dto.remixOfId,
        allowRemix: dto.allowRemix ?? true,
        durationSec: dto.durationSec,
      },
      select: reelSelect,
    });
    return (await this.views([r], me))[0];
  }

  async remove(me: string, id: string, isAdmin: boolean) {
    const r = await this.prisma.reel.findFirst({
      where: { id, deletedAt: null },
      select: { userId: true },
    });
    if (!r) throw new NotFoundException('REEL_NOT_FOUND');
    if (r.userId !== me && !isAdmin) throw new ForbiddenException('NOT_AUTHOR');
    await this.prisma.reel.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  private async assertVisible(me: string, id: string) {
    const n = await this.prisma.reel.count({
      where: { id, ...this.visibleWhere(me) },
    });
    if (!n) throw new NotFoundException('REEL_NOT_FOUND');
  }

  async like(me: string, id: string, on: boolean) {
    await this.assertVisible(me, id);
    await this.toggle('like', me, id, on);
    return this.prisma.reel.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true },
    });
  }

  async save(me: string, id: string, on: boolean) {
    await this.assertVisible(me, id);
    await this.toggle('save', me, id, on);
    return this.prisma.reel.findUniqueOrThrow({
      where: { id },
      select: { saveCount: true },
    });
  }

  private async toggle(
    kind: 'like' | 'save',
    me: string,
    reelId: string,
    on: boolean,
  ) {
    const field = kind === 'like' ? 'likeCount' : 'saveCount';
    await this.prisma.$transaction(async (tx) => {
      const table = kind === 'like' ? tx.reelLike : tx.reelSave;
      const r = on
        ? await (table as typeof tx.reelLike).createMany({
            data: [{ reelId, userId: me }],
            skipDuplicates: true,
          })
        : await (table as typeof tx.reelLike).deleteMany({
            where: { reelId, userId: me },
          });
      if (r.count) {
        await tx.reel.update({
          where: { id: reelId },
          data: { [field]: { increment: on ? 1 : -1 } },
        });
      }
    });
  }

  /** Vue ou partage : compteurs simples (pas d'identité stockée). */
  async count(me: string, id: string, what: 'view' | 'share') {
    await this.assertVisible(me, id);
    await this.prisma.reel.update({
      where: { id },
      data:
        what === 'view'
          ? { viewCount: { increment: 1 } }
          : { shareCount: { increment: 1 } },
    });
  }

  async comments(me: string, id: string) {
    await this.assertVisible(me, id);
    const rows = await this.prisma.reelComment.findMany({
      where: { reelId: id, deletedAt: null, author: notBlocked(me) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        body: true,
        createdAt: true,
        authorId: true,
        author: { select: userCardSelect },
      },
    });
    return rows.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      mine: c.authorId === me,
      author: userCard(c.author),
    }));
  }

  async comment(me: string, id: string, body: string) {
    await this.assertVisible(me, id);
    const c = await this.prisma.$transaction(async (tx) => {
      const row = await tx.reelComment.create({
        data: { reelId: id, authorId: me, body: body.trim() },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: userCardSelect },
        },
      });
      await tx.reel.update({
        where: { id },
        data: { commentCount: { increment: 1 } },
      });
      return row;
    });
    return {
      id: c.id,
      body: c.body,
      createdAt: c.createdAt,
      mine: true,
      author: userCard(c.author),
    };
  }

  async removeComment(me: string, commentId: string, isAdmin: boolean) {
    const c = await this.prisma.reelComment.findFirst({
      where: { id: commentId, deletedAt: null },
      select: {
        authorId: true,
        reelId: true,
        reel: { select: { userId: true } },
      },
    });
    if (!c) throw new NotFoundException('COMMENT_NOT_FOUND');
    // L'auteur du commentaire, l'auteur du Reel ou un administrateur.
    if (c.authorId !== me && c.reel.userId !== me && !isAdmin)
      throw new ForbiddenException('NOT_AUTHOR');
    await this.prisma.$transaction([
      this.prisma.reelComment.update({
        where: { id: commentId },
        data: { deletedAt: new Date() },
      }),
      this.prisma.reel.updateMany({
        where: { id: c.reelId, commentCount: { gt: 0 } },
        data: { commentCount: { decrement: 1 } },
      }),
    ]);
  }
}
