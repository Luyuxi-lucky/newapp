import * as sqlite3 from 'sqlite3'
import { join } from 'path'

export function getDbPath(): string {
  return process.env.DB_PATH || join(process.cwd(), 'database.sqlite')
}

function initSchema(database: sqlite3.Database) {
  database.serialize(() => {
    database.run(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        nickname TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    database.run(`
      CREATE TABLE IF NOT EXISTS friend_requests (
        id TEXT PRIMARY KEY,
        requester_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        invite_code TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (requester_id) REFERENCES users(id),
        FOREIGN KEY (target_id) REFERENCES users(id)
      )
    `)

    database.run(`
      CREATE TABLE IF NOT EXISTS friendships (
        id TEXT PRIMARY KEY,
        user1_id TEXT NOT NULL,
        user2_id TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user1_id) REFERENCES users(id),
        FOREIGN KEY (user2_id) REFERENCES users(id),
        UNIQUE(user1_id, user2_id)
      )
    `)

    database.run(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        receiver_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (sender_id) REFERENCES users(id),
        FOREIGN KEY (receiver_id) REFERENCES users(id)
      )
    `)

    database.run(`
      CREATE TABLE IF NOT EXISTS game_scores (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `)

    // 云盘：文件/文件夹元数据（实际内容加密后存到磁盘，路径记录在 path 列）
    database.run(`
      CREATE TABLE IF NOT EXISTS drive_files (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        parent_id TEXT NULL,
        name TEXT NOT NULL,
        path TEXT NOT NULL DEFAULT '',
        type TEXT NOT NULL CHECK(type IN ('file', 'folder')),
        size INTEGER NOT NULL DEFAULT 0,
        md5 TEXT NOT NULL DEFAULT '',
        encryption_key TEXT NOT NULL DEFAULT '',
        iv TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (parent_id) REFERENCES drive_files(id)
      )
    `)

    // 云盘：已上传过的文件指纹，用于判断重复上传（不重复给积分）
    database.run(`
      CREATE TABLE IF NOT EXISTS drive_uploaded_files (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        md5 TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `)

    // 系统配置：管理员密码、AI Key 等，换机器后依旧生效
    database.run(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT ''
      )
    `)

    // 方块大冒险云端存档：每个聊天账号一份
    database.run(`
      CREATE TABLE IF NOT EXISTS game_saves (
        user_id TEXT PRIMARY KEY,
        save_data TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `)

    // 方块大冒险世界聊天
    database.run(`
      CREATE TABLE IF NOT EXISTS game_chat (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `)

    // AI 对话历史：每个用户永久保存与 AI 的往来消息
    database.run(`
      CREATE TABLE IF NOT EXISTS ai_chat_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `)

    ensureUserColumns(database)
  })
}

// 给老库的 users 表补齐云盘需要的列（会员、积分、每日上传计数）
function ensureUserColumns(database: sqlite3.Database) {
  const columns: Array<[string, string]> = [
    ['points', "INTEGER NOT NULL DEFAULT 0"],
    ['member_expires_at', "TEXT NOT NULL DEFAULT ''"],
    ['upload_count_today', "INTEGER NOT NULL DEFAULT 0"],
    ['last_upload_date', "TEXT NOT NULL DEFAULT ''"],
    ['ai_chat_count', "INTEGER NOT NULL DEFAULT 0"],
    ['banned', "INTEGER NOT NULL DEFAULT 0"],
    ['quota_bonus', "INTEGER NOT NULL DEFAULT 0"]
  ]

  database.all("PRAGMA table_info('users')", (err, rows: any[]) => {
    if (err || !rows) return
    const existing = rows.map((r) => r.name)
    columns.forEach(([name, def]) => {
      if (!existing.includes(name)) {
        database.run(`ALTER TABLE users ADD COLUMN ${name} ${def}`)
      }
    })
  })
}

let currentDb: sqlite3.Database

export function openDb() {
  currentDb = new sqlite3.Database(getDbPath())
  initSchema(currentDb)
}

openDb()

// 用 Proxy 转发到当前连接实例：恢复备份时 reconnectDb 替换底层连接后，
// 所有已 import db 的模块调用仍自动指向最新连接，无需逐个修改引用。
const dbProxy = new Proxy(
  {},
  {
    get(_target, prop) {
      const value = (currentDb as any)[prop]
      return typeof value === 'function' ? value.bind(currentDb) : value
    }
  }
) as any as sqlite3.Database

export default dbProxy

export async function closeDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    currentDb.close((err) => (err ? reject(err) : resolve()))
  })
}

export async function reconnectDb(): Promise<void> {
  await closeDb()
  openDb()
}
