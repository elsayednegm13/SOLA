import { Injectable } from '@nestjs/common';
import { Namespace } from 'socket.io';

type SocketEmitter = Pick<Namespace, 'to'>;

@Injectable()
export class RealtimeService {
  private emitter: SocketEmitter | null = null;

  setEmitter(emitter: SocketEmitter | null): void {
    this.emitter = emitter;
  }

  emitToConversation(conversationId: string, event: string, payload: unknown): void {
    if (!this.emitter) return;
    this.emitter.to(`conv:${conversationId}`).emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    if (!this.emitter) return;
    this.emitter.to(`user:${userId}`).emit(event, payload);
  }

  /**
   * Emits an event to multiple rooms in a single Socket.IO call so clients
   * present in overlapping rooms receive the event exactly once.
   */
  emitToRooms(rooms: string[], event: string, payload: unknown): void {
    if (!this.emitter || rooms.length === 0) return;
    this.emitter.to(rooms).emit(event, payload);
  }
}
