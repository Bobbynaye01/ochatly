import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConversationType, FriendshipStatus } from '@prisma/client';
import { isUniqueViolation } from '../common/prisma-errors';
import { publicUserSelect } from '../common/public-user';
import { PrismaService } from '../prisma/prisma.service';
import { userCard, userCardSelect } from '../social/common';

@Injectable()
export class RelationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Vrai si l'un des deux a bloqué l'autre. */
  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const n = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    return n > 0;
  }

  /** Identifiants de mes amis (amitiés acceptées). */
  async friendIds(me: string): Promise<string[]> {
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

  async areFriends(a: string, b: string): Promise<boolean> {
    const n = await this.prisma.friendship.count({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requesterId: a, addresseeId: b },
          { requesterId: b, addresseeId: a },
        ],
      },
    });
    return n > 0;
  }

  async sendRequest(me: string, other: string) {
    if (me === other) throw new BadRequestException('CANNOT_FRIEND_SELF');
    const target = await this.prisma.user.findFirst({
      where: { id: other, emailVerifiedAt: { not: null } },
    });
    if (!target || (await this.isBlockedEitherWay(me, other))) {
      throw new NotFoundException('USER_NOT_FOUND');
    }
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me, addresseeId: other },
          { requesterId: other, addresseeId: me },
        ],
      },
    });
    if (existing?.status === FriendshipStatus.ACCEPTED) {
      throw new ConflictException('ALREADY_FRIENDS');
    }
    // L'autre m'avait déjà envoyé une demande : on l'accepte directement.
    if (existing && existing.requesterId === other) {
      const accepted = await this.prisma.friendship.update({
        where: { id: existing.id },
        data: { status: FriendshipStatus.ACCEPTED, acceptedAt: new Date() },
      });
      await this.ensureDirect(me, other);
      return accepted;
    }
    if (existing) throw new ConflictException('REQUEST_ALREADY_SENT');
    return this.prisma.friendship.create({
      data: { requesterId: me, addresseeId: other },
    });
  }

  async acceptRequest(me: string, requestId: string) {
    const req = await this.prisma.friendship.findUnique({
      where: { id: requestId },
    });
    if (!req || req.addresseeId !== me) {
      throw new NotFoundException('REQUEST_NOT_FOUND');
    }
    if (req.status === FriendshipStatus.ACCEPTED) return req;
    const accepted = await this.prisma.friendship.update({
      where: { id: requestId },
      data: { status: FriendshipStatus.ACCEPTED, acceptedAt: new Date() },
    });
    await this.ensureDirect(me, req.requesterId);
    return accepted;
  }

  /**
   * Nouvelle amitié : la discussion privée est créée tout de suite, pour que l'ami
   * apparaisse dans la liste des discussions des deux côtés (avant : rien tant que
   * personne n'avait ouvert la conversation à la main).
   */
  private async ensureDirect(a: string, b: string): Promise<void> {
    const directKey = [a, b].sort().join(':');
    const exists = await this.prisma.conversation.count({ where: { directKey } });
    if (exists) return;
    try {
      await this.prisma.conversation.create({
        data: {
          type: ConversationType.DIRECT,
          directKey,
          members: { create: [{ userId: a }, { userId: b }] },
        },
      });
    } catch (e) {
      // Créée au même instant par l'autre : rien à faire.
      if (!isUniqueViolation(e)) throw e;
    }
  }

  /** Refuser une demande, l'annuler ou retirer un ami : même effet. */
  async removeRelation(me: string, other: string): Promise<void> {
    await this.prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: me, addresseeId: other },
          { requesterId: other, addresseeId: me },
        ],
      },
    });
  }

  async listFriends(me: string) {
    const rows = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: me }, { addresseeId: me }],
      },
      include: {
        requester: { select: userCardSelect },
        addressee: { select: userCardSelect },
        // Pour afficher la flamme et ouvrir la discussion depuis la liste d'amis.
      },
      orderBy: { acceptedAt: 'desc' },
    });
    return rows.map((f) =>
      userCard(f.requesterId === me ? f.addressee : f.requester),
    );
  }

  async listRequests(me: string) {
    const [incoming, outgoing] = await Promise.all([
      this.prisma.friendship.findMany({
        where: { addresseeId: me, status: FriendshipStatus.PENDING },
        include: { requester: { select: userCardSelect } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.friendship.findMany({
        where: { requesterId: me, status: FriendshipStatus.PENDING },
        include: { addressee: { select: userCardSelect } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      incoming: incoming.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        user: userCard(r.requester),
      })),
      outgoing: outgoing.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        user: userCard(r.addressee),
      })),
    };
  }

  async block(me: string, other: string): Promise<void> {
    if (me === other) throw new BadRequestException('CANNOT_BLOCK_SELF');
    const exists = await this.prisma.user.count({ where: { id: other } });
    if (!exists) throw new NotFoundException('USER_NOT_FOUND');
    // Bloquer retire aussi l'amitié et les demandes en cours.
    await this.prisma.$transaction([
      this.prisma.friendship.deleteMany({
        where: {
          OR: [
            { requesterId: me, addresseeId: other },
            { requesterId: other, addresseeId: me },
          ],
        },
      }),
      this.prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: me, blockedId: other } },
        create: { blockerId: me, blockedId: other },
        update: {},
      }),
    ]);
  }

  async unblock(me: string, other: string): Promise<void> {
    await this.prisma.block.deleteMany({
      where: { blockerId: me, blockedId: other },
    });
  }

  async listBlocked(me: string) {
    const rows = await this.prisma.block.findMany({
      where: { blockerId: me },
      include: { blocked: { select: publicUserSelect } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((b) => b.blocked);
  }

  /** Lève une erreur si `me` ne peut pas ouvrir une conversation privée avec `other`. */
  async assertCanMessage(me: string, other: string): Promise<void> {
    const target = await this.prisma.user.findFirst({
      where: { id: other, emailVerifiedAt: { not: null } },
      select: { whoCanMessage: true },
    });
    if (!target || (await this.isBlockedEitherWay(me, other))) {
      throw new NotFoundException('USER_NOT_FOUND');
    }
    if (target.whoCanMessage === 'NOBODY') {
      throw new ForbiddenException('USER_NOT_ACCEPTING_MESSAGES');
    }
    if (
      target.whoCanMessage === 'FRIENDS' &&
      !(await this.areFriends(me, other))
    ) {
      throw new ForbiddenException('FRIENDS_ONLY');
    }
  }
}
