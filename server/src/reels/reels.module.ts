import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module';
import { SocialModule } from '../social/social.module';
import { ReelsController } from './reels.controller';
import { ReelsService } from './reels.service';

@Module({
  imports: [FriendsModule, SocialModule],
  controllers: [ReelsController],
  providers: [ReelsService],
})
export class ReelsModule {}
