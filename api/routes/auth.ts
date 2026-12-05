import { Router } from 'express'
import * as bcrypt from 'bcrypt'
import db from '../database.js'
import { generateToken } from '../utils/jwt.js'
import { generateUUID } from '../utils/uuid.js'

const router = Router()

router.post('/register', (req, res) => {
  const { nickname, password, confirmPassword } = req.body

  if (!nickname || !password || !confirmPassword) {
    return res.json({ success: false, message: '请填写所有字段' })
  }

  if (password !== confirmPassword) {
    return res.json({ success: false, message: '两次密码不一致' })
  }

  if (password.length < 6) {
    return res.json({ success: false, message: '密码长度至少6位' })
  }

  db.get('SELECT id FROM users WHERE nickname = ?', [nickname], (err, row) => {
    if (err) {
      return res.json({ success: false, message: '数据库错误' })
    }

    if (row) {
      return res.json({ success: false, message: '昵称已存在' })
    }

    const userId = generateUUID()
    const passwordHash = bcrypt.hashSync(password, 10)

    db.run(
      'INSERT INTO users (id, nickname, password_hash) VALUES (?, ?, ?)',
      [userId, nickname, passwordHash],
      (insertErr) => {
        if (insertErr) {
          return res.json({ success: false, message: '注册失败' })
        }

        const token = generateToken(userId, nickname)
        const isAdmin = userId === (process.env.ADMIN_USER_ID || '')
        res.json({
          success: true,
          message: '注册成功',
          token,
          user: { id: userId, nickname, isAdmin }
        })
      }
    )
  })
})

router.post('/login', (req, res) => {
  const { nickname, password } = req.body

  if (!nickname || !password) {
    return res.json({ success: false, message: '请填写所有字段' })
  }

  db.get('SELECT id, password_hash, banned FROM users WHERE nickname = ?', [nickname], (err, row) => {
    if (err) {
      return res.json({ success: false, message: '数据库错误' })
    }

    if (!row) {
      return res.json({ success: false, message: '昵称或密码错误' })
    }

    const isValidPassword = bcrypt.compareSync(password, (row as any).password_hash)

    if (!isValidPassword) {
      return res.json({ success: false, message: '昵称或密码错误' })
    }

    // 被封禁的账号禁止登录
    if ((row as any).banned) {
      return res.json({ success: false, message: '该账号已被封禁，请联系管理员' })
    }

    const token = generateToken((row as any).id, nickname)
    const isAdmin = (row as any).id === (process.env.ADMIN_USER_ID || '')
    res.json({
      success: true,
      message: '登录成功',
      token,
      user: { id: (row as any).id, nickname, isAdmin }
    })
  })
})

export default router