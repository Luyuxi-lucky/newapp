import { Router, Request, Response, NextFunction } from 'express'
import { all, get, run } from '../utils/sql.js'
import { verifyToken } from '../utils/jwt.js'
import { generateUUID } from '../utils/uuid.js'
import { isUserBanned } from '../utils/ban.js'

// 方块大冒险云服务：直接复用聊天账号体系。
// 游戏客户端用 x-game-token 头携带聊天 JWT，因此这里不做 Authorization 校验，
// 也不挂 authMiddleware（否则游戏内请求会全部 401）。
const router = Router()

const TEAM_STALE_MS = 10000
const SAVE_MAX_BYTES = 5 * 1024 * 1024
const CHAT_MAX = 1000

interface TeamPeer {
  name: string
  x: number
  y: number
  z: number
  health: number
  hunger: number
  lastSeen: number
}

// 组队状态放内存：10 秒无心跳视为离线，重启后自然清空，不需要落库
const teamStore = new Map<string, TeamPeer>()
const onlineUsers = new Map<string, string>() // userId -> nickname

function tokenOf(req: Request): string {
  const header = req.headers['x-game-token']
  if (typeof header === 'string' && header) return header
  // 兼容直接用 Authorization 调试
  const auth = req.headers.authorization
  if (auth) return auth.startsWith('Bearer ') ? auth.slice(7) : auth
  return ''
}

function currentUser(req: Request): { userId: string; nickname: string } | null {
  const decoded = verifyToken(tokenOf(req))
  return decoded ? { userId: decoded.userId, nickname: decoded.nickname } : null
}

function requireGameUser(req: Request, res: Response, next: NextFunction) {
  const user = currentUser(req)
  if (!user) return res.status(401).json({ ok: false, msg: '未登录或会话已过期' })
  isUserBanned(user.userId)
    .then((banned) => {
      if (banned) return res.status(403).json({ ok: false, msg: '账号已被封禁' })
      ;(req as any).gameUser = user
      next()
    })
    .catch(() => res.status(500).json({ ok: false, msg: '服务异常' }))
}

function peersOf(excludeUserId: string) {
  const now = Date.now()
  const peers: any[] = []
  for (const [userId, p] of teamStore) {
    if (userId === excludeUserId) continue
    if (now - p.lastSeen > TEAM_STALE_MS) {
      teamStore.delete(userId)
      continue
    }
    peers.push({ id: userId, name: p.name, x: p.x, y: p.y, z: p.z, health: p.health, hunger: p.hunger })
  }
  return peers
}

// 版本检测（游戏启动时会请求）
router.get('/version', (_req: Request, res: Response) => {
  res.json({ ok: true, version: '1.4.0', versionCode: 140, updateUrl: '/' })
})

// 当前登录用户：游戏靠它实现免登录自动进入
router.get('/auth/me', (req: Request, res: Response) => {
  const user = currentUser(req)
  if (!user) return res.json({ ok: false })
  onlineUsers.set(user.userId, user.nickname)
  res.json({ ok: true, username: user.nickname })
})

router.post('/auth/logout', (req: Request, res: Response) => {
  const user = currentUser(req)
  if (user) {
    onlineUsers.delete(user.userId)
    teamStore.delete(user.userId)
  }
  res.json({ ok: true })
})

// 激活码：聊天账号已认证，这里视为已激活
router.post('/bind', (_req: Request, res: Response) => {
  res.json({ ok: true, token: 'chat-account' })
})

// ===== 云端存档 =====
router.post('/save/save', requireGameUser, async (req: Request, res: Response) => {
  try {
    const user = (req as any).gameUser as { userId: string }
    const saveData = req.body?.saveData
    if (!saveData || typeof saveData !== 'object') {
      return res.status(400).json({ ok: false, msg: '存档数据无效' })
    }

    const json = JSON.stringify(saveData)
    if (Buffer.byteLength(json, 'utf8') > SAVE_MAX_BYTES) {
      return res.status(400).json({ ok: false, msg: '存档过大（上限 5MB）' })
    }

    const now = new Date().toISOString()
    await run(
      `INSERT INTO game_saves (user_id, save_data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET save_data = excluded.save_data, updated_at = excluded.updated_at`,
      [user.userId, json, now]
    )
    res.json({ ok: true, updatedAt: Date.parse(now) })
  } catch (e) {
    console.error('保存游戏存档失败:', e)
    res.status(500).json({ ok: false, msg: '保存失败' })
  }
})

router.get('/save/load', requireGameUser, async (req: Request, res: Response) => {
  try {
    const user = (req as any).gameUser as { userId: string }
    const row = await get<any>('SELECT save_data, updated_at FROM game_saves WHERE user_id = ?', [
      user.userId
    ])
    if (!row) return res.json({ ok: false, empty: true, msg: '暂无云端存档' })

    res.json({ ok: true, saveData: JSON.parse(row.save_data), updatedAt: Date.parse(row.updated_at) })
  } catch (e) {
    console.error('读取游戏存档失败:', e)
    res.status(500).json({ ok: false, msg: '读取失败' })
  }
})

// ===== 世界聊天 =====
router.post('/chat/send', requireGameUser, async (req: Request, res: Response) => {
  try {
    const user = (req as any).gameUser as { userId: string; nickname: string }
    const text = String(req.body?.text ?? '').trim()
    if (!text) return res.status(400).json({ ok: false, msg: '消息不能为空' })
    if (text.length > 200) return res.status(400).json({ ok: false, msg: '消息过长（上限 200 字）' })

    const now = new Date().toISOString()
    await run('INSERT INTO game_chat (id, user_id, name, text, created_at) VALUES (?, ?, ?, ?, ?)', [
      generateUUID(),
      user.userId,
      user.nickname,
      text,
      now
    ])
    // 只保留最近 1000 条
    await run(
      'DELETE FROM game_chat WHERE id NOT IN (SELECT id FROM game_chat ORDER BY created_at DESC LIMIT ?)',
      [CHAT_MAX]
    )
    res.json({ ok: true })
  } catch (e) {
    console.error('发送游戏聊天失败:', e)
    res.status(500).json({ ok: false, msg: '发送失败' })
  }
})

router.get('/chat/history', requireGameUser, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10) || 50, 200)
    const since = parseInt(String(req.query.since ?? '0'), 10) || 0

    const rows = await all<any>(
      'SELECT user_id, name, text, created_at FROM game_chat ORDER BY created_at DESC LIMIT ?',
      [limit]
    )

    const messages = rows
      .map((r) => ({
        user: r.user_id,
        name: r.name,
        text: r.text,
        t: Date.parse(r.created_at)
      }))
      .filter((m) => m.t > since)
      .reverse()

    res.json({ ok: true, messages })
  } catch (e) {
    console.error('读取游戏聊天失败:', e)
    res.status(500).json({ ok: false, msg: '读取失败' })
  }
})

// ===== 组队 / 在线玩家 =====
function upsertTeam(userId: string, nickname: string, body: any) {
  const existing = teamStore.get(userId)
  const peer: TeamPeer = existing || {
    name: nickname,
    x: 50,
    y: 32,
    z: 50,
    health: 20,
    hunger: 20,
    lastSeen: Date.now()
  }
  const num = (v: any, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  peer.x = num(body?.x, peer.x)
  peer.y = num(body?.y, peer.y)
  peer.z = num(body?.z, peer.z)
  peer.health = num(body?.health, peer.health)
  peer.hunger = num(body?.hunger, peer.hunger)
  if (typeof body?.name === 'string' && body.name.trim()) peer.name = body.name.trim().slice(0, 16)
  peer.lastSeen = Date.now()
  teamStore.set(userId, peer)
  return peer
}

router.post('/team/join', requireGameUser, (req: Request, res: Response) => {
  const user = (req as any).gameUser as { userId: string; nickname: string }
  const peer = upsertTeam(user.userId, user.nickname, req.body)
  res.json({ ok: true, name: peer.name, peers: peersOf(user.userId) })
})

router.post('/team/sync', requireGameUser, (req: Request, res: Response) => {
  const user = (req as any).gameUser as { userId: string; nickname: string }
  const peer = upsertTeam(user.userId, user.nickname, req.body)
  res.json({ ok: true, peers: peersOf(user.userId), name: peer.name })
})

router.post('/team/leave', requireGameUser, (req: Request, res: Response) => {
  const user = (req as any).gameUser as { userId: string }
  teamStore.delete(user.userId)
  res.json({ ok: true })
})

router.get('/team/online', requireGameUser, (req: Request, res: Response) => {
  const user = (req as any).gameUser as { userId: string }
  const peers = peersOf(user.userId)
  res.json({ ok: true, peers, onlineCount: peers.length + 1 })
})

export default router
