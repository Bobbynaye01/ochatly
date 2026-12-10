import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module';
import { AiController } from './ai.controller';
import { BusinessesController } from './businesses.controller';
import { ConnectController } from './connect.controller';
import { MediaController } from './media.controller';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { OpportunitiesController } from './opportunities.controller';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { ProfilesController } from './profiles.controller';
import { PushService } from './push.service';
import { SearchController } from './search.controller';

/** Ochatly : réseau social (fil, abonnements, opportunités, business, Connect, IA). */
@Module({
  imports: [FriendsModule],
  controllers: [
    PostsController,
    ProfilesController,
    NotificationsController,
    OpportunitiesController,
    BusinessesController,
    ConnectController,
    SearchController,
    AiController,
    MediaController,
    ModerationController,
  ],
  providers: [
    PostsService,
    NotificationsService,
    PushService,
    ModerationService,
  ],
  exports: [NotificationsService, ModerationService, PushService],
})
export class SocialModule {}
