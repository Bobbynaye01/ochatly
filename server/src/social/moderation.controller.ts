import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ReportStatus } from '@prisma/client';
import { IsBoolean } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { ModerationService } from './moderation.service';

const KINDS = ['post', 'comment', 'opportunity', 'business'] as const;
type Kind = (typeof KINDS)[number];

class HideDto {
  @IsBoolean() hidden!: boolean;
}

/** Modération de la plateforme (rôle ADMIN) : file des signalements, masquer un contenu. */
@Controller('moderation')
@UseGuards(AuthGuard)
export class ModerationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderation: ModerationService,
  ) {}

  @Get('reports')
  async reports(@CurrentUser() me: AuthUser) {
    await this.moderation.assertAdmin(me.id);
    return this.prisma.report.findMany({
      where: { status: ReportStatus.OPEN },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { reporter: { select: { id: true, displayName: true } } },
    });
  }

  @Put(':kind/:id/hidden')
  async hide(
    @CurrentUser() me: AuthUser,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HideDto,
  ) {
    await this.moderation.assertAdmin(me.id);
    if (!KINDS.includes(kind as Kind)) throw new NotFoundException();
    const data = { hiddenAt: dto.hidden ? new Date() : null };
    const where = { id };
    const r =
      kind === 'post'
        ? await this.prisma.post.updateMany({ where, data })
        : kind === 'comment'
          ? await this.prisma.comment.updateMany({ where, data })
          : kind === 'opportunity'
            ? await this.prisma.opportunity.updateMany({ where, data })
            : await this.prisma.business.updateMany({ where, data });
    if (!r.count) throw new NotFoundException();
    return { hidden: dto.hidden };
  }
}
