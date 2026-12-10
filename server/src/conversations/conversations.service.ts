import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Conversation,
  ConversationRole,
  ConversationType,
  MemberRole,
  MessageType,
  OrgUnitKind,
  Prisma,
} from '@prisma/client';
import {
  CommunitiesService,
  roleAtLeast,
} from '../communities/communities.service';
import { isUniqueViolation } from '../common/prisma-errors';
import { publicUserSelect } from '../common/public-user';
import { mediaUrl, userCard, userCardSelect } from '../social/common';
import { flameView, StreaksService } from './streaks.service';
import { RelationsService } from '../friends/relations.service';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../social/push.service';
import { RealtimeService } from '../realtime/realtime.service';
import { GroupDto, ListMessagesQuery, SendMessageDto } from './dto';

// Au-delà, on n'envoie pas chaque accusé de lecture en direct (grandes communautés).
const RECEIPT_BROADCAST_MAX_MEMBERS = 50;

type ConvWithUnit = Conversation & {
  unit: { path: string; kind: OrgUnitKind } | null;
};

export const messageSelect = {
  id: true,
  conversationId: true,
  seq: true,
  senderId: true,
  clientId: true,
  type: true,
  body: true,
  replyToId: true,
  mediaKey: true,
  meta: true,
  expiresAt: true,
  pinnedAt: true,
  deletedAt: true,
  createdAt: true,
  // Nom de l'expéditeur : indispensable dans les communautés de centaines de membres.
  sender: { select: { id: true, displayName: true } },
  reactions: { select: { emoji: true, userId: true } },
  replyTo: {
    select: {
      id: true,
      type: true,
      body: true,
      deletedAt: true,
      expiresAt: true,
      sender: { select: { displayName: true } },
    },
  },
} satisfies Prisma.MessageSelect;

export type MessageView = Prisma.MessageGetPayload<{
  select: typeof messageSelect;
}>;

const gone = (m: { deletedAt: Date | null; expiresAt: Date | null }) =>
  m.deletedAt !== null || (m.expiresAt !== null && m.expiresAt <= new Date());

/**
 * Forme envoyée au client. Un message supprimé ou éphémère expiré garde sa place
 * (numéro d'ordre) mais perd son contenu, y compris dans les citations.
 */
const redact = (m: MessageView) => {
  const hidden = gone(m);
  const { mediaKey, replyTo, ...rest } = m;
  return {
    ...rest,
    body: hidden ? null : m.body,
    meta: hidden ? null : m.meta,
    mediaUrl: hidden ? null : mediaUrl(mediaKey),
    expired: hidden && m.deletedAt === null,
    replyTo: replyTo
      ? {
          id: replyTo.id,
          type: replyTo.type,
          senderName: replyTo.sender.displayName,
          body: gone(replyTo) ? null : replyTo.body,
        }
      : null,
  };
};
export type MessageOut = ReturnType<typeof redact>;

const MEDIA_PREFIX: Partial<Record<MessageType, string>> = {
  [MessageType.IMAGE]: 'image/',
  [MessageType.VIDEO]: 'video/',
  [MessageType.VOICE]: 'audio/',
};

const preview = (type: MessageType, body: string | null) =>
  type === MessageType.IMAGE
    ? '📷 Photo'
    : type === MessageType.VIDEO
      ? '🎬 Vidéo'
      : type === MessageType.VOICE
        ? '🎤 Message vocal'
        : (body ?? '');

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
    private readonly communities: CommunitiesService,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
    private readonly streaks: StreaksService,
  ) {}

  /**
   * Vérification de droit centrale : toute lecture ou écriture passe par ici.
   * Un non-membre reçoit « introuvable », pour ne pas révéler qu'une conversation existe.
   */
  async getForMember(conversationId: string, userId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: {
        conversation: {
          include: { unit: { select: { path: true, kind: true } } },
        },
      },
    });
    if (!member) throw new NotFoundException('CONVERSATION_NOT_FOUND');
    return member;
  }

  private async canModerate(
    conv: ConvWithUnit,
    userId: string,
    role: ConversationRole,
  ) {
    if (conv.type === ConversationType.COMMUNITY && conv.unit) {
      return roleAtLeast(
        await this.communities.effectiveRole(userId, conv.unit),
        MemberRole.DELEGATE,
      );
    }
    if (conv.type === ConversationType.CHANNEL) {
      return (await this.clubRole(conv.id, userId)) <= 2;
    }
    return (
      conv.type === ConversationType.GROUP && role === ConversationRole.ADMIN
    );
  }

  /** Rang dans le club d'un salon : 0 propriétaire, 1 admin, 2 modérateur, 3 membre, 9 absent. */
  private async clubRole(conversationId: string, userId: string) {
    const ch = await this.prisma.clubChannel.findUnique({
      where: { conversationId },
      select: { clubId: true },
    });
    if (!ch) return 9;
    const m = await this.prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId: ch.clubId, userId } },
      select: { role: true },
    });
    return m ? ['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER'].indexOf(m.role) : 9;
  }

  private async assertCanPost(
    conv: ConvWithUnit,
    userId: string,
    role: ConversationRole,
  ) {
    if (conv.type === ConversationType.DIRECT) {
      const other = await this.prisma.conversationMember.findFirst({
        where: { conversationId: conv.id, userId: { not: userId } },
        select: { userId: true },
      });
      if (
        other &&
        (await this.relations.isBlockedEitherWay(userId, other.userId))
      ) {
        throw new ForbiddenException('BLOCKED');
      }
      return;
    }
    // Club : salon d'annonces réservé aux modérateurs et plus.
    if (conv.type === ConversationType.CHANNEL) {
      const ch = await this.prisma.clubChannel.findUnique({
        where: { conversationId: conv.id },
        select: { kind: true },
      });
      if (
        ch?.kind === 'ANNOUNCEMENTS' &&
        (await this.clubRole(conv.id, userId)) > 2
      ) {
        throw new ForbiddenException('ANNOUNCEMENTS_ONLY');
      }
      return;
    }
    // Promotion : discussion libre. Filière, établissement : annonces réservées aux délégués et plus.
    if (
      conv.type === ConversationType.COMMUNITY &&
      conv.unit?.kind !== OrgUnitKind.PROMOTION &&
      !(await this.canModerate(conv, userId, role))
    ) {
      throw new ForbiddenException('ANNOUNCEMENTS_ONLY');
    }
  }

  async openDirect(me: string, other: string) {
    if (me === other) throw new BadRequestException('CANNOT_MESSAGE_SELF');
    const directKey = [me, other].sort().join(':');
    const existing = await this.prisma.conversation.findUnique({
      where: { directKey },
    });
    if (existing) {
      // Discussion déjà là (créée à l'amitié) : un blocage la rend introuvable.
      if (await this.relations.isBlockedEitherWay(me, other))
        throw new NotFoundException('USER_NOT_FOUND');
      return existing;
    }
    await this.relations.assertCanMessage(me, other);
    try {
      return await this.prisma.conversation.create({
        data: {
          type: ConversationType.DIRECT,
          directKey,
          members: { create: [{ userId: me }, { userId: other }] },
        },
      });
    } catch (e) {
      // Les deux ont ouvert la conversation au même instant.
      if (isUniqueViolation(e)) {
        return this.prisma.conversation.findUniqueOrThrow({
          where: { directKey },
        });
      }
      throw e;
    }
  }

  async createGroup(me: string, dto: GroupDto) {
    const others = [...new Set(dto.memberIds)].filter((id) => id !== me);
    if (others.length === 0)
      throw new BadRequestException('GROUP_NEEDS_MEMBERS');
    // V1 : on n'ajoute à un groupe que ses amis, pour éviter les groupes de spam.
    for (const id of others) {
      if (!(await this.relations.areFriends(me, id))) {
        throw new ForbiddenException('GROUP_MEMBERS_MUST_BE_FRIENDS');
      }
    }
    return this.prisma.conversation.create({
      data: {
        type: ConversationType.GROUP,
        title: dto.title,
        members: {
          create: [
            { userId: me, role: ConversationRole.ADMIN },
            ...others.map((userId) => ({ userId })),
          ],
        },
      },
    });
  }

  /** Liste pour l'écran d'accueil et la synchronisation : le téléphone compare `lastSeq`. */
  async list(me: string) {
    // Les salons de club s'affichent dans l'onglet Clubs, pas dans les discussions.
    const rows = await this.prisma.conversationMember.findMany({
      where: {
        userId: me,
        conversation: { type: { not: ConversationType.CHANNEL } },
      },
      include: {
        conversation: {
          include: {
            unit: { select: { name: true, path: true } },
            members: {
              where: { userId: { not: me } },
              take: 1,
              select: { user: { select: userCardSelect } },
            },
            streak: true,
            messages: {
              orderBy: { seq: 'desc' },
              take: 1,
              select: messageSelect,
            },
          },
        },
      },
      orderBy: { conversation: { updatedAt: 'desc' } },
    });
    return rows.map(({ conversation: c, lastReadSeq, mutedUntil, role }) => ({
      id: c.id,
      type: c.type,
      title:
        c.type === ConversationType.DIRECT
          ? (c.members[0]?.user.displayName ?? null)
          : c.type === ConversationType.COMMUNITY
            ? (c.unit?.name ?? c.title)
            : c.title,
      peer:
        c.type === ConversationType.DIRECT && c.members[0]
          ? userCard(c.members[0].user)
          : null,
      flame:
        c.type === ConversationType.DIRECT ? flameView(c.streak, me) : null,
      unitPath: c.unit?.path ?? null,
      lastSeq: c.lastSeq,
      lastReadSeq,
      unread: Math.max(0, c.lastSeq - lastReadSeq),
      mutedUntil,
      role,
      lastMessage: c.messages[0] ? redact(c.messages[0]) : null,
      updatedAt: c.updatedAt,
    }));
  }

  async detail(conversationId: string, me: string) {
    await this.getForMember(conversationId, me);
    const conv = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        unit: { select: { id: true, name: true, path: true, kind: true } },
        streak: true,
      },
    });
    const memberCount = await this.prisma.conversationMember.count({
      where: { conversationId },
    });
    // Les curseurs de chacun servent aux coches « reçu / lu ». Pas pour les grandes communautés.
    const members =
      memberCount <= RECEIPT_BROADCAST_MAX_MEMBERS
        ? await this.prisma.conversationMember.findMany({
            where: { conversationId },
            select: {
              role: true,
              lastReadSeq: true,
              lastDeliveredSeq: true,
              user: { select: publicUserSelect },
            },
          })
        : null;
    const pinned = await this.prisma.message.findMany({
      where: { conversationId, pinnedAt: { not: null }, deletedAt: null },
      orderBy: { pinnedAt: 'desc' },
      take: 5,
      select: messageSelect,
    });
    const { conversation, role } = await this.getForMember(conversationId, me);
    const canModerate = await this.canModerate(conversation, me, role);
    const canPost = await this.assertCanPost(conversation, me, role).then(
      () => true,
      () => false,
    );
    const { streak, ...rest } = conv;
    const peer =
      conv.type === ConversationType.DIRECT
        ? await this.prisma.conversationMember.findFirst({
            where: { conversationId, userId: { not: me } },
            select: { user: { select: userCardSelect } },
          })
        : null;
    return {
      ...rest,
      peer: peer ? userCard(peer.user) : null,
      flame:
        conv.type === ConversationType.DIRECT ? flameView(streak, me) : null,
      memberCount,
      members,
      pinned: pinned.map(redact),
      canPost,
      canModerate,
    };
  }

  /** `afterSeq` : rattrapage après une coupure. `beforeSeq` : remonter l'historique. */
  async listMessages(conversationId: string, me: string, q: ListMessagesQuery) {
    await this.getForMember(conversationId, me);
    const limit = q.limit ?? 50;
    if (q.beforeSeq !== undefined) {
      const rows = await this.prisma.message.findMany({
        where: { conversationId, seq: { lt: q.beforeSeq } },
        orderBy: { seq: 'desc' },
        take: limit,
        select: messageSelect,
      });
      return rows.reverse().map(redact);
    }
    const rows = await this.prisma.message.findMany({
      where: { conversationId, seq: { gt: q.afterSeq ?? 0 } },
      orderBy: { seq: 'asc' },
      take: limit,
      select: messageSelect,
    });
    return rows.map(redact);
  }

  async send(
    conversationId: string,
    me: string,
    dto: SendMessageDto,
  ): Promise<{ message: MessageOut; duplicate: boolean }> {
    const member = await this.getForMember(conversationId, me);
    const dup = await this.prisma.message.findUnique({
      where: { senderId_clientId: { senderId: me, clientId: dto.clientId } },
      select: messageSelect,
    });
    if (dup) return this.duplicateOf(dup, conversationId);
    await this.assertCanPost(member.conversation, me, member.role);

    const type = dto.type ?? MessageType.TEXT;
    if (type === MessageType.SYSTEM) throw new BadRequestException('BAD_TYPE');
    if (type === MessageType.TEXT && !dto.body?.trim()) {
      throw new BadRequestException('EMPTY_MESSAGE');
    }
    const prefix = MEDIA_PREFIX[type];
    if (prefix) {
      // Seulement un fichier que j'ai envoyé moi-même, et du bon type.
      const media = dto.mediaKey
        ? await this.prisma.media.findUnique({ where: { key: dto.mediaKey } })
        : null;
      if (!media || media.ownerId !== me || !media.mime.startsWith(prefix)) {
        throw new BadRequestException('MEDIA_INVALID');
      }
    } else if (dto.mediaKey) {
      throw new BadRequestException('MEDIA_NOT_ALLOWED');
    }
    if (dto.replyToId) {
      const target = await this.prisma.message.count({
        where: { id: dto.replyToId, conversationId },
      });
      if (!target) throw new BadRequestException('REPLY_TARGET_NOT_FOUND');
    }
    const isDirect = member.conversation.type === ConversationType.DIRECT;

    let message: MessageView;
    let flame: { days: number; milestone: number | null } | null = null;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        // Verrou de ligne sur la conversation : les numéros d'ordre sont attribués sans trou ni doublon.
        const [{ lastSeq }] = await tx.$queryRaw<{ lastSeq: number }[]>`
          UPDATE conversations SET "lastSeq" = "lastSeq" + 1, "updatedAt" = now()
          WHERE id = ${conversationId}::uuid RETURNING "lastSeq"`;
        const now = new Date();
        const created = await tx.message.create({
          data: {
            conversationId,
            seq: lastSeq,
            senderId: me,
            clientId: dto.clientId,
            type,
            body: dto.body?.trim() || null,
            mediaKey: dto.mediaKey,
            meta: dto.meta as Prisma.InputJsonValue | undefined,
            expiresAt: dto.ephemeralSec
              ? new Date(now.getTime() + dto.ephemeralSec * 1000)
              : null,
            replyToId: dto.replyToId,
          },
          select: messageSelect,
        });
        await tx.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId: me } },
          data: { lastReadSeq: lastSeq, lastDeliveredSeq: lastSeq },
        });
        if (isDirect) {
          flame = await this.streaks.onMessage(tx, conversationId, me, now);
        }
        return created;
      });
    } catch (e) {
      // Même message renvoyé en parallèle (deux tentatives réseau) : on renvoie l'original.
      if (isUniqueViolation(e)) {
        const original = await this.prisma.message.findUniqueOrThrow({
          where: {
            senderId_clientId: { senderId: me, clientId: dto.clientId },
          },
          select: messageSelect,
        });
        return this.duplicateOf(original, conversationId);
      }
      throw e;
    }

    const out = redact(message);
    await this.broadcast(conversationId, 'message:new', out);
    if (flame) {
      await this.broadcast(conversationId, 'flame', {
        conversationId,
        ...(flame as { days: number; milestone: number | null }),
      });
    }
    // Web Push pour les discussions privées et les groupes (pas les grandes communautés).
    if (
      member.conversation.type !== ConversationType.COMMUNITY &&
      member.conversation.type !== ConversationType.CHANNEL
    ) {
      const others = await this.prisma.conversationMember.findMany({
        where: { conversationId, userId: { not: me } },
        select: { userId: true },
      });
      const sender = await this.prisma.user.findUnique({
        where: { id: me },
        select: { displayName: true },
      });
      const text = message.expiresAt
        ? '⏳ Message éphémère'
        : preview(type, message.body);
      for (const o of others) {
        this.push.send(o.userId, {
          title: sender?.displayName ?? 'Ochatly',
          body: text.length > 120 ? `${text.slice(0, 117)}…` : text,
          url: `/chat/${conversationId}`,
        });
      }
    }
    return { message: out, duplicate: false };
  }

  /** Une réaction par personne : `emoji` null la retire. */
  async react(messageId: string, me: string, emoji: string | null) {
    const msg = await this.findMessage(messageId);
    await this.getForMember(msg.conversationId, me);
    if (gone(msg)) throw new BadRequestException('MESSAGE_GONE');
    if (emoji) {
      await this.prisma.messageReaction.upsert({
        where: { messageId_userId: { messageId, userId: me } },
        create: { messageId, userId: me, emoji },
        update: { emoji, createdAt: new Date() },
      });
    } else {
      await this.prisma.messageReaction.deleteMany({
        where: { messageId, userId: me },
      });
    }
    const updated = redact(
      await this.prisma.message.findUniqueOrThrow({
        where: { id: messageId },
        select: messageSelect,
      }),
    );
    await this.broadcast(msg.conversationId, 'message:updated', updated);
    return updated;
  }

  private duplicateOf(m: MessageView, conversationId: string) {
    if (m.conversationId !== conversationId) {
      throw new BadRequestException('CLIENT_ID_REUSED');
    }
    return { message: redact(m), duplicate: true };
  }

  /** Coches : « reçu » quand le téléphone a téléchargé, « lu » quand l'écran a été ouvert. */
  async updateCursor(
    conversationId: string,
    me: string,
    kind: 'read' | 'delivered',
    seq: number,
  ) {
    const member = await this.getForMember(conversationId, me);
    const capped = Math.min(seq, member.conversation.lastSeq);
    const read =
      kind === 'read'
        ? Math.max(member.lastReadSeq, capped)
        : member.lastReadSeq;
    // « Lu » implique « reçu ».
    const delivered = Math.max(member.lastDeliveredSeq, capped, read);
    if (read === member.lastReadSeq && delivered === member.lastDeliveredSeq) {
      return { lastReadSeq: read, lastDeliveredSeq: delivered };
    }
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId: me } },
      data: { lastReadSeq: read, lastDeliveredSeq: delivered },
    });
    const receipt = {
      conversationId,
      userId: me,
      lastReadSeq: read,
      lastDeliveredSeq: delivered,
    };
    const memberIds = await this.memberIds(conversationId);
    if (memberIds.length <= RECEIPT_BROADCAST_MAX_MEMBERS) {
      this.realtime.emitToUsers(memberIds, 'receipt', receipt);
    }
    return { lastReadSeq: read, lastDeliveredSeq: delivered };
  }

  async setPinned(messageId: string, me: string, pinned: boolean) {
    const msg = await this.findMessage(messageId);
    const member = await this.getForMember(msg.conversationId, me);
    if (!(await this.canModerate(member.conversation, me, member.role))) {
      throw new ForbiddenException('MODERATORS_ONLY');
    }
    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: { pinnedAt: pinned ? new Date() : null },
      select: messageSelect,
    });
    await this.broadcast(
      msg.conversationId,
      'message:updated',
      redact(updated),
    );
    return redact(updated);
  }

  /** L'auteur, ou un modérateur de la communauté / admin du groupe. */
  async deleteMessage(messageId: string, me: string) {
    const msg = await this.findMessage(messageId);
    const member = await this.getForMember(msg.conversationId, me);
    if (
      msg.senderId !== me &&
      !(await this.canModerate(member.conversation, me, member.role))
    ) {
      throw new ForbiddenException('NOT_ALLOWED');
    }
    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        deletedAt: new Date(),
        body: null,
        mediaKey: null,
        meta: Prisma.DbNull,
        pinnedAt: null,
      },
      select: messageSelect,
    });
    await this.messageReactionsClear(messageId);
    await this.broadcast(
      msg.conversationId,
      'message:updated',
      redact(updated),
    );
  }

  private messageReactionsClear(messageId: string) {
    return this.prisma.messageReaction.deleteMany({ where: { messageId } });
  }

  private async findMessage(id: string) {
    const msg = await this.prisma.message.findUnique({ where: { id } });
    if (!msg) throw new NotFoundException('MESSAGE_NOT_FOUND');
    return msg;
  }

  async memberIds(conversationId: string): Promise<string[]> {
    const rows = await this.prisma.conversationMember.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  private async broadcast(
    conversationId: string,
    event: string,
    payload: unknown,
  ) {
    this.realtime.emitToUsers(
      await this.memberIds(conversationId),
      event,
      payload,
    );
  }
}
