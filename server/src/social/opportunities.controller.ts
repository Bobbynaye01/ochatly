import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { OpportunityType, Prisma } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import {
  ArrayMaxSize,
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { cleanTags, notBlocked, userCard, userCardSelect } from './common';
import { ModerationService } from './moderation.service';

class CreateOpportunityDto {
  @IsEnum(OpportunityType) type!: OpportunityType;
  @IsString() @Length(4, 120) title!: string;
  @IsString() @Length(2, 120) organization!: string;
  @IsOptional() @IsString() @MaxLength(80) location?: string;
  @IsOptional() @IsBoolean() remote?: boolean;
  @IsString() @Length(20, 5000) description!: string;
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'] })
  @MaxLength(500)
  url?: string;
  @IsOptional() @IsISO8601() deadline?: string;
  @IsOptional() @IsString({ each: true }) @ArrayMaxSize(10) tags?: string[];
}

class ListQuery {
  @IsOptional() @IsEnum(OpportunityType) type?: OpportunityType;
  @IsOptional() @IsString() @MaxLength(60) q?: string;
  @IsOptional() @IsISO8601() before?: string;
  @IsOptional() @IsIn(['true', 'false']) saved?: 'true' | 'false';
}

class SaveDto {
  @IsBoolean() saved!: boolean;
}

const include = {
  author: { select: userCardSelect },
} satisfies Prisma.OpportunityInclude;
type Row = Prisma.OpportunityGetPayload<{ include: typeof include }>;

@Controller('opportunities')
@UseGuards(AuthGuard)
export class OpportunitiesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderation: ModerationService,
  ) {}

  private async views(rows: Row[], me: string) {
    const saved = new Set(
      (
        await this.prisma.savedOpportunity.findMany({
          where: { userId: me, opportunityId: { in: rows.map((r) => r.id) } },
          select: { opportunityId: true },
        })
      ).map((s) => s.opportunityId),
    );
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return rows.map(({ author, authorId, hiddenAt: _h, ...o }) => ({
      ...o,
      author: userCard(author),
      mine: authorId === me,
      saved: saved.has(o.id),
    }));
  }

  @Get()
  async list(@CurrentUser() me: AuthUser, @Query() q: ListQuery) {
    const rows = await this.prisma.opportunity.findMany({
      where: {
        hiddenAt: null,
        author: notBlocked(me.id),
        ...(q.type ? { type: q.type } : {}),
        ...(q.saved === 'true' ? { saves: { some: { userId: me.id } } } : {}),
        ...(q.q
          ? {
              OR: [
                { title: { contains: q.q, mode: 'insensitive' } },
                { organization: { contains: q.q, mode: 'insensitive' } },
                { tags: { has: q.q.toLowerCase() } },
              ],
            }
          : {}),
        ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
      },
      include,
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return {
      items: await this.views(rows, me.id),
      next: rows.length === 20 ? rows[19].createdAt.toISOString() : null,
    };
  }

  @Get(':id')
  async get(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const o = await this.prisma.opportunity.findFirst({
      where: { id, hiddenAt: null, author: notBlocked(me.id) },
      include,
    });
    if (!o) throw new NotFoundException('OPPORTUNITY_NOT_FOUND');
    return (await this.views([o], me.id))[0];
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@CurrentUser() me: AuthUser, @Body() dto: CreateOpportunityDto) {
    const o = await this.prisma.opportunity.create({
      data: {
        ...dto,
        authorId: me.id,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        tags: cleanTags(dto.tags, 10),
      },
      include,
    });
    return (await this.views([o], me.id))[0];
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const o = await this.prisma.opportunity.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('OPPORTUNITY_NOT_FOUND');
    if (o.authorId !== me.id && !(await this.moderation.isAdmin(me.id))) {
      throw new ForbiddenException('NOT_AUTHOR');
    }
    await this.prisma.opportunity.delete({ where: { id } });
  }

  @Put(':id/save')
  async save(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDto,
  ) {
    await this.get(me, id);
    if (dto.saved) {
      await this.prisma.savedOpportunity.createMany({
        data: [{ userId: me.id, opportunityId: id }],
        skipDuplicates: true,
      });
    } else {
      await this.prisma.savedOpportunity.deleteMany({
        where: { userId: me.id, opportunityId: id },
      });
    }
    return { saved: dto.saved };
  }
}
