import { Injectable } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { userCard, userCardSelect } from './common';
import { PushService } from './push.service';

const TEXTS: Record<NotificationType, string> = {
  FOLLOW: 's’est abonné(e) à toi',
  LIKE: 'a aimé ta publication',
  COMMENT: 'a commenté ta publication',
  REPOST: 'a partagé ta publication',
  MESSAGE: 't’a envoyé un message',
  SYSTEM: '',
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
  ) {}

  /** Crée la notification, la pousse en temps réel et en Web Push. Jamais à soi-même. */
  async notify(input: {
    userId: string;
    actorId: string;
    type: NotificationType;
    postId?: string;
    ref?: string;
  }) {
    if (input.userId === input.actorId) return;
    // Un like retiré puis remis ne crée pas une deuxième notification.
    if (
      input.type === NotificationType.LIKE ||
      input.type === NotificationType.FOLLOW
    ) {
      const dup = await this.prisma.notification.findFirst({
        where: {
          userId: input.userId,
          actorId: input.actorId,
          type: input.type,
          postId: input.postId ?? null,
        },
        select: { id: true },
      });
      if (dup) return;
    }
    const n = await this.prisma.notification.create({
      data: input,
      include: { actor: { select: userCardSelect } },
    });
    const view = this.view(n);
    this.realtime.emitToUsers([input.userId], 'notification:new', view);
    const url =
      input.type === NotificationType.MESSAGE && input.ref
        ? `/chat/${input.ref}`
        : input.postId
          ? `/post/${input.postId}`
          : input.type === NotificationType.FOLLOW
            ? `/u/${input.actorId}`
            : '/notifications';
    this.push.send(input.userId, {
      title: 'Ochatly',
      body: `${n.actor?.displayName ?? 'Quelqu’un'} ${TEXTS[input.type]}`,
      url,
    });
  }

  view(n: {
    id: string;
    type: NotificationType;
    postId: string | null;
    ref: string | null;
    readAt: Date | null;
    createdAt: Date;
    actor: Parameters<typeof userCard>[0] | null;
  }) {
    return {
      id: n.id,
      type: n.type,
      postId: n.postId,
      ref: n.ref,
      read: n.readAt !== null,
      createdAt: n.createdAt,
      actor: n.actor ? userCard(n.actor) : null,
    };
  }
}
