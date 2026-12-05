import { Router, Request, Response } from 'express'
import * as bcrypt from 'bcrypt'
import { all, get, run } from '../utils/sql.js'
import { generateAdminToken } from '../utils/adminAuth.js'
import {
  ADMIN_PASSWORD_KEY,
  AI_API_KEY,
  getSetting,
  setSetting
} from '../utils/settings.js'
import { adminSessionMiddleware } from '../middleware/auth.js'

const router = Router()

// ===== 登录（唯一不需要管理员会话的接口）=====
router.post('/login', async (req: Request, res: Response) => {
  try {
    const password = String(req.body?.password ?? '')
    if (!password) {
      return res.status(400).json({ success: false, message: '请输入管理员密码' })
    }

    const hash = await getSetting(ADMIN_PASSWORD_KEY)
    if (!hash || !bcrypt.compareSync(password, hash)) {
      return res.status(401).json({ success: false, message: '密码错误' })
    }

    res.json({ success: true, token: generateAdminToken() })
  } catch (e) {
    console.error('管理员登录失败:', e)
    res.status(500).json({ success: false, message: '登录失败' })
  }
})

// 以下全部需要管理员会话
router.use(adminSessionMiddleware)

// ===== 用户管理 =====
router.get('/users', async (_req: Request, res: Response) => {
  try {
    const rows = await all<any>(
      `SELECT id, nickname, created_at, points, member_expires_at, upload_count_today, ai_chat_count, banned
       FROM users ORDER BY created_at DESC`
    )
    const now = Date.now()
    res.json({
      success: true,
      users: rows.map((u) => ({
        id: u.id,
        nickname: u.nickname,
        createdAt: u.created_at,
        points: u.points || 0,
        memberExpiresAt: u.member_expires_at || '',
        isVip: !!u.member_expires_at && new Date(u.member_expires_at).getTime() > now,
        uploadCountToday: u.upload_count_today || 0,
        aiChatCount: u.ai_chat_count || 0,
        banned: !!u.banned
      }))
    })
  } catch (e) {
    console.error('获取用户列表失败:', e)
    res.status(500).json({ success: false, message: '获取用户列表失败' })
  }
})

router.post('/users/:id/vip', async (req: Request, res: Response) => {
  try {
    const userId = req.params.id
    const days = parseInt(String(req.body.days ?? '30'), 10)
    if (!Number.isFinite(days) || days <= 0) {
      return res.status(400).json({ success: false, message: '天数必须大于 0' })
    }

    const user = await get<any>('SELECT member_expires_at FROM users WHERE id = ?', [userId])
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' })

    const current = user.member_expires_at ? new Date(user.member_expires_at).getTime() : 0
    const base = current > Date.now() ? current : Date.now()
    const next = new Date(base + days * 24 * 60 * 60 * 1000).toISOString()

    await run('UPDATE users SET member_expires_at = ? WHERE id = ?', [next, userId])
    res.json({ success: true, message: 'VIP 已设置', memberExpiresAt: next })
  } catch (e) {
    console.error('设置 VIP 失败:', e)
    res.status(500).json({ success: false, message: '设置 VIP 失败' })
  }
})

router.post('/users/:id/vip/revoke', async (req: Request, res: Response) => {
  try {
    const user = await get('SELECT id FROM users WHERE id = ?', [req.params.id])
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' })
    await run("UPDATE users SET member_expires_at = '' WHERE id = ?", [req.params.id])
    res.json({ success: true, message: '已取消 VIP' })
  } catch (e) {
    console.error('取消 VIP 失败:', e)
    res.status(500).json({ success: false, message: '取消 VIP 失败' })
  }
})

// ===== 封禁 / 解封账号 =====
router.post('/users/:id/ban', async (req: Request, res: Response) => {
  try {
    const user = await get('SELECT id FROM users WHERE id = ?', [req.params.id])
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' })

    await run('UPDATE users SET banned = 1 WHERE id = ?', [req.params.id])
    // 封禁后清除其云端会话标记（游戏在线状态等内存态在下次请求时自然失效）
    res.json({ success: true, message: '账号已封禁' })
  } catch (e) {
    console.error('封禁账号失败:', e)
    res.status(500).json({ success: false, message: '封禁失败' })
  }
})

router.post('/users/:id/unban', async (req: Request, res: Response) => {
  try {
    const user = await get('SELECT id FROM users WHERE id = ?', [req.params.id])
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' })

    await run('UPDATE users SET banned = 0 WHERE id = ?', [req.params.id])
    res.json({ success: true, message: '账号已解封' })
  } catch (e) {
    console.error('解封账号失败:', e)
    res.status(500).json({ success: false, message: '解封失败' })
  }
})

router.post('/users/:id/points', async (req: Request, res: Response) => {
  try {
    const delta = parseInt(String(req.body.delta ?? '0'), 10)
    if (!Number.isFinite(delta)) {
      return res.status(400).json({ success: false, message: '积分变动值不合法' })
    }
    const user = await get<any>('SELECT points FROM users WHERE id = ?', [req.params.id])
    if (!user) return res.status(404).json({ success: false, message: '用户不存在' })

    const next = Math.max(0, (user.points || 0) + delta)
    await run('UPDATE users SET points = ? WHERE id = ?', [next, req.params.id])
    res.json({ success: true, message: '积分已更新', points: next })
  } catch (e) {
    console.error('调整积分失败:', e)
    res.status(500).json({ success: false, message: '调整积分失败' })
  }
})

// ===== AI 配置 =====
router.get('/settings', async (_req: Request, res: Response) => {
  try {
    const stored = await getSetting(AI_API_KEY)
    const envKey = process.env.ZHIPU_API_KEY || ''
    const key = stored || envKey

    const mask = (k: string) =>
      !k ? '' : k.length <= 8 ? '••••' : `${k.slice(0, 4)}…${k.slice(-4)}`

    res.json({
      success: true,
      ai: {
        // 配置来源：admin=管理员页面填写，env=环境变量，none=未配置
        source: stored ? 'admin' : envKey ? 'env' : 'none',
        masked: mask(stored || envKey),
        configured: !!key
      }
    })
  } catch (e) {
    console.error('读取配置失败:', e)
    res.status(500).json({ success: false, message: '读取配置失败' })
  }
})

router.put('/settings/ai', async (req: Request, res: Response) => {
  try {
    const apiKey = String(req.body?.apiKey ?? '').trim()
    await setSetting(AI_API_KEY, apiKey)
    res.json({ success: true, message: apiKey ? 'AI Key 已保存' : 'AI Key 已清除' })
  } catch (e) {
    console.error('保存 AI Key 失败:', e)
    res.status(500).json({ success: false, message: '保存失败' })
  }
})

// ===== 修改管理员密码 =====
router.post('/settings/password', async (req: Request, res: Response) => {
  try {
    const oldPassword = String(req.body?.oldPassword ?? '')
    const newPassword = String(req.body?.newPassword ?? '')

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: '新密码至少 6 位' })
    }

    const hash = await getSetting(ADMIN_PASSWORD_KEY)
    if (!hash || !bcrypt.compareSync(oldPassword, hash)) {
      return res.status(400).json({ success: false, message: '原密码错误' })
    }

    await setSetting(ADMIN_PASSWORD_KEY, bcrypt.hashSync(newPassword, 10))
    res.json({ success: true, message: '管理员密码已更新' })
  } catch (e) {
    console.error('修改管理员密码失败:', e)
    res.status(500).json({ success: false, message: '修改失败' })
  }
})

export default router
