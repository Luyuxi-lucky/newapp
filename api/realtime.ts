import type { Server } from 'socket.io'

// 集中管理 Socket.IO 实例与在线用户映射，供鉴权后的 HTTP 流程主动下发实时事件
let io: Server | null = null
const userSockets = new Map<string, string>() // userId -> socketId

export function initRealtime(server: Server) {
  io = server
}

export function bindUserSocket(userId: string, socketId: string) {
  userSockets.set(userId, socketId)
}

export function unbindUserSocket(userId: string) {
  userSockets.delete(userId)
}

// 仅当目标用户在线时下发事件；所有实时消息都由服务端在鉴权后触发，来源可信
export function emitToUser(userId: string, event: string, payload: unknown) {
  if (!io) return
  const socketId = userSockets.get(userId)
  if (socketId) {
    io.to(socketId).emit(event, payload)
  }
}
