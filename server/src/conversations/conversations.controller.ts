import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { ConversationsService } from './conversations.service';
import {
  CursorDto,
  DirectDto,
  GroupDto,
  ListMessagesQuery,
  ReactDto,
  SendMessageDto,
} from './dto';

@Controller()
@UseGuards(AuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get('conversations')
  list(@CurrentUser() me: AuthUser) {
    return this.conversations.list(me.id);
  }

  @Post('conversations/direct')
  @HttpCode(200)
  direct(@CurrentUser() me: AuthUser, @Body() dto: DirectDto) {
    return this.conversations.openDirect(me.id, dto.userId);
  }

  @Post('conversations/group')
  group(@CurrentUser() me: AuthUser, @Body() dto: GroupDto) {
    return this.conversations.createGroup(me.id, dto);
  }

  @Get('conversations/:id')
  detail(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.detail(id, me.id);
  }

  @Get('conversations/:id/messages')
  messages(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListMessagesQuery,
  ) {
    return this.conversations.listMessages(id, me.id, q);
  }

  @Post('conversations/:id/messages')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  send(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.conversations.send(id, me.id, dto);
  }

  @Post('conversations/:id/read')
  @HttpCode(200)
  read(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CursorDto,
  ) {
    return this.conversations.updateCursor(id, me.id, 'read', dto.seq);
  }

  @Post('conversations/:id/delivered')
  @HttpCode(200)
  delivered(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CursorDto,
  ) {
    return this.conversations.updateCursor(id, me.id, 'delivered', dto.seq);
  }

  @Post('messages/:id/pin')
  @HttpCode(200)
  pin(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.setPinned(id, me.id, true);
  }

  @Delete('messages/:id/pin')
  unpin(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.setPinned(id, me.id, false);
  }

  @Post('messages/:id/reaction')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  react(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReactDto,
  ) {
    return this.conversations.react(id, me.id, dto.emoji ?? null);
  }

  @Delete('messages/:id')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.conversations.deleteMessage(id, me.id);
  }
}
