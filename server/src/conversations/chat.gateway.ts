import { Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WsException,
} from '@nestjs/websockets';
import { IsBoolean, IsUUID } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';
import { RealtimeService, userRoom } from '../realtime/realtime.service';
import { ConversationsService } from './conversations.service';
import { SendMessageDto } from './dto';

class WsSendDto extends SendMessageDto {
  @IsUUID() conversationId!: string;
}

class WsTypingDto {
  @IsUUID() conversationId!: string;
  @IsBoolean() typing!: boolean;
}

type AuthedSocket = Socket<any, any, any, { userId: string }>;

/**
 * Connexion temps réel. Le téléphone se connecte avec `auth: { token }`.
 * Événements reçus du serveur : message:new, message:updated, receipt, typing.
 */
@WebSocketGateway({ cors: { origin: true } })
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    exceptionFactory: () => new WsException('INVALID_PAYLOAD'),
  }),
)
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly auth: AuthService,
    private readonly realtime: RealtimeService,
    private readonly conversations: ConversationsService,
  ) {}

  afterInit(server: Server) {
    this.realtime.attach(server);
  }

  async handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: unknown })?.token;
    try {
      if (typeof token !== 'string') throw new Error('missing token');
      const user = await this.auth.authenticate(token);
      (client as AuthedSocket).data.userId = user.id;
      await client.join(userRoom(user.id));
      client.emit('ready', { userId: user.id });
    } catch {
      client.emit('error', { message: 'UNAUTHORIZED' });
      client.disconnect(true);
    }
  }

  /** Envoi par le socket, avec accusé : le téléphone reçoit le message et son numéro d'ordre. */
  @SubscribeMessage('message:send')
  async send(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: WsSendDto,
  ) {
    const { conversationId, ...body } = dto;
    try {
      return {
        ok: true,
        ...(await this.conversations.send(
          conversationId,
          client.data.userId,
          body,
        )),
      };
    } catch (e) {
      this.logger.debug(`message:send refusé : ${(e as Error).message}`);
      return { ok: false, error: (e as Error).message };
    }
  }

  @SubscribeMessage('typing')
  async typing(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() dto: WsTypingDto,
  ) {
    const me = client.data.userId;
    try {
      await this.conversations.getForMember(dto.conversationId, me);
    } catch {
      return { ok: false, error: 'CONVERSATION_NOT_FOUND' };
    }
    const others = (
      await this.conversations.memberIds(dto.conversationId)
    ).filter((id) => id !== me);
    this.realtime.emitToUsers(others, 'typing', {
      conversationId: dto.conversationId,
      userId: me,
      typing: dto.typing,
    });
    return { ok: true };
  }
}
