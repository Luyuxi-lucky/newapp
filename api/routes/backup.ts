import { Router, Request, Response } from 'express'
import express from 'express'
import { adminAccessMiddleware } from '../middleware/auth.js'
import { createBackupArchive, restoreDatabaseFromBuffer, InvalidBackupError } from '../utils/backup.js'

const router = Router()

// 备份接口口令：管理员页面登录后的 token 可直接用；
// 也兼容老的 ADMIN_USER_ID（Electron 客户端自动备份）。
router.use(adminAccessMiddleware)

// 下载当前数据的一致性备份（数据库 + 云盘文件，仅管理员）
router.get('/download', async (_req: Request, res: Response) => {
  try {
    const buf = await createBackupArchive()
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    res.setHeader('Content-Type', 'application/gzip')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="chat-backup-${stamp}.tar.gz"`
    )
    res.send(buf)
  } catch (e) {
    console.error('backup download failed:', e)
    res.status(500).json({ success: false, message: '备份失败' })
  }
})

// 从上传的备份恢复数据（.tar.gz 包或旧的 .sqlite，仅管理员，破坏性操作）
// 用 express.raw 直接接收二进制 body，避免引入 multer 等额外依赖
router.post(
  '/restore',
  express.raw({ type: '*/*', limit: '500mb' }),
  async (req: Request, res: Response) => {
    try {
      const buf = req.body as Buffer
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return res.status(400).json({ success: false, message: '未收到备份文件' })
      }

      await restoreDatabaseFromBuffer(buf)
      res.json({ success: true, message: '恢复成功' })
    } catch (e) {
      if (e instanceof InvalidBackupError) {
        return res.status(400).json({ success: false, message: (e as Error).message })
      }
      console.error('restore failed:', e)
      res.status(500).json({ success: false, message: '恢复失败：' + (e as Error).message })
    }
  }
)

export default router
