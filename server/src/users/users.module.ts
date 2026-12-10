import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module';
import { UsersController } from './users.controller';

@Module({ imports: [FriendsModule], controllers: [UsersController] })
export class UsersModule {}
