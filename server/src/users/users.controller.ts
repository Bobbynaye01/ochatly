import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Lang, Visibility } from '@prisma/client';
import {
  ArrayMaxSize,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { cleanTags, mediaUrl } from '../social/common';
import { GOALS } from '../social/connect.controller';
import { removeFiles } from '../social/storage';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { publicUserSelect } from '../common/public-user';
import { RelationsService } from '../friends/relations.service';
import { PrismaService } from '../prisma/prisma.service';

class UpdateMeDto {
  @IsOptional() @IsString() @Length(2, 60) displayName?: string;
  @IsOptional() @IsString() @MaxLength(300) bio?: string;
  @IsOptional() @IsEnum(Lang) lang?: Lang;
  @IsOptional() @IsEnum(Visibility) whoCanMessage?: Visibility;
  @IsOptional() @IsEnum(Visibility) whoSeesOnline?: Visibility;
  @IsOptional() @Matches(/^[a-z0-9._]{3,20}$/) username?: string;
  @IsOptional() @IsString() @MaxLength(100) headline?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional()
  @ValidateIf((_o, v) => v !== '')
  @IsUrl({ protocols: ['http', 'https'] })
  @MaxLength(300)
  website?: string;
  @IsOptional()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  @ArrayMaxSize(20)
  skills?: string[];
  @IsOptional()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  @ArrayMaxSize(20)
  interests?: string[];
  @IsOptional() @IsIn(GOALS, { each: true }) goals?: string[];
  // Clé d'un média envoyé par POST /media, ou chaîne vide pour retirer la photo.
  @IsOptional() @Matches(/^([a-f0-9]{32}\.[a-z0-9]{2,5})?$/) avatarKey?: string;
}

class UsernameDto {
  @Matches(/^[a-z0-9._]{3,20}$/) username!: string;
}

class SearchDto {
  @IsString() @Length(2, 60) q!: string;
}

const meSelect = {
  ...publicUserSelect,
  email: true,
  lang: true,
  whoCanMessage: true,
  whoSeesOnline: true,
  createdAt: true,
  username: true,
  avatarKey: true,
  headline: true,
  city: true,
  website: true,
  skills: true,
  interests: true,
  goals: true,
  role: true,
  isDemo: true,
};

const meView = <T extends { avatarKey: string | null }>({
  avatarKey,
  ...u
}: T) => ({
  ...u,
  avatarUrl: mediaUrl(avatarKey),
});

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
  ) {}

  @Get('me')
  async me(@CurrentUser() me: AuthUser) {
    return meView(
      await this.prisma.user.findUniqueOrThrow({
        where: { id: me.id },
        select: meSelect,
      }),
    );
  }

  @Patch('me')
  async update(@CurrentUser() me: AuthUser, @Body() dto: UpdateMeDto) {
    const { avatarKey, skills, interests, website, ...rest } = dto;
    const current = await this.prisma.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { isDemo: true },
    });
    // Compte de démonstration partagé : profil figé pour qu'il reste présentable.
    if (current.isDemo && Object.keys(dto).some((k) => k !== 'lang')) {
      throw new ConflictException('DEMO_ACCOUNT_LOCKED');
    }
    if (dto.username) {
      const taken = await this.prisma.user.count({
        where: { username: dto.username, id: { not: me.id } },
      });
      if (taken) throw new ConflictException('USERNAME_TAKEN');
    }
    if (avatarKey) {
      const m = await this.prisma.media.findFirst({
        where: { key: avatarKey, ownerId: me.id },
      });
      if (!m?.mime.startsWith('image/'))
        throw new NotFoundException('MEDIA_NOT_FOUND');
    }
    return meView(
      await this.prisma.user.update({
        where: { id: me.id },
        data: {
          ...rest,
          ...(avatarKey !== undefined ? { avatarKey: avatarKey || null } : {}),
          ...(website !== undefined ? { website: website || null } : {}),
          ...(skills ? { skills: cleanTags(skills, 20) } : {}),
          ...(interests ? { interests: cleanTags(interests, 20) } : {}),
        },
        select: meSelect,
      }),
    );
  }

  @Get('username-available')
  async usernameAvailable(
    @CurrentUser() me: AuthUser,
    @Query() { username }: UsernameDto,
  ) {
    const taken = await this.prisma.user.count({
      where: { username, id: { not: me.id } },
    });
    return { available: taken === 0 };
  }

  /**
   * Suppression du compte (protection des données personnelles) : profil, publications,
   * commentaires, messages, médias et sessions sont effacés par cascade.
   */
  @Delete('me')
  @HttpCode(204)
  async deleteMe(@CurrentUser() me: AuthUser) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: me.id },
      select: { isDemo: true },
    });
    // Le compte de démonstration partagé ne peut pas être supprimé par un visiteur.
    if (u.isDemo) throw new ConflictException('DEMO_ACCOUNT_LOCKED');
    const files = await this.prisma.media.findMany({
      where: { ownerId: me.id },
      select: { key: true },
    });
    await this.prisma.user.delete({ where: { id: me.id } });
    await removeFiles(files.map((f) => f.key));
  }

  /** Recherche par nom, sans les personnes bloquées dans un sens ou dans l'autre. */
  @Get()
  search(@CurrentUser() me: AuthUser, @Query() { q }: SearchDto) {
    return this.prisma.user.findMany({
      where: {
        id: { not: me.id },
        emailVerifiedAt: { not: null },
        displayName: { contains: q, mode: 'insensitive' },
        blocksMade: { none: { blockedId: me.id } },
        blocksReceived: { none: { blockerId: me.id } },
      },
      select: publicUserSelect,
      take: 20,
      orderBy: { displayName: 'asc' },
    });
  }

  @Get(':id')
  async profile(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id, emailVerifiedAt: { not: null } },
      select: publicUserSelect,
    });
    // Personne bloquée : le profil n'existe plus pour elle.
    if (!user || (await this.relations.isBlockedEitherWay(me.id, id))) {
      throw new NotFoundException('USER_NOT_FOUND');
    }
    return {
      ...user,
      isFriend: await this.relations.areFriends(me.id, id),
    };
  }
}
