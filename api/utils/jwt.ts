import * as jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'chat-app-secret-key-2024'

export function generateToken(userId: string, nickname: string): string {
  return jwt.sign({ userId, nickname }, JWT_SECRET, { expiresIn: '7d' })
}

export function verifyToken(token: string): { userId: string; nickname: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; nickname: string }
    return decoded
  } catch {
    return null
  }
}