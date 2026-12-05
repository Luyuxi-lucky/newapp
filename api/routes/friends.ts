import { Router } from 'express'
import db from '../database.js'
import { generateUUID } from '../utils/uuid.js'
import { generateInviteCode, getLocalIP } from '../utils/inviteCode.js'
import { selfGuard } from '../middleware/auth.js'
import { emitToUser } from '../realtime.js'

const router = Router()

router.post('/generate-invite', selfGuard((req) => req.body.userId), (req, res) => {
  const { userId } = req.body

  if (!userId) {
    return res.json({ success: false, message: '用户ID不能为空' })
  }

  const inviteCode = generateInviteCode()
  const ipAddress = getLocalIP()

  db.run(
    'DELETE FROM friend_requests WHERE target_id = ? AND requester_id = ? AND status = "pending"',
    [userId, userId],
    () => {
      db.run(
        'INSERT INTO friend_requests (id, requester_id, target_id, invite_code, status) VALUES (?, ?, ?, ?, "pending")',
        [generateUUID(), userId, userId, inviteCode],
        () => {
          res.json({
            success: true,
            inviteCode,
            ipAddress
          })
        }
      )
    }
  )
})

router.post('/request', selfGuard((req) => req.body.requesterId), (req, res) => {
  const { requesterId, inviteCode } = req.body

  // 集中式部署：邀请码在共享库中全局唯一，凭码即可定位目标用户，无需对方 IP
  if (!requesterId || !inviteCode) {
    return res.json({ success: false, message: '缺少必要参数' })
  }

  db.get(
    'SELECT target_id FROM friend_requests WHERE invite_code = ? AND status = "pending"',
    [inviteCode],
    (err, row) => {
      if (err || !row) {
        return res.json({ success: false, message: '邀请码无效或已过期' })
      }

      const targetId = (row as any).target_id

      if (requesterId === targetId) {
        return res.json({ success: false, message: '不能添加自己为好友' })
      }

      db.get(
        'SELECT id FROM friendships WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)',
        [requesterId, targetId, targetId, requesterId],
        (friendshipErr, friendshipRow) => {
          if (friendshipErr) {
            return res.json({ success: false, message: '数据库错误' })
          }

          if (friendshipRow) {
            return res.json({ success: false, message: '已经是好友' })
          }

          db.run(
            'INSERT INTO friend_requests (id, requester_id, target_id, invite_code, status) VALUES (?, ?, ?, ?, "pending")',
            [generateUUID(), requesterId, targetId, inviteCode],
            () => {
              // 通知目标用户（若在线）有新的好友请求，来源为已鉴权的 requesterId
              emitToUser(targetId, 'friend-request-received', { requesterId, targetId })
              res.json({
                success: true,
                message: '好友请求已发送'
              })
            }
          )
        }
      )
    }
  )
})

router.get('/:userId', selfGuard((req) => req.params.userId), (req, res) => {
  const { userId } = req.params

  db.all(
    `SELECT u.id, u.nickname, f.created_at
     FROM friendships f
     JOIN users u ON (f.user1_id = u.id OR f.user2_id = u.id)
     WHERE (f.user1_id = ? OR f.user2_id = ?) AND u.id != ?
     ORDER BY f.created_at DESC`,
    [userId, userId, userId],
    (err, rows) => {
      if (err) {
        return res.json({ success: false, message: '数据库错误' })
      }

      res.json({
        success: true,
        friends: rows
      })
    }
  )
})

router.get('/requests/:userId', selfGuard((req) => req.params.userId), (req, res) => {
  const { userId } = req.params

  db.all(
    `SELECT fr.id, fr.requester_id, u.nickname, fr.created_at
     FROM friend_requests fr
     JOIN users u ON fr.requester_id = u.id
     WHERE fr.target_id = ? AND fr.status = "pending"`,
    [userId],
    (err, rows) => {
      if (err) {
        return res.json({ success: false, message: '数据库错误' })
      }

      res.json({
        success: true,
        requests: rows
      })
    }
  )
})

router.post('/accept', selfGuard((req) => req.body.userId), (req, res) => {
  const { userId, requesterId } = req.body

  if (!userId || !requesterId) {
    return res.json({ success: false, message: '缺少必要参数' })
  }

  db.run(
    'UPDATE friend_requests SET status = "accepted" WHERE target_id = ? AND requester_id = ? AND status = "pending"',
    [userId, requesterId],
    () => {
      db.run(
        'INSERT OR IGNORE INTO friendships (id, user1_id, user2_id) VALUES (?, ?, ?)',
        [generateUUID(), userId, requesterId],
        () => {
          // 通知发起方（若在线）好友请求已被接受
          emitToUser(requesterId, 'friend-request-accepted', { requesterId, accepterId: userId })
          res.json({
            success: true,
            message: '好友请求已接受'
          })
        }
      )
    }
  )
})

router.post('/reject', selfGuard((req) => req.body.userId), (req, res) => {
  const { userId, requesterId } = req.body

  db.run(
    'UPDATE friend_requests SET status = "rejected" WHERE target_id = ? AND requester_id = ?',
    [userId, requesterId],
    () => {
      res.json({
        success: true,
        message: '好友请求已拒绝'
      })
    }
  )
})

export default router
