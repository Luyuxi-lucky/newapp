import * as bcrypt from 'bcrypt'
import { all, get, run } from './sql.js'

// 系统配置存数据库，避免再用环境变量（换机器后失效）
export const ADMIN_PASSWORD_KEY = 'admin_password_hash'
export const AI_API_KEY = 'ai_api_key'

// 首次启动时写入默认管理员密码，之后以数据库中的值为准
export async function initSettings(): Promise<void> {
  const row = await get<any>('SELECT value FROM settings WHERE key = ?', [ADMIN_PASSWORD_KEY])
  if (!row) {
    const hash = bcrypt.hashSync('lucky150422', 10)
    await run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
      ADMIN_PASSWORD_KEY,
      hash
    ])
  }
}

export async function getSetting(key: string): Promise<string> {
  const row = await get<any>('SELECT value FROM settings WHERE key = ?', [key])
  return row ? String(row.value ?? '') : ''
}

export async function setSetting(key: string, value: string): Promise<void> {
  await run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value])
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await all<any>('SELECT key, value FROM settings')
  const out: Record<string, string> = {}
  rows.forEach((r) => {
    out[r.key] = String(r.value ?? '')
  })
  return out
}

// AI Key 优先用管理员页面里配置的，其次回退到环境变量
export async function getAiApiKey(): Promise<string> {
  const stored = await getSetting(AI_API_KEY)
  return stored || process.env.ZHIPU_API_KEY || ''
}
