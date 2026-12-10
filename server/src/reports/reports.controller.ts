import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  MemberRole,
  OrgUnitKind,
  ReportStatus,
  ReportTarget,
} from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsIn, IsString, IsUUID, Length } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

class CreateReportDto {
  @IsEnum(ReportTarget) targetType!: ReportTarget;
  @IsUUID() targetId!: string;
  @IsString() @Length(1, 500) reason!: string;
}

class ResolveDto {
  @IsIn([ReportStatus.RESOLVED, ReportStatus.DISMISSED])
  status!: ReportStatus;
}

@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  /** Signaler un message (dont on est membre de la conversation) ou un profil. */
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@CurrentUser() me: AuthUser, @Body() dto: CreateReportDto) {
    const id = dto.targetId;
    const visible = await {
      [ReportTarget.MESSAGE]: () =>
        this.prisma.message.count({
          where: { id, conversation: { members: { some: { userId: me.id } } } },
        }),
      [ReportTarget.USER]: () => this.prisma.user.count({ where: { id } }),
      [ReportTarget.POST]: () =>
        this.prisma.post.count({ where: { id, deletedAt: null } }),
      [ReportTarget.COMMENT]: () =>
        this.prisma.comment.count({ where: { id, deletedAt: null } }),
      [ReportTarget.OPPORTUNITY]: () =>
        this.prisma.opportunity.count({ where: { id } }),
      [ReportTarget.BUSINESS]: () =>
        this.prisma.business.count({ where: { id } }),
      [ReportTarget.STORY]: () =>
        this.prisma.story.count({
          where: { id, expiresAt: { gt: new Date() } },
        }),
      [ReportTarget.REEL]: () =>
        this.prisma.reel.count({ where: { id, deletedAt: null } }),
      [ReportTarget.CLUB]: () => this.prisma.club.count({ where: { id } }),
    }[dto.targetType]();
    if (!visible) throw new NotFoundException('TARGET_NOT_FOUND');
    return this.prisma.report.create({
      data: { reporterId: me.id, ...dto },
    });
  }

  private async assertInstitutionAdmin(userId: string) {
    // Modérateur de la plateforme, ou admin d'une école (communautés).
    const platform = await this.prisma.user.count({
      where: { id: userId, role: 'ADMIN' },
    });
    if (platform) return;
    const n = await this.prisma.membership.count({
      where: {
        userId,
        role: MemberRole.ADMIN,
        unit: { kind: OrgUnitKind.INSTITUTION },
      },
    });
    if (!n) throw new ForbiddenException('ADMIN_ONLY');
  }

  @Get()
  async list(@CurrentUser() me: AuthUser) {
    await this.assertInstitutionAdmin(me.id);
    return this.prisma.report.findMany({
      where: { status: ReportStatus.OPEN },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  @Patch(':id')
  async resolve(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDto,
  ) {
    await this.assertInstitutionAdmin(me.id);
    return this.prisma.report.update({
      where: { id },
      data: { status: dto.status },
    });
  }
}
