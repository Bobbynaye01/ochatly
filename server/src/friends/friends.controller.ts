import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { RelationsService } from './relations.service';

@Controller()
@UseGuards(AuthGuard)
export class FriendsController {
  constructor(private readonly relations: RelationsService) {}

  @Get('friends')
  list(@CurrentUser() me: AuthUser) {
    return this.relations.listFriends(me.id);
  }

  @Get('friends/requests')
  requests(@CurrentUser() me: AuthUser) {
    return this.relations.listRequests(me.id);
  }

  @Post('friends/:userId')
  request(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.relations.sendRequest(me.id, userId);
  }

  @Post('friends/requests/:id/accept')
  @HttpCode(200)
  accept(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.relations.acceptRequest(me.id, id);
  }

  @Delete('friends/:userId')
  @HttpCode(204)
  async remove(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    await this.relations.removeRelation(me.id, userId);
  }

  @Get('blocks')
  blocked(@CurrentUser() me: AuthUser) {
    return this.relations.listBlocked(me.id);
  }

  @Post('blocks/:userId')
  @HttpCode(204)
  async block(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    await this.relations.block(me.id, userId);
  }

  @Delete('blocks/:userId')
  @HttpCode(204)
  async unblock(
    @CurrentUser() me: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    await this.relations.unblock(me.id, userId);
  }
}
