import { Request, Response, NextFunction } from 'express'
import { verifyToken } from '../utils/jwt'
import { bearerToken, verifyAdminToken } from '../utils/adminAuth'
import { isUserBanned } from '../utils/ban'

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization

  if (!authHeader) {
    return res.status(401).json({ success: false, message: '未授权访问' })
  }

  const token = authHeader.replace('Bearer ', '')
  const decoded = verifyToken(token)

  if (!decoded) {
    return res.status(401).json({ success: false, message: '无效的token' })
  }

  // 封禁后立即生效：即使手里还有旧 token 也不能继续使用
  if (await isUserBanned(decoded.userId)) {
    return res.status(403).json({ success: false, message: '账号已被封禁' })
  }

  ;(req as any).user = decoded
  next()
}

// 管理员会话校验：只认管理员专用 token（由 /api/admin/login 用密码换取），
// 与聊天账号完全解耦，换机器/换账号都不会失效。
export function adminSessionMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!verifyAdminToken(bearerToken(req.headers.authorization))) {
    return res.status(403).json({ success: false, message: '需要管理员登录' })
  }
  next()
}

// 备份等运维接口的口令：管理员 token 直接放行；
// 同时兼容老的 ADMIN_USER_ID 方式（Electron 客户端自动备份仍可用）。
export function adminAccessMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = bearerToken(req.headers.authorization)
  if (!token) {
    return res.status(401).json({ success: false, message: '未授权访问' })
  }

  if (verifyAdminToken(token)) {
    ;(req as any).isAdminSession = true
    return next()
  }

  const decoded = verifyToken(token)
  const adminId = process.env.ADMIN_USER_ID
  if (decoded && adminId && decoded.userId === adminId) {
    ;(req as any).user = decoded
    return next()
  }

  return res.status(403).json({ success: false, message: '需要管理员权限' })
}

// 资源归属校验：token 对应的用户只能读写自己的数据，防止越权操作他人账号
export function selfGuard(extract: (req: Request) => string | undefined) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authUserId = (req as any).user?.userId
    const targetUserId = extract(req)

    if (!authUserId || !targetUserId || authUserId !== targetUserId) {
      return res.status(403).json({ success: false, message: '无权操作他人的数据' })
    }

    next()
  }
}
