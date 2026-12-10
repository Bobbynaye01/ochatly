import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { FriendsModule } from '../friends/friends.module';
import { StoriesController } from './stories.controller';
import { StoriesService } from './stories.service';

@Module({
  imports: [FriendsModule, ConversationsModule],
  controllers: [StoriesController],
  providers: [StoriesService],
})
export class StoriesModule {}
