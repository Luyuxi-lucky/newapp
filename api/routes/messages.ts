import { Router } from 'express'
import db from '../database.js'
import { generateUUID } from '../utils/uuid.js'
import { selfGuard } from '../middleware/auth.js'
import { emitToUser } from '../realtime.js'

const router = Router()

router.get('/:userId/:friendId', selfGuard((req) => req.params.userId), (req, res) => {
  const { userId, friendId } = req.params

  db.all(
    `SELECT id, sender_id, receiver_id, content, created_at
     FROM messages
     WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
     ORDER BY created_at ASC`,
    [userId, friendId, friendId, userId],
    (err, rows) => {
      if (err) {
        return res.json({ success: false, message: '数据库错误' })
      }

      res.json({
        success: true,
        messages: rows
      })
    }
  )
})

router.post('/send', selfGuard((req) => req.body.senderId), (req, res) => {
  const { senderId, receiverId, content } = req.body

  if (!senderId || !receiverId || !content) {
    return res.json({ success: false, message: '缺少必要参数' })
  }

  const messageId = generateUUID()
  const createdAt = new Date().toISOString()

  db.run(
    'INSERT INTO messages (id, sender_id, receiver_id, content) VALUES (?, ?, ?, ?)',
    [messageId, senderId, receiverId, content],
    () => {
      const message = { id: messageId, senderId, receiverId, content, createdAt }
      // 持久化成功后，由服务端向在线接收方推送，发送方身份来自已鉴权的请求
      emitToUser(receiverId, 'new-message', message)
      res.json({ success: true, message })
    }
  )
})

export default router
