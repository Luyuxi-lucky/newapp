import express from 'express'
import cors from 'cors'
import { Server, Socket } from 'socket.io'
import { createServer } from 'http'
import { join } from 'path'
import { existsSync } from 'fs'
import authRoutes from './routes/auth.js'
import friendsRoutes from './routes/friends.js'
import messagesRoutes from './routes/messages.js'
import gameRoutes from './routes/game.js'
import gameCloudRoutes from './routes/gameCloud.js'
import backupRoutes from './routes/backup.js'
import driveRoutes from './routes/drive.js'
import adminRoutes from './routes/admin.js'
import aiRoutes from './routes/ai.js'
import codeRunRoutes from './routes/coderun.js'
import './database.js'
import { initSettings } from './utils/settings.js'
import { authMiddleware } from './middleware/auth.js'
import { verifyToken } from './utils/jwt.js'
import { initRealtime, bindUserSocket, unbindUserSocket } from './realtime.js'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
})

// 显式配置跨域
app.use(cors({ origin: "*" }))
app.use(express.json({ limit: '10mb' }))

app.use('/api/auth', authRoutes)
app.use('/api/friends', authMiddleware, friendsRoutes)
app.use('/api/messages', authMiddleware, messagesRoutes)
// 方块大冒险云端接口必须排在旧 game 路由前面：它自带 x-game-token 认证，
// 未命中时再落到下面的聊天 JWT 校验路由。
app.use('/api/game', gameCloudRoutes)
app.use('/api/game', authMiddleware, gameRoutes)
app.use('/api/backup', backupRoutes)
app.use('/api/drive', authMiddleware, driveRoutes)
// 管理员接口用独立密码会话（/api/admin/login），与聊天账号无关
app.use('/api/admin', adminRoutes)
app.use('/api/ai', authMiddleware, aiRoutes)
app.use('/api/coderun', authMiddleware, codeRunRoutes)

// 生产环境（Electron）直接由后端托管前端构建产物，避免 file:// 下相对路径接口失效
const clientDist = join(process.env.APP_ROOT || process.cwd(), 'dist')
if (existsSync(clientDist)) {
  app.use(express.static(clientDist))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    res.sendFile(join(clientDist, 'index.html'))
  })
}

const socketUserMap = new Map<string, string>() // socketId -> userId
initRealtime(io)

// 首次启动写入默认管理员密码（之后以数据库里的为准）
initSettings().catch((e) => console.error('初始化系统配置失败:', e))

io.on('connection', (socket: Socket) => {
  // 客户端必须携带有效 token 完成认证，否则断开，杜绝伪造 userId 接收他人消息
  socket.on('authenticate', (token: string) => {
    const decoded = verifyToken(token)
    if (!decoded) {
      socket.emit('unauthorized', { message: '认证失败，请重新登录' })
      socket.disconnect(true)
      return
    }

    const userId = decoded.userId
    bindUserSocket(userId, socket.id)
    socketUserMap.set(socket.id, userId)
    console.log(`User ${userId} connected`)
  })

  // 实时消息/好友通知均由服务端在鉴权通过的 HTTP 流程里主动下发（见各路由），
  // 不再接受客户端自报身份的 send-message / friend-request 等事件，避免伪造来源。
  socket.on('disconnect', () => {
    const userId = socketUserMap.get(socket.id)
    if (userId) {
      unbindUserSocket(userId)
      socketUserMap.delete(socket.id)
      console.log(`User ${userId} disconnected`)
    }
  })
})

const PORT = process.env.PORT || 3001
// 改用对象传参，TS类型不会报错
httpServer.listen({
  port: PORT,
  host: "0.0.0.0"
}, () => {
  console.log(`Server running on port ${PORT}`)
})