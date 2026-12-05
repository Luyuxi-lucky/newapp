import * as sqlite3 from 'sqlite3'
import { tmpdir } from 'os'
import { basename, join } from 'path'
import {
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  statSync
} from 'fs'
import { gunzipSync, gzipSync } from 'zlib'
import db, { getDbPath, closeDb, openDb } from '../database.js'
import { getDriveFilesDir } from './drive.js'
import { createTar, extractTar } from './tar.js'

const SQLITE_MAGIC = Buffer.from('SQLite format 3\0')
const GZIP_MAGIC = Buffer.from([0x1f, 0x8b])

// 标记上传的备份文件无效（客户端错误，路由应返回 400 而非 500）
export class InvalidBackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidBackupError'
  }
}

function tempPath(suffix: string): string {
  return join(
    tmpdir(),
    `chat-backup-${Date.now()}-${Math.random().toString(36).slice(2)}${suffix}`
  )
}

function runPragma(sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    ;(db as any).run(sql, (err: Error | null) => (err ? reject(err) : resolve()))
  })
}

// 导出一致性快照：先 checkpoint 把 WAL 合并进主库文件，再拷贝主文件
function snapshotDatabaseFile(): Buffer {
  const target = tempPath('.sqlite')
  copyFileSync(getDbPath(), target)
  try {
    return readFileSync(target)
  } finally {
    if (existsSync(target)) unlinkSync(target)
  }
}

// 备份 = 数据库 + 云盘文件，打成一个 tar.gz。
// 云盘文件也落在服务器磁盘上，跟聊天记录一样需要定时同步到本地。
export async function createBackupArchive(): Promise<Buffer> {
  await runPragma('PRAGMA wal_checkpoint(TRUNCATE)')

  const entries = [{ name: 'database.sqlite', data: snapshotDatabaseFile() }]

  const driveDir = getDriveFilesDir()
  for (const name of readdirSync(driveDir)) {
    const full = join(driveDir, name)
    const stat = statSync(full)
    if (!stat.isFile()) continue
    entries.push({ name: `drive-files/${name}`, data: readFileSync(full) })
  }

  return gzipSync(createTar(entries))
}

export function isSqliteBuffer(buf: Buffer): boolean {
  return !!buf && buf.length >= 16 && buf.subarray(0, 16).equals(SQLITE_MAGIC)
}

function isGzipBuffer(buf: Buffer): boolean {
  return !!buf && buf.length >= 2 && buf.subarray(0, 2).equals(GZIP_MAGIC)
}

// 打开文件做一次完整性校验，确认是完整可用的 SQLite 库（防止截断/损坏文件打崩进程）
function verifySqliteFile(file: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const conn = new sqlite3.Database(file, sqlite3.OPEN_READONLY, (openErr) => {
      if (openErr) {
        reject(new InvalidBackupError('无法打开文件：' + openErr.message))
        return
      }
      conn.get('PRAGMA quick_check', (err, row: any) => {
        conn.close(() => {
          if (err) reject(new InvalidBackupError('SQLite 文件完整性校验失败：' + err.message))
          else if (!row || row.quick_check !== 'ok') reject(new InvalidBackupError('SQLite 文件完整性校验失败'))
          else resolve()
        })
      })
    })
  })
}

// 用备份覆盖当前数据：支持新的 tar.gz（数据库+云盘）和旧的裸 .sqlite 文件
export async function restoreDatabaseFromBuffer(buf: Buffer): Promise<void> {
  let dbBuffer: Buffer
  let driveEntries: Array<{ name: string; data: Buffer }> = []

  if (isGzipBuffer(buf)) {
    let entries
    try {
      entries = extractTar(gunzipSync(buf))
    } catch (e) {
      throw new InvalidBackupError('备份包解析失败：' + (e as Error).message)
    }
    const dbEntry = entries.find((e) => e.name === 'database.sqlite')
    if (!dbEntry) throw new InvalidBackupError('备份包中缺少数据库文件')
    dbBuffer = dbEntry.data
    driveEntries = entries.filter((e) => e.name.startsWith('drive-files/'))
  } else if (isSqliteBuffer(buf)) {
    dbBuffer = buf
  } else {
    throw new InvalidBackupError('文件不是有效的备份包或 SQLite 数据库')
  }

  const tmp = tempPath('.sqlite.tmp')
  writeFileSync(tmp, dbBuffer)

  try {
    // 恢复前校验文件完整可用，校验不通过则不触碰原库
    await verifySqliteFile(tmp)
    await closeDb() // 释放对数据库文件的句柄
    copyFileSync(tmp, getDbPath())

    // 云盘文件：先清空再按备份包还原，保证两边一致
    if (driveEntries.length || isGzipBuffer(buf)) {
      const driveDir = getDriveFilesDir()
      for (const name of readdirSync(driveDir)) {
        const full = join(driveDir, name)
        if (existsSync(full)) unlinkSync(full)
      }
      if (!existsSync(driveDir)) mkdirSync(driveDir, { recursive: true })
      for (const entry of driveEntries) {
        const safeName = basename(entry.name)
        writeFileSync(join(driveDir, safeName), entry.data)
      }
    }

    openDb() // 重新连接并加载恢复后的库
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}
