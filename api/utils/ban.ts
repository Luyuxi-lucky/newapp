import { get } from './sql.js'

// 统一判断账号是否被封禁，登录、接口访问、游戏都走这里
export async function isUserBanned(userId: string): Promise<boolean> {
  if (!userId) return false
  const row = await get<{ banned: number }>('SELECT banned FROM users WHERE id = ?', [userId])
  return !!row && !!row.banned
}
