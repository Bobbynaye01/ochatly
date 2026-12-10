import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ChannelKind, ClubRole, ClubVisibility } from '@prisma/client';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { ClubsService } from './clubs.service';

const KEY = /^[a-f0-9]{32}\.[a-z0-9]{2,5}$/;

class CreateClubDto {
  @IsString() @Length(3, 60) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsEnum(ClubVisibility) visibility?: ClubVisibility;
  @IsOptional() @Matches(KEY) logoKey?: string;
  @IsOptional() @Matches(KEY) bannerKey?: string;
}

class UpdateClubDto {
  @IsOptional() @IsString() @Length(3, 60) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsEnum(ClubVisibility) visibility?: ClubVisibility;
  @IsOptional() @Matches(KEY) logoKey?: string;
  @IsOptional() @Matches(KEY) bannerKey?: string;
}

class InviteDto {
  @IsUUID() userId!: string;
}

class RoleDto {
  @IsEnum(ClubRole) role!: ClubRole;
}

class ChannelDto {
  @IsString() @Length(1, 40) name!: string;
  @IsEnum(ChannelKind) kind!: ChannelKind;
}

class EventDto {
  @IsString() @Length(3, 120) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsISO8601() startsAt!: string;
}

class SearchQuery {
  @IsOptional() @IsString() @MaxLength(60) q?: string;
}

@Controller('clubs')
@UseGuards(AuthGuard)
export class ClubsController {
  constructor(private readonly clubs: ClubsService) {}

  @Get('mine')
  mine(@CurrentUser() me: AuthUser) {
    return this.clubs.mine(me.id);
  }

  @Get('discover')
  discover(@CurrentUser() me: AuthUser, @Query() q: SearchQuery) {
    return this.clubs.discover(me.id, q.q?.trim() || undefined);
  }

  @Get('invitations')
  invitations(@CurrentUser() me: AuthUser) {
    return this.clubs.invitations(me.id);
  }

  @Delete('invitations/:id')
  @HttpCode(204)
  decline(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.declineInvite(id, me.id);
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateClubDto) {
    return this.clubs.create(me.id, dto);
  }

  @Get(':id')
  detail(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.detail(id, me.id);
  }

  @Patch(':id')
  update(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClubDto,
  ) {
    return this.clubs.update(id, me.id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.remove(id, me.id);
  }

  @Post(':id/join')
  join(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.join(id, me.id);
  }

  @Post(':id/leave')
  @HttpCode(204)
  leave(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.leave(id, me.id);
  }

  @Post(':id/invites')
  @HttpCode(204)
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  invite(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteDto,
  ) {
    return this.clubs.invite(id, me.id, dto.userId);
  }

  @Get(':id/members')
  members(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clubs.members(id, me.id);
  }

  @Patch(':id/members/:userId')
  @HttpCode(204)
  setRole(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: RoleDto,
  ) {
    return this.clubs.setRole(id, me.id, userId, dto.role);
  }

  @Delete(':id/members/:userId')
  @HttpCode(204)
  kick(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.clubs.kick(id, me.id, userId);
  }

  @Post(':id/channels')
  addChannel(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChannelDto,
  ) {
    return this.clubs.addChannel(id, me.id, dto.name, dto.kind);
  }

  @Delete(':id/channels/:channelId')
  @HttpCode(204)
  removeChannel(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('channelId', ParseUUIDPipe) channelId: string,
  ) {
    return this.clubs.removeChannel(id, me.id, channelId);
  }

  @Post(':id/events')
  addEvent(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EventDto,
  ) {
    return this.clubs.addEvent(id, me.id, dto);
  }

  @Delete(':id/events/:eventId')
  @HttpCode(204)
  removeEvent(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.clubs.removeEvent(id, me.id, eventId);
  }
}
