import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

export const userRoom = (userId: string) => `user:${userId}`;

/**
 * Point unique d'émission vers les téléphones connectés. Chaque appareil d'un utilisateur
 * rejoint la salle « user:<id> », donc un message arrive sur tous ses appareils.
 * Pour plusieurs serveurs, il suffira d'ajouter l'adaptateur Redis de Socket.IO.
 */
@Injectable()
export class RealtimeService {
  private server?: Server;

  attach(server: Server) {
    this.server = server;
  }

  emitToUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || userIds.length === 0) return;
    this.server.to(userIds.map(userRoom)).emit(event, payload);
  }
}
