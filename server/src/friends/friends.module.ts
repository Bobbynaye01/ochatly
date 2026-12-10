import { Module } from '@nestjs/common';
import { FriendsController } from './friends.controller';
import { RelationsService } from './relations.service';

@Module({
  controllers: [FriendsController],
  providers: [RelationsService],
  exports: [RelationsService],
})
export class FriendsModule {}
