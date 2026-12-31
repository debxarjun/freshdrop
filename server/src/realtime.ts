import type { Server } from 'socket.io';

let socketServer: Server | null = null;

export function setSocketServer(server: Server) {
  socketServer = server;
}

export function emitUser(userId: string, event: string, payload: unknown) {
  socketServer?.to(`user:${userId}`).emit(event, payload);
}

export function emitOrder(orderId: string, event: string, payload: unknown) {
  socketServer?.to(`order:${orderId}`).emit(event, payload);
}

export function emitAdmins(event: string, payload: unknown) {
  socketServer?.to('role:ADMIN').emit(event, payload);
}
