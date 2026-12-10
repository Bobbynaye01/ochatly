import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberRole, OrgUnit, OrgUnitKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const RANK: Record<MemberRole, number> = {
  MEMBER: 0,
  DELEGATE: 1,
  TEACHER: 2,
  ADMIN: 3,
};

export const roleAtLeast = (role: MemberRole | null, min: MemberRole) =>
  role !== null && RANK[role] >= RANK[min];

/** « supnum.rss.promo2028 » → ["supnum", "supnum.rss", "supnum.rss.promo2028"] */
export const pathPrefixes = (path: string) =>
  path.split('.').map((_, i, parts) => parts.slice(0, i + 1).join('.'));

type Tx = Prisma.TransactionClient;

@Injectable()
export class CommunitiesService {
  constructor(private readonly prisma: PrismaService) {}

  tree() {
    return this.prisma.orgUnit.findMany({
      select: {
        id: true,
        kind: true,
        name: true,
        path: true,
        parentId: true,
        graduationYear: true,
        aliases: { select: { alias: true } },
      },
      orderBy: { path: 'asc' },
    });
  }

  async resolveAlias(alias: string) {
    const row = await this.prisma.orgAlias.findUnique({
      where: { alias: alias.replace(/^@/, '') },
      include: { unit: true },
    });
    if (!row) throw new NotFoundException('ALIAS_NOT_FOUND');
    return row.unit;
  }

  mine(userId: string) {
    return this.prisma.membership.findMany({
      where: { userId },
      select: {
        role: true,
        unit: { select: { id: true, kind: true, name: true, path: true } },
      },
    });
  }

  private async getUnit(unitId: string): Promise<OrgUnit> {
    const unit = await this.prisma.orgUnit.findUnique({
      where: { id: unitId },
    });
    if (!unit) throw new NotFoundException('UNIT_NOT_FOUND');
    return unit;
  }

  /** Le rôle le plus élevé de l'utilisateur sur cette unité ou l'une de ses unités parentes. */
  async effectiveRole(
    userId: string,
    unit: Pick<OrgUnit, 'path'>,
  ): Promise<MemberRole | null> {
    const rows = await this.prisma.membership.findMany({
      where: { userId, unit: { path: { in: pathPrefixes(unit.path) } } },
      select: { role: true },
    });
    return rows.reduce<MemberRole | null>(
      (best, r) => (best === null || RANK[r.role] > RANK[best] ? r.role : best),
      null,
    );
  }

  /** Un étudiant rejoint sa promotion (une seule en V1) et ses communautés parentes. */
  async joinPromotion(userId: string, unitId: string) {
    const unit = await this.getUnit(unitId);
    if (unit.kind !== OrgUnitKind.PROMOTION) {
      throw new BadRequestException('NOT_A_PROMOTION');
    }
    const already = await this.prisma.membership.findFirst({
      where: { userId, unit: { kind: OrgUnitKind.PROMOTION } },
    });
    if (already) throw new ConflictException('ALREADY_IN_A_PROMOTION');
    await this.prisma.$transaction(async (tx) => {
      await tx.membership.create({ data: { userId, unitId } });
      await this.addToCommunityConversations(
        tx,
        userId,
        pathPrefixes(unit.path),
      );
    });
    return { unitId, role: MemberRole.MEMBER };
  }

  /** Un admin de l'unité (ou d'une unité parente) nomme un délégué, un enseignant ou un admin. */
  async setRole(
    actorId: string,
    unitId: string,
    targetUserId: string,
    role: MemberRole,
  ) {
    const unit = await this.getUnit(unitId);
    if (
      !roleAtLeast(await this.effectiveRole(actorId, unit), MemberRole.ADMIN)
    ) {
      throw new ForbiddenException('ADMIN_ONLY');
    }
    const target = await this.prisma.user.count({
      where: { id: targetUserId, emailVerifiedAt: { not: null } },
    });
    if (!target) throw new NotFoundException('USER_NOT_FOUND');
    await this.prisma.$transaction(async (tx) => {
      await tx.membership.upsert({
        where: { userId_unitId: { userId: targetUserId, unitId } },
        create: { userId: targetUserId, unitId, role },
        update: { role },
      });
      const paths = pathPrefixes(unit.path);
      // Enseignants et admins suivent aussi les communautés en dessous de leur unité.
      if (roleAtLeast(role, MemberRole.TEACHER)) {
        const below = await tx.orgUnit.findMany({
          where: { path: { startsWith: `${unit.path}.` } },
          select: { path: true },
        });
        paths.push(...below.map((u) => u.path));
      }
      await this.addToCommunityConversations(tx, targetUserId, paths);
    });
    return { unitId, userId: targetUserId, role };
  }

  private async addToCommunityConversations(
    tx: Tx,
    userId: string,
    paths: string[],
  ) {
    const convs = await tx.conversation.findMany({
      where: { unit: { path: { in: paths } } },
      select: { id: true, lastSeq: true },
    });
    for (const c of convs) {
      // Un nouveau membre ne commence pas avec tout l'historique en « non lu ».
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: c.id, userId } },
        create: {
          conversationId: c.id,
          userId,
          lastReadSeq: c.lastSeq,
          lastDeliveredSeq: c.lastSeq,
        },
        update: {},
      });
    }
  }
}
