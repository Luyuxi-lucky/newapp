import * as crypto from 'crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  writeSync,
  closeSync,
  statSync
} from 'fs'
import { dirname, extname, join } from 'path'
import { getDbPath } from '../database.js'
import { get, all, run } from './sql.js'

// 云盘数据跟聊天记录放在同一个目录（数据库同级），备份时一起打包
export function getDriveFilesDir(): string {
  const dir = join(dirname(getDbPath()), 'drive-files')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function getDriveTempDir(): string {
  const dir = join(dirname(getDbPath()), 'drive-tmp')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

// 普通用户 1G，会员（VIP）10G
export const QUOTA_FREE = 1024 * 1024 * 1024
export const QUOTA_VIP = 10 * 1024 * 1024 * 1024

// 每日上传次数：普通 3 次，会员 45 次
export const DAILY_FREE = 3
export const DAILY_VIP = 45

export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function generateIV(): string {
  return crypto.randomBytes(12).toString('hex')
}

// AES-256-GCM：加密后把 16 字节认证标签拼在末尾
export function encryptBuffer(data: Buffer, key: string, iv: string): Buffer {
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'))
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  return Buffer.concat([encrypted, cipher.getAuthTag()])
}

export function decryptBuffer(data: Buffer, key: string, iv: string): Buffer {
  const authTag = data.subarray(data.length - 16)
  const encrypted = data.subarray(0, data.length - 16)
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'))
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()])
}

// 流式加密落盘，避免大文件整体读进内存
export function encryptFileTo(srcPath: string, destPath: string, key: string, iv: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'))
    const out = createWriteStream(destPath)
    const input = createReadStream(srcPath)
    input.on('error', reject)
    out.on('error', reject)
    cipher.on('error', reject)
    out.on('finish', () => {
      // 认证标签在流结束后才可用，追加到文件末尾
      const fd = openSync(destPath, 'a')
      writeSync(fd, cipher.getAuthTag())
      closeSync(fd)
      resolve()
    })
    input.pipe(cipher).pipe(out)
  })
}

// 流式解密：认证标签在文件末尾，先读出来再解密前面的内容
export function createDecryptStream(filePath: string, key: string, iv: string) {
  const size = statSync(filePath).size
  const fd = openSync(filePath, 'r')
  const tag = Buffer.alloc(16)
  readSync(fd, tag, 0, 16, size - 16)
  closeSync(fd)

  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'))
  decipher.setAuthTag(tag)
  return createReadStream(filePath, { start: 0, end: size - 17 }).pipe(decipher)
}

export function md5File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('md5')
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
    stream.on('error', reject)
  })
}

export function md5Text(text: string): string {
  return crypto.createHash('md5').update(text).digest('hex')
}

// 用户是否会员（VIP）：member_expires_at 未过期即算
export async function isMember(userId: string): Promise<boolean> {
  const row = await get<{ member_expires_at: string }>(
    'SELECT member_expires_at FROM users WHERE id = ?',
    [userId]
  )
  if (!row || !row.member_expires_at) return false
  return new Date(row.member_expires_at).getTime() > Date.now()
}

export async function getQuota(userId: string) {
  const vip = await isMember(userId)
  const row = await get<{ used: number }>(
    "SELECT COALESCE(SUM(size), 0) AS used FROM drive_files WHERE user_id = ? AND type = 'file'",
    [userId]
  )
  const used = row?.used || 0

  // 基础配额（普通 1G / VIP 10G）+ 积分兑换的额外空间
  const userRow = await get<{ quota_bonus: number; points: number }>(
    'SELECT COALESCE(quota_bonus, 0) AS quota_bonus, COALESCE(points, 0) AS points FROM users WHERE id = ?',
    [userId]
  )
  const bonus = userRow?.quota_bonus || 0
  const total = (vip ? QUOTA_VIP : QUOTA_FREE) + bonus
  return { used, total, bonus, points: userRow?.points || 0, vip, remaining: Math.max(0, total - used) }
}

// 积分兑换空间：100 积分换 500MB，可反复兑换
export const REDEEM_POINTS = 100
export const REDEEM_BYTES = 500 * 1024 * 1024

export async function redeemQuota(userId: string) {
  const row = await get<{ points: number }>(
    'SELECT COALESCE(points, 0) AS points FROM users WHERE id = ?',
    [userId]
  )
  if (!row) return { success: false, message: '用户不存在' }
  if ((row.points || 0) < REDEEM_POINTS) {
    return {
      success: false,
      message: `积分不足，兑换 500MB 需要 ${REDEEM_POINTS} 积分（当前 ${row.points || 0}）`
    }
  }

  // 用条件更新防止并发重复扣分
  const result = await run(
    'UPDATE users SET points = points - ?, quota_bonus = COALESCE(quota_bonus, 0) + ? WHERE id = ? AND COALESCE(points, 0) >= ?',
    [REDEEM_POINTS, REDEEM_BYTES, userId, REDEEM_POINTS]
  )
  if (!result || !result.changes) {
    return { success: false, message: '积分不足，兑换失败' }
  }

  return { success: true, message: '兑换成功，云盘空间 +500MB', quota: await getQuota(userId) }
}

// 每日上传次数校验（与旧版一致：普通 3 次，会员 45 次）
export async function canUploadToday(userId: string) {
  const row = await get<any>(
    'SELECT member_expires_at, upload_count_today, last_upload_date FROM users WHERE id = ?',
    [userId]
  )
  if (!row) return { allowed: false, maxPerDay: 0, todayCount: 0, message: '用户不存在' }

  const today = new Date().toISOString().split('T')[0]
  const lastDay = (row.last_upload_date || '').split('T')[0]
  const todayCount = lastDay === today ? row.upload_count_today || 0 : 0
  const vip = row.member_expires_at ? new Date(row.member_expires_at).getTime() > Date.now() : false
  const maxPerDay = vip ? DAILY_VIP : DAILY_FREE

  if (todayCount >= maxPerDay) {
    return {
      allowed: false,
      maxPerDay,
      todayCount,
      message: vip ? `今日上传次数已达上限(${DAILY_VIP}次)` : `今日上传次数已达上限(${DAILY_FREE}次，开通会员可上传${DAILY_VIP}次)`
    }
  }
  return { allowed: true, maxPerDay, todayCount, message: '' }
}

export async function incrementUploadCount(userId: string): Promise<void> {
  const now = new Date().toISOString()
  const today = now.split('T')[0]
  const row = await get<any>('SELECT upload_count_today, last_upload_date FROM users WHERE id = ?', [userId])
  const lastDay = (row?.last_upload_date || '').split('T')[0]
  const next = lastDay === today ? (row?.upload_count_today || 0) + 1 : 1
  await run('UPDATE users SET upload_count_today = ?, last_upload_date = ? WHERE id = ?', [next, now, userId])
}

// 积分规则沿用旧版：基础上传 50 分，按体积额外加成
export function calculatePointsForFile(size: number): number {
  let points = 50
  if (size > 1024 * 1024) points += Math.floor(size / (1024 * 1024)) * 10
  else if (size > 1024) points += Math.floor(size / 1024)
  return points
}

export async function recordUploadedFile(userId: string, md5: string): Promise<void> {
  await run('INSERT INTO drive_uploaded_files (id, user_id, md5, created_at) VALUES (?, ?, ?, ?)', [
    crypto.randomUUID(),
    userId,
    md5,
    new Date().toISOString()
  ])
}

export async function isDuplicateUpload(userId: string, md5: string): Promise<boolean> {
  const row = await get('SELECT id FROM drive_uploaded_files WHERE user_id = ? AND md5 = ?', [userId, md5])
  return !!row
}

export async function addPoints(userId: string, points: number): Promise<void> {
  await run('UPDATE users SET points = points + ? WHERE id = ?', [points, userId])
}

// 递归收集某个文件夹下的所有文件记录（删除文件夹时用）
export async function collectDescendantFiles(userId: string, folderId: string): Promise<any[]> {
  const result: any[] = []
  const queue = [folderId]
  while (queue.length) {
    const current = queue.shift() as string
    const children = await all<any>(
      'SELECT id, type, path FROM drive_files WHERE user_id = ? AND parent_id = ?',
      [userId, current]
    )
    for (const child of children) {
      if (child.type === 'folder') queue.push(child.id)
      else result.push(child)
    }
  }
  return result
}

export function mimeTypeOf(fileName: string): string {
  const map: Record<string, string> = {
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.ts': 'text/plain; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.ogg': 'video/ogg',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.flac': 'audio/flac',
    '.aac': 'audio/aac',
    '.pdf': 'application/pdf'
  }
  return map[extname(fileName).toLowerCase()] || 'application/octet-stream'
}
