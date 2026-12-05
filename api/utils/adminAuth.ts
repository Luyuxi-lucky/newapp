import * as jwt from 'jsonwebtoken'

// 管理员会话与普通用户会话完全分离：
// 普通 token 里带 userId/nickname，管理员 token 里只带 role=admin，
// 因此拿聊天账号的 token 永远无法冒充管理员。
const JWT_SECRET = process.env.JWT_SECRET || 'chat-app-secret-key-2024'

interface AdminPayload {
  role: 'admin'
}

export function generateAdminToken(): string {
  return jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '7d' })
}

export function verifyAdminToken(token: string): boolean {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AdminPayload
    return !!decoded && decoded.role === 'admin'
  } catch {
    return false
  }
}

export function bearerToken(header?: string): string {
  if (!header) return ''
  return header.startsWith('Bearer ') ? header.slice(7) : header
}
