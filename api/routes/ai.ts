import { Router, Request, Response } from 'express'
import * as https from 'https'
import { getAiApiKey } from '../utils/settings.js'
import { get, run, all } from '../utils/sql.js'
import { isMember } from '../utils/drive.js'
import { generateUUID } from '../utils/uuid.js'

const router = Router()

// 对话次数限制：普通用户 20 次，VIP 50 次（累计，不随天数重置）
const AI_LIMIT_FREE = 20
const AI_LIMIT_VIP = 50

const SYSTEM_PROMPT = `你是一个强大的全能编程助手，能够根据用户的自然语言描述实时编写任何编程语言的代码。

你的能力：
1. 代码生成：Python、JavaScript、Java、C++、Go、Rust、TypeScript、HTML、CSS、SQL 等
2. 功能实现：倒计时、实时时钟、文件操作、数据库操作、网络请求、加密解密、网页爬虫、定时任务、数据分析等
3. 智能问答：回答技术问题、解释代码原理、提供编程建议
4. 文档编写：编写技术文档、API 使用说明

回答要求：
1. 直接生成代码，不需要多余的开场白
2. 代码要完整、可运行，包含必要的注释
3. 如果用户没有指定语言，根据需求选择最合适的语言
4. 代码中不要使用中文变量名，使用英文变量名
5. 提供代码运行效果说明`

function userIdOf(req: Request): string {
  return (req as any).user?.userId || ''
}

function callZhipu(messages: any[], apiKey: string, stream: boolean): Promise<any> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: 'glm-4-flash',
      messages,
      temperature: 0.7,
      max_tokens: 4096,
      stream
    })

    const req = https.request(
      {
        hostname: 'open.bigmodel.cn',
        path: '/api/paas/v4/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(body)
        }
      },
      (res) => resolve(res)
    )
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

// 读取当前用户的对话配额使用情况
export async function getAiUsage(userId: string) {
  const vip = await isMember(userId)
  const row = await get<any>('SELECT ai_chat_count FROM users WHERE id = ?', [userId])
  const used = (row && row.ai_chat_count) || 0
  const limit = vip ? AI_LIMIT_VIP : AI_LIMIT_FREE
  return { used, limit, remaining: Math.max(0, limit - used), vip }
}

async function saveMessage(userId: string, role: 'user' | 'ai', content: string) {
  await run(
    'INSERT INTO ai_chat_messages (id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)',
    [generateUUID(), userId, role, content, new Date().toISOString()]
  )
}

async function bumpUsage(userId: string) {
  await run('UPDATE users SET ai_chat_count = COALESCE(ai_chat_count, 0) + 1 WHERE id = ?', [userId])
}

// 历史消息（永久保存，按时间正序返回最近 200 条）
router.get('/history', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const rows = await all<any>(
      'SELECT * FROM ai_chat_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
      [userId]
    )
    // 取最近 200 条后反转成时间正序
    res.json({
      success: true,
      messages: rows.reverse().map((r: any) => ({
        id: r.id,
        role: r.role,
        content: r.content,
        createdAt: r.created_at
      }))
    })
  } catch (e) {
    console.error('读取 AI 历史失败:', e)
    res.status(500).json({ success: false, message: '读取历史失败' })
  }
})

// 配额查询
router.get('/quota', async (req: Request, res: Response) => {
  try {
    const usage = await getAiUsage(userIdOf(req))
    res.json({ success: true, ...usage })
  } catch (e) {
    console.error('读取 AI 配额失败:', e)
    res.status(500).json({ success: false, message: '读取配额失败' })
  }
})

// 普通对话
router.post('/chat', async (req: Request, res: Response) => {
  const userId = userIdOf(req)
  const message = String(req.body.message || '')
  if (!message) return res.status(400).json({ success: false, message: '消息内容不能为空' })

  // Key 优先取管理员页面里配置的，未配置再回退到环境变量
  const apiKey = await getAiApiKey()
  if (!apiKey) {
    return res.json({
      success: true,
      response:
        'AI 服务未配置。请用管理员账号打开 /admin 页面，在「AI 配置」里填入智谱 API Key（前往 https://open.bigmodel.cn/ 注册获取免费 Key），保存后即可使用智能对话。'
    })
  }

  const usage = await getAiUsage(userId)
  if (usage.remaining <= 0) {
    return res.status(403).json({
      success: false,
      code: 'AI_QUOTA',
      message: `对话次数已用完（${usage.used}/${usage.limit}），升级 VIP 可获得 ${AI_LIMIT_VIP} 次`
    })
  }

  try {
    const streamRes: any = await callZhipu(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message }
      ],
      apiKey,
      false
    )
    let data = ''
    streamRes.on('data', (chunk: Buffer) => (data += chunk.toString()))
    streamRes.on('end', async () => {
      try {
        const parsed = JSON.parse(data)
        const content = parsed.choices?.[0]?.message?.content
        if (content) {
          await saveMessage(userId, 'user', message)
          await saveMessage(userId, 'ai', content)
          await bumpUsage(userId)
          res.json({ success: true, response: content })
        } else {
          res.json({ success: false, message: parsed.error?.message || 'AI 返回异常' })
        }
      } catch {
        res.json({ success: false, message: '解析 AI 响应失败' })
      }
    })
  } catch (e) {
    console.error('AI 对话失败:', e)
    res.status(500).json({ success: false, message: 'AI 服务连接失败' })
  }
})

// 流式对话（SSE）
router.post('/chat/stream', async (req: Request, res: Response) => {
  const userId = userIdOf(req)
  const message = String(req.body.message || '')
  if (!message) return res.status(400).json({ success: false, message: '消息内容不能为空' })

  const apiKey = await getAiApiKey()
  if (!apiKey) {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.write(`data: ${JSON.stringify({ content: 'AI 服务未配置，请用管理员账号打开 /admin 页面填写智谱 Key' })}\n\n`)
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
    res.end()
    return
  }

  // 配额用尽时直接返回 403，前端据此提示升级 VIP
  const usage = await getAiUsage(userId)
  if (usage.remaining <= 0) {
    return res.status(403).json({
      success: false,
      code: 'AI_QUOTA',
      message: `对话次数已用完（${usage.used}/${usage.limit}），升级 VIP 可获得 ${AI_LIMIT_VIP} 次`
    })
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')

  // 先记录用户提问；次数在真正拿到 AI 回复后才累加（接口异常不扣次数）
  await saveMessage(userId, 'user', message)

  let full = ''
  try {
    const streamRes: any = await callZhipu(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: message }
      ],
      apiKey,
      true
    )

    streamRes.on('data', (chunk: Buffer) => {
      const lines = chunk.toString().split('\n')
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        const payload = line.substring(6)
        if (payload === '[DONE]') {
          res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
          res.end()
          return
        }
        try {
          const parsed = JSON.parse(payload)
          const content = parsed.choices?.[0]?.delta?.content || ''
          if (content) {
            full += content
            res.write(`data: ${JSON.stringify({ content })}\n\n`)
          }
        } catch {
          // 忽略不完整的分片
        }
      }
    })
    streamRes.on('end', async () => {
      if (full) {
        await saveMessage(userId, 'ai', full)
        await bumpUsage(userId)
        const q = await getAiUsage(userId)
        res.write(`data: ${JSON.stringify({ quota: q })}\n\n`)
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
      res.end()
    })
    streamRes.on('error', async () => {
      if (full) {
        await saveMessage(userId, 'ai', full)
        await bumpUsage(userId)
      }
      res.write(`data: ${JSON.stringify({ content: 'AI 服务连接中断' })}\n\n`)
      res.end()
    })
    req.on('close', () => streamRes.destroy())
  } catch (e) {
    console.error('AI 流式对话失败:', e)
    res.write(`data: ${JSON.stringify({ content: 'AI 服务连接失败' })}\n\n`)
    res.end()
  }
})

export default router
