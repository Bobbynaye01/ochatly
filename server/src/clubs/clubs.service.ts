import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChannelKind,
  ClubRole,
  ClubVisibility,
  ConversationType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  mediaUrl,
  notBlocked,
  userCard,
  userCardSelect,
} from '../social/common';

/** Rang : plus petit = plus de droits. */
const RANK: Record<ClubRole, number> = {
  OWNER: 0,
  ADMIN: 1,
  MODERATOR: 2,
  MEMBER: 3,
};

/**
 * Permissions par rôle :
 * - MEMBER : lire, écrire dans les salons textuels, publier, quitter.
 * - MODERATOR : + annonces, événements, exclure des membres.
 * - ADMIN : + modifier le club, salons, inviter, changer les rôles (sous le sien).
 * - OWNER : tout, dont supprimer le club. Un seul propriétaire.
 */
export const CAN = {
  announce: 2,
  events: 2,
  kick: 2,
  invite: 1,
  edit: 1,
  channels: 1,
  roles: 1,
} as const;

const clubCard = {
  id: true,
  slug: true,
  name: true,
  description: true,
  logoKey: true,
  bannerKey: true,
  visibility: true,
  isOfficial: true,
  memberCount: true,
  createdAt: true,
} satisfies Prisma.ClubSelect;

type ClubCardRow = Prisma.ClubGetPayload<{ select: typeof clubCard }>;

function view(c: ClubCardRow, role: ClubRole | null) {
  const { logoKey, bannerKey, ...rest } = c;
  return {
    ...rest,
    logoUrl: mediaUrl(logoKey),
    bannerUrl: mediaUrl(bannerKey),
    myRole: role,
  };
}

function slugify(name: string) {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${base || 'club'}-${Math.random().toString(36).slice(2, 7)}`;
}

@Injectable()
export class ClubsService {
  constructor(private readonly prisma: PrismaService) {}

  private async role(clubId: string, userId: string) {
    const m = await this.prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId, userId } },
      select: { role: true },
    });
    return m?.role ?? null;
  }

  /** Vérifie qu'on peut voir le club (public, membre ou invité) ; renvoie le rôle. */
  private async visible(clubId: string, me: string) {
    const club = await this.prisma.club.findFirst({
      where: { id: clubId, hiddenAt: null },
      select: { id: true, visibility: true, ownerId: true },
    });
    if (!club) throw new NotFoundException('CLUB_NOT_FOUND');
    const role = await this.role(clubId, me);
    if (!role && club.visibility === ClubVisibility.PRIVATE) {
      const invited = await this.prisma.clubInvite.count({
        where: { clubId, inviteeId: me },
      });
      if (!invited) throw new NotFoundException('CLUB_NOT_FOUND');
    }
    return { club, role };
  }

  private async require(clubId: string, me: string, max: number) {
    const role = await this.role(clubId, me);
    if (!role || RANK[role] > max)
      throw new ForbiddenException('CLUB_FORBIDDEN');
    return role;
  }

  /** Mes clubs, avec le dernier message de leurs salons et le nombre de messages non lus. */
  async mine(me: string) {
    const rows = await this.prisma.clubMember.findMany({
      where: { userId: me, club: { hiddenAt: null } },
      orderBy: { joinedAt: 'desc' },
      select: {
        role: true,
        club: {
          select: {
            ...clubCard,
            channels: { select: { conversationId: true } },
          },
        },
      },
    });
    const convIds = rows.flatMap((r) =>
      r.club.channels.flatMap((c) =>
        c.conversationId ? [c.conversationId] : [],
      ),
    );
    const [members, lasts] = await Promise.all([
      this.prisma.conversationMember.findMany({
        where: { userId: me, conversationId: { in: convIds } },
        select: {
          conversationId: true,
          lastReadSeq: true,
          conversation: { select: { lastSeq: true } },
        },
      }),
      this.prisma.message.findMany({
        where: { conversationId: { in: convIds }, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        distinct: ['conversationId'],
        select: {
          conversationId: true,
          body: true,
          type: true,
          createdAt: true,
          senderId: true,
          sender: { select: { displayName: true } },
        },
      }),
    ]);
    const unreadBy = new Map(
      members.map((m) => [
        m.conversationId,
        Math.max(0, m.conversation.lastSeq - m.lastReadSeq),
      ]),
    );
    const lastBy = new Map(lasts.map((m) => [m.conversationId, m]));
    const items = rows.map((r) => {
      const ids = r.club.channels.flatMap((c) =>
        c.conversationId ? [c.conversationId] : [],
      );
      const last = ids
        .map((id) => lastBy.get(id))
        .filter((m) => m !== undefined)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { channels, ...card } = r.club;
      return {
        ...view(card, r.role),
        unread: ids.reduce((n, id) => n + (unreadBy.get(id) ?? 0), 0),
        lastMessage: last
          ? {
              senderName:
                last.senderId === me ? 'Vous' : last.sender.displayName,
              text:
                last.type === 'TEXT'
                  ? (last.body ?? '')
                  : last.type === 'IMAGE'
                    ? 'Photo'
                    : last.type === 'VIDEO'
                      ? 'Vidéo'
                      : 'Message vocal',
              at: last.createdAt,
            }
          : null,
      };
    });
    return items.sort(
      (a, b) =>
        (b.lastMessage?.at.getTime() ?? b.createdAt.getTime()) -
        (a.lastMessage?.at.getTime() ?? a.createdAt.getTime()),
    );
  }

  async discover(me: string, q?: string) {
    const rows = await this.prisma.club.findMany({
      where: {
        hiddenAt: null,
        visibility: ClubVisibility.PUBLIC,
        members: { none: { userId: me } },
        owner: notBlocked(me),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ isOfficial: 'desc' }, { memberCount: 'desc' }],
      take: 40,
      select: clubCard,
    });
    return rows.map((c) => view(c, null));
  }

  async invitations(me: string) {
    const rows = await this.prisma.clubInvite.findMany({
      where: { inviteeId: me, club: { hiddenAt: null } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        inviter: { select: userCardSelect },
        club: { select: clubCard },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      inviter: userCard(r.inviter),
      club: view(r.club, null),
    }));
  }

  async create(
    me: string,
    dto: {
      name: string;
      description?: string;
      visibility?: ClubVisibility;
      logoKey?: string;
      bannerKey?: string;
    },
  ) {
    await this.checkMedia(me, [dto.logoKey, dto.bannerKey]);
    const club = await this.prisma.$transaction(async (tx) => {
      const c = await tx.club.create({
        data: {
          slug: slugify(dto.name),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          visibility: dto.visibility ?? ClubVisibility.PUBLIC,
          logoKey: dto.logoKey,
          bannerKey: dto.bannerKey,
          ownerId: me,
          memberCount: 1,
          members: { create: { userId: me, role: ClubRole.OWNER } },
        },
        select: clubCard,
      });
      // Salons par défaut : annonces, général (texte) et un salon vocal.
      for (const [i, ch] of [
        { name: 'annonces', kind: ChannelKind.ANNOUNCEMENTS },
        { name: 'général', kind: ChannelKind.TEXT },
        { name: 'Salon vocal', kind: ChannelKind.VOICE },
      ].entries()) {
        await this.createChannelTx(tx, c.id, ch.name, ch.kind, i, [me]);
      }
      return c;
    });
    return view(club, ClubRole.OWNER);
  }

  private async checkMedia(me: string, keys: (string | undefined)[]) {
    for (const key of keys) {
      if (!key) continue;
      const m = await this.prisma.media.findFirst({
        where: { key, ownerId: me, mime: { startsWith: 'image/' } },
      });
      if (!m) throw new BadRequestException('MEDIA_NOT_FOUND');
    }
  }

  private async createChannelTx(
    tx: Prisma.TransactionClient,
    clubId: string,
    name: string,
    kind: ChannelKind,
    position: number,
    memberIds: string[],
  ) {
    let conversationId: string | undefined;
    if (kind !== ChannelKind.VOICE) {
      const conv = await tx.conversation.create({
        data: {
          type: ConversationType.CHANNEL,
          title: name,
          members: { create: memberIds.map((userId) => ({ userId })) },
        },
      });
      conversationId = conv.id;
    }
    return tx.clubChannel.create({
      data: { clubId, name, kind, position, conversationId },
    });
  }

  async detail(clubId: string, me: string) {
    const { role } = await this.visible(clubId, me);
    const c = await this.prisma.club.findUniqueOrThrow({
      where: { id: clubId },
      select: {
        ...clubCard,
        owner: { select: userCardSelect },
        channels: {
          orderBy: { position: 'asc' },
          select: { id: true, name: true, kind: true, conversationId: true },
        },
        events: {
          where: { startsAt: { gte: new Date(Date.now() - 6 * 3600_000) } },
          orderBy: { startsAt: 'asc' },
          take: 10,
          select: {
            id: true,
            title: true,
            description: true,
            location: true,
            startsAt: true,
          },
        },
      },
    });
    const { owner, channels, events, ...card } = c;
    const staff = await this.prisma.clubMember.findMany({
      where: { clubId, role: { not: ClubRole.MEMBER } },
      orderBy: { joinedAt: 'asc' },
      select: { role: true, user: { select: userCardSelect } },
    });
    return {
      ...view(card, role),
      owner: userCard(owner),
      // Les salons ne sont visibles qu'aux membres.
      channels: role ? channels : [],
      events,
      staff: staff.map((s) => ({ role: s.role, user: userCard(s.user) })),
      invited:
        !role &&
        (await this.prisma.clubInvite.count({
          where: { clubId, inviteeId: me },
        })) > 0,
    };
  }

  async update(
    clubId: string,
    me: string,
    dto: {
      name?: string;
      description?: string;
      visibility?: ClubVisibility;
      logoKey?: string;
      bannerKey?: string;
    },
  ) {
    const role = await this.require(clubId, me, CAN.edit);
    await this.checkMedia(me, [dto.logoKey, dto.bannerKey]);
    const c = await this.prisma.club.update({
      where: { id: clubId },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        visibility: dto.visibility,
        logoKey: dto.logoKey,
        bannerKey: dto.bannerKey,
      },
      select: clubCard,
    });
    return view(c, role);
  }

  async remove(clubId: string, me: string) {
    await this.require(clubId, me, 0);
    const convs = await this.prisma.clubChannel.findMany({
      where: { clubId, conversationId: { not: null } },
      select: { conversationId: true },
    });
    await this.prisma.$transaction([
      this.prisma.club.delete({ where: { id: clubId } }),
      this.prisma.conversation.deleteMany({
        where: { id: { in: convs.map((c) => c.conversationId!) } },
      }),
    ]);
  }

  /** Ajoute une personne au club et à tous ses salons textuels. */
  private async addMember(clubId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.clubMember.createMany({
        data: [{ clubId, userId }],
        skipDuplicates: true,
      });
      if (!r.count) throw new ConflictException('ALREADY_MEMBER');
      await tx.club.update({
        where: { id: clubId },
        data: { memberCount: { increment: 1 } },
      });
      const chans = await tx.clubChannel.findMany({
        where: { clubId, conversationId: { not: null } },
        select: { conversationId: true },
      });
      await tx.conversationMember.createMany({
        data: chans.map((c) => ({ conversationId: c.conversationId!, userId })),
        skipDuplicates: true,
      });
      await tx.clubInvite.deleteMany({ where: { clubId, inviteeId: userId } });
    });
  }

  private async dropMember(clubId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.clubMember.deleteMany({ where: { clubId, userId } });
      if (!r.count) return;
      await tx.club.update({
        where: { id: clubId },
        data: { memberCount: { decrement: 1 } },
      });
      const chans = await tx.clubChannel.findMany({
        where: { clubId, conversationId: { not: null } },
        select: { conversationId: true },
      });
      await tx.conversationMember.deleteMany({
        where: {
          userId,
          conversationId: { in: chans.map((c) => c.conversationId!) },
        },
      });
    });
  }

  /** Rejoindre : libre pour un club public, sur invitation pour un club privé. */
  async join(clubId: string, me: string) {
    const { club, role } = await this.visible(clubId, me);
    if (role) throw new ConflictException('ALREADY_MEMBER');
    if (club.visibility === ClubVisibility.PRIVATE) {
      const inv = await this.prisma.clubInvite.count({
        where: { clubId, inviteeId: me },
      });
      if (!inv) throw new ForbiddenException('INVITE_REQUIRED');
    }
    await this.addMember(clubId, me);
    return this.detail(clubId, me);
  }

  async declineInvite(inviteId: string, me: string) {
    await this.prisma.clubInvite.deleteMany({
      where: { id: inviteId, inviteeId: me },
    });
  }

  async leave(clubId: string, me: string) {
    const role = await this.role(clubId, me);
    if (!role) return;
    if (role === ClubRole.OWNER)
      throw new BadRequestException('OWNER_CANNOT_LEAVE');
    await this.dropMember(clubId, me);
  }

  async invite(clubId: string, me: string, userId: string) {
    await this.require(clubId, me, CAN.invite);
    if (await this.role(clubId, userId))
      throw new ConflictException('ALREADY_MEMBER');
    const target = await this.prisma.user.findFirst({
      where: { id: userId, ...notBlocked(me) },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('USER_NOT_FOUND');
    await this.prisma.clubInvite.upsert({
      where: { clubId_inviteeId: { clubId, inviteeId: userId } },
      create: { clubId, inviterId: me, inviteeId: userId },
      update: {},
    });
  }

  async members(clubId: string, me: string) {
    const { role } = await this.visible(clubId, me);
    if (!role) throw new ForbiddenException('MEMBERS_ONLY');
    const rows = await this.prisma.clubMember.findMany({
      where: { clubId },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      take: 500,
      select: { role: true, joinedAt: true, user: { select: userCardSelect } },
    });
    return rows.map((r) => ({
      role: r.role,
      joinedAt: r.joinedAt,
      user: userCard(r.user),
    }));
  }

  /** Changer le rôle d'un membre : seulement sous son propre rang ; propriétaire non transférable ici. */
  async setRole(clubId: string, me: string, userId: string, role: ClubRole) {
    const mine = await this.require(clubId, me, CAN.roles);
    const theirs = await this.role(clubId, userId);
    if (!theirs) throw new NotFoundException('NOT_MEMBER');
    if (
      role === ClubRole.OWNER ||
      RANK[theirs] <= RANK[mine] ||
      RANK[role] <= RANK[mine]
    ) {
      throw new ForbiddenException('ROLE_TOO_HIGH');
    }
    await this.prisma.clubMember.update({
      where: { clubId_userId: { clubId, userId } },
      data: { role },
    });
  }

  async kick(clubId: string, me: string, userId: string) {
    const mine = await this.require(clubId, me, CAN.kick);
    const theirs = await this.role(clubId, userId);
    if (!theirs) return;
    if (RANK[theirs] <= RANK[mine])
      throw new ForbiddenException('ROLE_TOO_HIGH');
    await this.dropMember(clubId, userId);
  }

  async addChannel(
    clubId: string,
    me: string,
    name: string,
    kind: ChannelKind,
  ) {
    await this.require(clubId, me, CAN.channels);
    const count = await this.prisma.clubChannel.count({ where: { clubId } });
    if (count >= 30) throw new BadRequestException('TOO_MANY_CHANNELS');
    const members = await this.prisma.clubMember.findMany({
      where: { clubId },
      select: { userId: true },
    });
    return this.prisma.$transaction((tx) =>
      this.createChannelTx(
        tx,
        clubId,
        name.trim(),
        kind,
        count,
        members.map((m) => m.userId),
      ),
    );
  }

  async removeChannel(clubId: string, me: string, channelId: string) {
    await this.require(clubId, me, CAN.channels);
    const ch = await this.prisma.clubChannel.findFirst({
      where: { id: channelId, clubId },
    });
    if (!ch) throw new NotFoundException('CHANNEL_NOT_FOUND');
    await this.prisma.$transaction([
      this.prisma.clubChannel.delete({ where: { id: ch.id } }),
      ...(ch.conversationId
        ? [
            this.prisma.conversation.delete({
              where: { id: ch.conversationId },
            }),
          ]
        : []),
    ]);
  }

  async addEvent(
    clubId: string,
    me: string,
    dto: {
      title: string;
      description?: string;
      location?: string;
      startsAt: string;
    },
  ) {
    await this.require(clubId, me, CAN.events);
    return this.prisma.clubEvent.create({
      data: {
        clubId,
        createdById: me,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        location: dto.location?.trim() || null,
        startsAt: new Date(dto.startsAt),
      },
      select: {
        id: true,
        title: true,
        description: true,
        location: true,
        startsAt: true,
      },
    });
  }

  async removeEvent(clubId: string, me: string, eventId: string) {
    await this.require(clubId, me, CAN.events);
    await this.prisma.clubEvent.deleteMany({ where: { id: eventId, clubId } });
  }

  /** Utilisé par les publications : seul un membre peut publier dans un club. */
  async assertMember(clubId: string, me: string) {
    if (!(await this.role(clubId, me)))
      throw new ForbiddenException('MEMBERS_ONLY');
  }
}
