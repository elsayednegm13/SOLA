import { Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Gender, UserStatus } from '@prisma/client';
import { Namespace, Socket } from 'socket.io';
import { UserJwtPayload } from '../auth/guards/user-jwt.guard';
import { parseAllowedCorsOrigins } from '../common/http/cors.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from './realtime.service';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AuthenticatedSocketData {
  userId?: string;
  gender?: Gender | null;
}

type AuthedSocket = Socket<
  Record<string, (...args: unknown[]) => void>,
  Record<string, (...args: unknown[]) => void>,
  Record<string, never>,
  AuthenticatedSocketData
>;

function extractSocketToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken.trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    const trimmed = headerAuth.slice(7).trim();
    if (trimmed.length > 0) return trimmed;
  }

  return null;
}

@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = parseAllowedCorsOrigins();

      if (allowed.length > 0) {
        callback(null, allowed.includes(origin));
        return;
      }
      callback(null, process.env.NODE_ENV !== 'production');
    },
    credentials: true,
  },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly realtimeService: RealtimeService
  ) {}

  afterInit(server: Namespace): void {
    this.server = server;
    this.realtimeService.setEmitter(server);

    // Authenticate during Socket.IO handshake so unauthorized/Admin JWT clients
    // are rejected cleanly before connect completes and before any events fire.
    server.use(async (socket: AuthedSocket, next) => {
      try {
        const token = extractSocketToken(socket);
        const secret = process.env.JWT_ACCESS_SECRET;

        if (!token || !secret) {
          next(new Error('UNAUTHORIZED'));
          return;
        }

        const payload = await this.jwtService.verifyAsync<UserJwtPayload>(token, { secret });
        if (payload.type !== 'user_access' || payload.role !== 'user' || !payload.sub) {
          next(new Error('UNAUTHORIZED'));
          return;
        }

        const user = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, gender: true, status: true, deletedAt: true },
        });

        if (!user || user.status !== UserStatus.active || user.deletedAt) {
          next(new Error('UNAUTHORIZED'));
          return;
        }

        socket.data.userId = user.id;
        socket.data.gender = user.gender;
        next();
      } catch {
        next(new Error('UNAUTHORIZED'));
      }
    });
  }

  handleConnection(client: AuthedSocket): void {
    const userId = client.data.userId;
    if (!userId) {
      client.disconnect(true);
      return;
    }

    void client.join(`user:${userId}`);
  }

  handleDisconnect(_client: AuthedSocket): void {
    // Socket.IO automatically removes disconnected sockets from all rooms.
  }

  @SubscribeMessage('chat:join')
  async handleChatJoin(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: { conversationId?: string }
  ): Promise<{ ok: boolean; conversationId?: string; error?: string }> {
    const userId = client.data.userId;
    if (!userId) {
      return { ok: false, error: 'UNAUTHORIZED' };
    }

    const conversationId = payload?.conversationId;
    if (!conversationId || !UUID_RE.test(conversationId)) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, maleUserId: true, femaleUserId: true },
    });

    if (!conv || (conv.maleUserId !== userId && conv.femaleUserId !== userId)) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    const block = await this.prisma.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: conv.maleUserId, blockedId: conv.femaleUserId },
          { blockerId: conv.femaleUserId, blockedId: conv.maleUserId },
        ],
      },
      select: { id: true },
    });

    if (block) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    await client.join(`conv:${conversationId}`);
    return { ok: true, conversationId };
  }

  @SubscribeMessage('chat:leave')
  async handleChatLeave(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: { conversationId?: string }
  ): Promise<{ ok: boolean; conversationId?: string }> {
    const conversationId = payload?.conversationId;
    if (conversationId && UUID_RE.test(conversationId)) {
      await client.leave(`conv:${conversationId}`);
    }
    return { ok: true, conversationId };
  }

  @SubscribeMessage('chat:typing')
  handleChatTyping(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: { conversationId?: string; isTyping?: boolean }
  ): { ok: boolean; error?: string } {
    const userId = client.data.userId;
    const conversationId = payload?.conversationId;

    if (!userId || !conversationId || !UUID_RE.test(conversationId)) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    const room = `conv:${conversationId}`;
    if (!client.rooms.has(room)) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    client.to(room).emit('chat:typing', {
      conversationId,
      userId,
      isTyping: Boolean(payload.isTyping),
    });

    return { ok: true };
  }

  onModuleDestroy(): void {
    this.realtimeService.setEmitter(null);
    try {
      this.server?.disconnectSockets(true);
    } catch (err) {
      this.logger.warn(
        `Socket cleanup warning: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}
