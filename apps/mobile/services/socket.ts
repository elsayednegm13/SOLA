import { io, type Socket } from 'socket.io-client';
import { getWsOrigin } from './env';

let socketInstance: Socket | null = null;

export function connectSolaSocket(accessToken: string): Socket {
  if (socketInstance) {
    socketInstance.auth = { token: accessToken };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(`${getWsOrigin()}/ws`, {
    transports: ['websocket'],
    auth: { token: accessToken },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    autoConnect: true,
  });

  return socketInstance;
}

export function getSolaSocket(): Socket | null {
  return socketInstance;
}

export function disconnectSolaSocket(): void {
  if (!socketInstance) return;
  socketInstance.removeAllListeners();
  socketInstance.disconnect();
  socketInstance = null;
}
