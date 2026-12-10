import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { ModerationService } from '../social/moderation.service';
import { ReelsService, type ReelTab } from './reels.service';

class NewReelDto {
  @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) mediaKey!: string;
  @IsOptional() @IsString() @MaxLength(2200) caption?: string;
  @IsOptional() @IsString() @MaxLength(80) soundName?: string;
  @IsOptional() @IsUUID() remixOfId?: string;
  @IsOptional() @IsBoolean() allowRemix?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(600) durationSec?: number;
}

class FeedQuery {
  @IsOptional() @IsIn(['foryou', 'following', 'friends']) tab?: ReelTab;
  @IsOptional() @Matches(/^\d{1,4}$/) cursor?: string;
}

class SearchQuery {
  @IsString() @Length(1, 60) q!: string;
}

class ToggleDto {
  @IsBoolean() on!: boolean;
}

class CommentDto {
  @IsString() @Length(1, 500) body!: string;
}

@Controller('reels')
@UseGuards(AuthGuard)
export class ReelsController {
  constructor(
    private readonly reels: ReelsService,
    private readonly moderation: ModerationService,
  ) {}

  @Get()
  feed(@CurrentUser() me: AuthUser, @Query() q: FeedQuery) {
    return this.reels.feed(me.id, q.tab ?? 'foryou', Number(q.cursor ?? 0));
  }

  @Get('search')
  search(@CurrentUser() me: AuthUser, @Query() q: SearchQuery) {
    return this.reels.search(me.id, q.q);
  }

  @Get('saved')
  saved(@CurrentUser() me: AuthUser) {
    return this.reels.saved(me.id);
  }

  @Get('user/:userId')
  byUser(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.reels.byUser(me.id, userId);
  }

  @Post()
  @Throttle({ default: { limit: 15, ttl: 3_600_000 } })
  create(@CurrentUser() me: AuthUser, @Body() dto: NewReelDto) {
    return this.reels.create(me.id, dto);
  }

  @Get(':id')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reels.get(me.id, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.reels.remove(me.id, id, await this.moderation.isAdmin(me.id));
  }

  @Put(':id/like')
  like(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleDto,
  ) {
    return this.reels.like(me.id, id, dto.on);
  }

  @Put(':id/save')
  save(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleDto,
  ) {
    return this.reels.save(me.id, id, dto.on);
  }

  @Post(':id/view')
  @HttpCode(204)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  view(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reels.count(me.id, id, 'view');
  }

  @Post(':id/share')
  @HttpCode(204)
  share(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reels.count(me.id, id, 'share');
  }

  @Get(':id/comments')
  comments(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reels.comments(me.id, id);
  }

  @Post(':id/comments')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  comment(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
  ) {
    return this.reels.comment(me.id, id, dto.body);
  }

  @Delete('comments/:commentId')
  @HttpCode(204)
  async removeComment(
    @CurrentUser() me: AuthUser,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    await this.reels.removeComment(
      me.id,
      commentId,
      await this.moderation.isAdmin(me.id),
    );
  }
}
