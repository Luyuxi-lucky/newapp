import { Router } from 'express'
import db from '../database.js'
import { generateUUID } from '../utils/uuid.js'
import { selfGuard } from '../middleware/auth.js'

const router = Router()

router.post('/save-score', selfGuard((req) => req.body.userId), (req, res) => {
  const { userId, score } = req.body

  if (!userId || score === undefined) {
    return res.json({ success: false, message: '缺少必要参数' })
  }

  db.run(
    'INSERT INTO game_scores (id, user_id, score) VALUES (?, ?, ?)',
    [generateUUID(), userId, score],
    () => {
      res.json({ success: true })
    }
  )
})

router.get('/high-score/:userId', selfGuard((req) => req.params.userId), (req, res) => {
  const { userId } = req.params

  db.get(
    'SELECT MAX(score) as high_score FROM game_scores WHERE user_id = ?',
    [userId],
    (err, row) => {
      if (err) {
        return res.json({ success: false, message: '数据库错误' })
      }

      res.json({
        success: true,
        highScore: (row as any)?.high_score || 0
      })
    }
  )
})

export default router
