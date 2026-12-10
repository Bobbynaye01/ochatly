import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { notBlocked, userCardSelect } from './common';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';

class PushSubDto {
  @IsUrl({ protocols: ['https'], require_tld: false })
  @MaxLength(1000)
  endpoint!: string;
  @IsString() @MaxLength(200) p256dh!: string;
  @IsString() @MaxLength(100) auth!: string;
}

class UnsubscribeDto {
  @IsString() @MaxLength(1000) endpoint!: string;
}

class ListQuery {
  @IsOptional() @IsISO8601() before?: string;
}

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
  ) {}

  @Get()
  async list(@CurrentUser() me: AuthUser, @Query() q: ListQuery) {
    const rows = await this.prisma.notification.findMany({
      where: {
        userId: me.id,
        OR: [{ actorId: null }, { actor: notBlocked(me.id) }],
        ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
      },
      include: { actor: { select: userCardSelect } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return {
      items: rows.map((n) => this.notifications.view(n)),
      next: rows.length === 30 ? rows[29].createdAt.toISOString() : null,
    };
  }

  @Get('unread-count')
  async unread(@CurrentUser() me: AuthUser) {
    return {
      count: await this.prisma.notification.count({
        where: { userId: me.id, readAt: null },
      }),
    };
  }

  @Post('read')
  @HttpCode(204)
  async readAll(@CurrentUser() me: AuthUser) {
    await this.prisma.notification.updateMany({
      where: { userId: me.id, readAt: null },
      data: { readAt: new Date() },
    });
  }

  /** Clé publique VAPID : `null` si les notifications push ne sont pas configurées sur ce serveur. */
  @Get('push/key')
  key() {
    return { publicKey: this.push.publicKey };
  }

  @Post('push/subscribe')
  @HttpCode(204)
  async subscribe(@CurrentUser() me: AuthUser, @Body() dto: PushSubDto) {
    await this.push.subscribe(me.id, dto);
  }

  @Delete('push/subscribe')
  @HttpCode(204)
  async unsubscribe(@CurrentUser() me: AuthUser, @Body() dto: UnsubscribeDto) {
    await this.push.unsubscribe(me.id, dto.endpoint);
  }
}
