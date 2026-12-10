import { Module } from '@nestjs/common';
import { CommunitiesModule } from '../communities/communities.module';
import { FriendsModule } from '../friends/friends.module';
import { SocialModule } from '../social/social.module';
import { ChatGateway } from './chat.gateway';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { StreaksService } from './streaks.service';

@Module({
  imports: [FriendsModule, CommunitiesModule, SocialModule],
  controllers: [ConversationsController],
  providers: [ConversationsService, StreaksService, ChatGateway],
  exports: [ConversationsService],
})
export class ConversationsModule {}
