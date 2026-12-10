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
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import {
  ArrayMaxSize,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { mediaUrl, notBlocked, userCard, userCardSelect } from './common';
import { ModerationService } from './moderation.service';

class BusinessDto {
  @IsString() @Length(2, 80) name!: string;
  @IsString() @Length(2, 40) category!: string;
  @IsString() @Length(4, 140) tagline!: string;
  @IsString() @Length(20, 4000) description!: string;
  @IsOptional() @IsString({ each: true }) @ArrayMaxSize(12) services?: string[];
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'] })
  @MaxLength(300)
  website?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) logoKey?: string;
}

class UpdateBusinessDto {
  @IsOptional() @IsString() @Length(2, 80) name?: string;
  @IsOptional() @IsString() @Length(2, 40) category?: string;
  @IsOptional() @IsString() @Length(4, 140) tagline?: string;
  @IsOptional() @IsString() @Length(20, 4000) description?: string;
  @IsOptional() @IsString({ each: true }) @ArrayMaxSize(12) services?: string[];
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'] })
  @MaxLength(300)
  website?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) logoKey?: string;
}

class ListQuery {
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsString() @MaxLength(60) q?: string;
  @IsOptional() @IsUUID() owner?: string;
}

const include = {
  owner: { select: userCardSelect },
} satisfies Prisma.BusinessInclude;
type Row = Prisma.BusinessGetPayload<{ include: typeof include }>;

@Controller('businesses')
@UseGuards(AuthGuard)
export class BusinessesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderation: ModerationService,
  ) {}

  private view(row: Row, me: string) {
    const { owner, ownerId, logoKey, ...b } = row;
    delete (b as Partial<Row>).hiddenAt;
    return {
      ...b,
      logoUrl: mediaUrl(logoKey),
      owner: userCard(owner),
      mine: ownerId === me,
    };
  }

  private async assertLogo(me: string, key?: string) {
    if (!key) return;
    const m = await this.prisma.media.findFirst({
      where: { key, ownerId: me },
    });
    if (!m?.mime.startsWith('image/'))
      throw new NotFoundException('MEDIA_NOT_FOUND');
  }

  @Get()
  async list(@CurrentUser() me: AuthUser, @Query() q: ListQuery) {
    const rows = await this.prisma.business.findMany({
      where: {
        hiddenAt: null,
        owner: notBlocked(me.id),
        ...(q.owner ? { ownerId: q.owner } : {}),
        ...(q.category ? { category: q.category } : {}),
        ...(q.q
          ? {
              OR: [
                { name: { contains: q.q, mode: 'insensitive' } },
                { tagline: { contains: q.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => this.view(r, me.id));
  }

  @Get(':id')
  async get(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const b = await this.prisma.business.findFirst({
      where: { id, hiddenAt: null, owner: notBlocked(me.id) },
      include,
    });
    if (!b) throw new NotFoundException('BUSINESS_NOT_FOUND');
    return this.view(b, me.id);
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async create(@CurrentUser() me: AuthUser, @Body() dto: BusinessDto) {
    await this.assertLogo(me.id, dto.logoKey);
    const b = await this.prisma.business.create({
      data: {
        ...dto,
        services: (dto.services ?? []).map((s) => s.trim()).filter(Boolean),
        ownerId: me.id,
      },
      include,
    });
    return this.view(b, me.id);
  }

  @Patch(':id')
  async update(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    const b = await this.prisma.business.findUnique({ where: { id } });
    if (!b) throw new NotFoundException('BUSINESS_NOT_FOUND');
    if (b.ownerId !== me.id) throw new ForbiddenException('NOT_OWNER');
    await this.assertLogo(me.id, dto.logoKey);
    const updated = await this.prisma.business.update({
      where: { id },
      data: dto,
      include,
    });
    return this.view(updated, me.id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const b = await this.prisma.business.findUnique({ where: { id } });
    if (!b) throw new NotFoundException('BUSINESS_NOT_FOUND');
    if (b.ownerId !== me.id && !(await this.moderation.isAdmin(me.id))) {
      throw new ForbiddenException('NOT_OWNER');
    }
    await this.prisma.business.delete({ where: { id } });
  }
}
