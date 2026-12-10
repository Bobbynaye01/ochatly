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
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsUrl,
  Max,
  Min,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { ModerationService } from './moderation.service';
import {
  POST_KINDS,
  PostsService,
  REACTIONS,
  type Reaction,
} from './posts.service';

class MediaRefDto {
  @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) key!: string;
  @IsIn(['image', 'video']) type!: 'image' | 'video';
}

class CreatePostDto {
  @IsOptional() @IsString() @MaxLength(5000) body?: string;
  @IsOptional() @IsIn(POST_KINDS) kind?: string;
  @IsOptional() @IsString() @MaxLength(140) title?: string;
  @IsOptional()
  @IsString({ each: true })
  @Length(1, 80, { each: true })
  @ArrayMaxSize(6)
  pollOptions?: string[];
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  linkUrl?: string;
  @IsOptional() @IsUUID() clubId?: string;
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MediaRefDto)
  @ArrayMaxSize(10)
  media?: MediaRefDto[];
  @IsOptional() @IsUUID() repostOfId?: string;
}

class CommentDto {
  @IsString() @Length(1, 1000) body!: string;
  @IsOptional() @IsUUID() parentId?: string;
}

class LikeDto {
  @IsBoolean() liked!: boolean;
  @IsOptional() @IsIn(REACTIONS) reaction?: Reaction;
}

class VoteDto {
  @IsInt() @Min(0) @Max(5) option!: number;
}

class SaveDto {
  @IsBoolean() saved!: boolean;
}

class FeedQuery {
  @IsOptional() @IsIn(['foryou', 'following', 'friends', 'recent']) tab?:
    'foryou' | 'following' | 'friends' | 'recent';
  @IsOptional() @IsString() @MaxLength(40) cursor?: string;
}

class CursorQuery {
  @IsOptional() @IsISO8601() before?: string;
}

@Controller()
@UseGuards(AuthGuard)
export class PostsController {
  constructor(
    private readonly posts: PostsService,
    private readonly moderation: ModerationService,
  ) {}

  /** Fil d'actualité. `tab=foryou` (par défaut, classé) ou `following` (chronologique). */
  @Get('feed')
  feed(@CurrentUser() me: AuthUser, @Query() q: FeedQuery) {
    if (q.tab === 'friends' || q.tab === 'recent') {
      return this.posts.chrono(
        me.id,
        q.tab,
        q.cursor && !/^\d+$/.test(q.cursor) ? q.cursor : undefined,
      );
    }
    if (q.tab === 'following') {
      return this.posts.following(
        me.id,
        q.cursor && !/^\d+$/.test(q.cursor) ? q.cursor : undefined,
      );
    }
    const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
    return this.posts.forYou(me.id, offset);
  }

  @Post('posts')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(@CurrentUser() me: AuthUser, @Body() dto: CreatePostDto) {
    return this.posts.create(me.id, dto);
  }

  @Get('posts/:id')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.posts.get(me.id, id);
  }

  @Delete('posts/:id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.posts.remove(me.id, id, await this.moderation.isAdmin(me.id));
  }

  @Put('posts/:id/like')
  like(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LikeDto,
  ) {
    return this.posts.like(me.id, id, dto.liked, dto.reaction ?? 'like');
  }

  @Put('posts/:id/vote')
  vote(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoteDto,
  ) {
    return this.posts.vote(me.id, id, dto.option);
  }

  @Put('posts/:id/save')
  save(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDto,
  ) {
    return this.posts.save(me.id, id, dto.saved);
  }

  @Get('saved/posts')
  saved(@CurrentUser() me: AuthUser) {
    return this.posts.saved(me.id);
  }

  @Get('clubs/:id/posts')
  byClub(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CursorQuery,
  ) {
    return this.posts.byClub(me.id, id, q.before);
  }

  @Put('comments/:id/like')
  likeComment(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LikeDto,
  ) {
    return this.posts.likeComment(me.id, id, dto.liked);
  }

  @Get('posts/:id/comments')
  comments(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.posts.comments(me.id, id);
  }

  @Post('posts/:id/comments')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  comment(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
  ) {
    return this.posts.comment(me.id, id, dto.body, dto.parentId);
  }

  @Delete('comments/:id')
  @HttpCode(204)
  async removeComment(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.posts.removeComment(
      me.id,
      id,
      await this.moderation.isAdmin(me.id),
    );
  }

  @Get('profiles/:id/posts')
  byAuthor(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CursorQuery,
  ) {
    return this.posts.byAuthor(me.id, id, q.before);
  }
}
