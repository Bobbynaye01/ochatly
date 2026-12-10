import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { NewStoryDto, StoryReactionDto, StoryReplyDto } from './dto';
import { StoriesService } from './stories.service';

@Controller('stories')
@UseGuards(AuthGuard)
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get()
  feed(@CurrentUser() me: AuthUser) {
    return this.stories.feed(me.id);
  }

  @Get('discover')
  discover(@CurrentUser() me: AuthUser) {
    return this.stories.discover(me.id);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  create(@CurrentUser() me: AuthUser, @Body() dto: NewStoryDto) {
    return this.stories.create(me.id, dto);
  }

  @Post(':id/view')
  @HttpCode(204)
  async view(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.stories.markSeen(id, me.id);
  }

  @Post(':id/reaction')
  @HttpCode(204)
  async react(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StoryReactionDto,
  ) {
    await this.stories.react(id, me.id, dto.emoji);
  }

  @Post(':id/reply')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reply(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StoryReplyDto,
  ) {
    return this.stories.reply(id, me.id, dto.text);
  }

  @Get(':id/viewers')
  viewers(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.stories.viewers(id, me.id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.stories.remove(id, me.id);
  }
}
