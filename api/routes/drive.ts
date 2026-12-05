import { Router, Request, Response } from 'express'
import multer from 'multer'
import * as crypto from 'crypto'
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'fs'
import { extname, join } from 'path'
import { all, get, run } from '../utils/sql.js'
import {
  getDriveFilesDir,
  getDriveTempDir,
  generateEncryptionKey,
  generateIV,
  encryptBuffer,
  encryptFileTo,
  decryptBuffer,
  createDecryptStream,
  md5File,
  md5Text,
  mimeTypeOf,
  getQuota,
  canUploadToday,
  incrementUploadCount,
  calculatePointsForFile,
  recordUploadedFile,
  isDuplicateUpload,
  addPoints,
  collectDescendantFiles,
  redeemQuota
} from '../utils/drive.js'

const router = Router()

// 单文件上限 2G（实际可用大小还受配额限制）
const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024

const upload = multer({
  dest: getDriveTempDir(),
  limits: { fileSize: MAX_FILE_SIZE, files: 20 }
})

function userIdOf(req: Request): string {
  return (req as any).user.userId as string
}

// 校验父文件夹归属，避免把文件挂到别人的目录下
async function validParent(userId: string, parentId: string | null): Promise<boolean> {
  if (!parentId) return true
  const row = await get("SELECT id FROM drive_files WHERE id = ? AND user_id = ? AND type = 'folder'", [
    parentId,
    userId
  ])
  return !!row
}

function parseParentId(value: unknown): string | null {
  if (value === undefined || value === null || value === '' || value === 'null') return null
  return String(value)
}

// multipart 里的文件名默认按 latin1 解码，中文名会变乱码，这里转回 UTF-8
function decodeFileName(name: string): string {
  const decoded = Buffer.from(name, 'latin1').toString('utf8')
  return decoded.includes('\uFFFD') ? name : decoded
}

// 存储空间与会员信息
router.get('/quota', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const quota = await getQuota(userId)
    const daily = await canUploadToday(userId)
    const user = await get<any>('SELECT points, member_expires_at FROM users WHERE id = ?', [userId])
    res.json({
      success: true,
      ...quota,
      points: user?.points || 0,
      memberExpiresAt: user?.member_expires_at || '',
      uploadMaxPerDay: daily.maxPerDay,
      uploadToday: daily.todayCount
    })
  } catch (e) {
    console.error('获取空间信息失败:', e)
    res.status(500).json({ success: false, message: '获取空间信息失败' })
  }
})

// 文件列表
// 积分兑换空间：100 积分 = 500MB
router.post('/redeem-quota', async (req: Request, res: Response) => {
  try {
    const result = await redeemQuota(userIdOf(req))
    if (!result.success) return res.status(400).json(result)
    res.json(result)
  } catch (e) {
    console.error('兑换空间失败:', e)
    res.status(500).json({ success: false, message: '兑换失败' })
  }
})

router.get('/files', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const parentId = parseParentId(req.query.parentId)
    if (!(await validParent(userId, parentId))) {
      return res.status(404).json({ success: false, message: '文件夹不存在' })
    }
    const rows = parentId
      ? await all(
          `SELECT id, name, parent_id, type, size, md5, created_at, updated_at
           FROM drive_files WHERE user_id = ? AND parent_id = ?
           ORDER BY type DESC, name ASC`,
          [userId, parentId]
        )
      : await all(
          `SELECT id, name, parent_id, type, size, md5, created_at, updated_at
           FROM drive_files WHERE user_id = ? AND parent_id IS NULL
           ORDER BY type DESC, name ASC`,
          [userId]
        )
    res.json({ success: true, files: rows })
  } catch (e) {
    console.error('获取文件列表失败:', e)
    res.status(500).json({ success: false, message: '获取文件列表失败' })
  }
})

// 搜索（按名称模糊匹配）
router.get('/files/search', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const keyword = String(req.query.keyword || '')
    const rows = await all(
      `SELECT id, name, parent_id, type, size, md5, created_at, updated_at
       FROM drive_files WHERE user_id = ? AND name LIKE ?
       ORDER BY type DESC, name ASC`,
      [userId, `%${keyword}%`]
    )
    res.json({ success: true, files: rows })
  } catch (e) {
    console.error('搜索文件失败:', e)
    res.status(500).json({ success: false, message: '搜索文件失败' })
  }
})

// 单个文件信息
router.get('/files/:id', async (req: Request, res: Response) => {
  try {
    const row = await get(
      `SELECT id, name, parent_id, type, size, md5, created_at, updated_at
       FROM drive_files WHERE user_id = ? AND id = ?`,
      [userIdOf(req), req.params.id]
    )
    if (!row) return res.status(404).json({ success: false, message: '文件不存在' })
    res.json({ success: true, file: row })
  } catch (e) {
    res.status(500).json({ success: false, message: '获取文件信息失败' })
  }
})

// 新建文件夹
router.post('/files/folder', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const name = String(req.body.name || '').trim()
    const parentId = parseParentId(req.body.parentId)
    if (!name) return res.status(400).json({ success: false, message: '文件夹名称不能为空' })
    if (!(await validParent(userId, parentId))) {
      return res.status(404).json({ success: false, message: '父文件夹不存在' })
    }

    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    await run(
      `INSERT INTO drive_files (id, user_id, parent_id, name, path, type, size, md5, encryption_key, iv, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', 'folder', 0, '', '', '', ?, ?)`,
      [id, userId, parentId, name, now, now]
    )
    res.status(201).json({ success: true, file: { id, name, parentId, type: 'folder', size: 0 } })
  } catch (e) {
    console.error('创建文件夹失败:', e)
    res.status(500).json({ success: false, message: '创建文件夹失败' })
  }
})

// 保存单个上传文件：加密落盘 + 记录 + 积分
async function saveUploadedFile(userId: string, file: Express.Multer.File, parentId: string | null) {
  const originalName = decodeFileName(file.originalname)
  const quota = await getQuota(userId)
  if (quota.used + file.size > quota.total) {
    throw new Error(
      `存储空间不足：已有 ${(quota.used / 1024 / 1024).toFixed(1)}MB，` +
        `${quota.vip ? '会员' : '普通用户'}上限 ${(quota.total / 1024 / 1024 / 1024).toFixed(0)}GB`
    )
  }

  const key = generateEncryptionKey()
  const iv = generateIV()
  const storedName = `${crypto.randomUUID()}${extname(originalName)}`
  const storedPath = join(getDriveFilesDir(), storedName)
  await encryptFileTo(file.path, storedPath, key, iv)

  const md5 = await md5File(storedPath)
  const duplicate = await isDuplicateUpload(userId, md5)

  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  await run(
    `INSERT INTO drive_files (id, user_id, parent_id, name, path, type, size, md5, encryption_key, iv, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'file', ?, ?, ?, ?, ?, ?)`,
    [id, userId, parentId, originalName, storedPath, file.size, md5, key, iv, now, now]
  )

  let pointsEarned = 0
  if (!duplicate) {
    await recordUploadedFile(userId, md5)
    pointsEarned = calculatePointsForFile(file.size)
    await addPoints(userId, pointsEarned)
  }
  await incrementUploadCount(userId)

  return {
    id,
    name: originalName,
    type: 'file',
    size: file.size,
    md5,
    pointsEarned,
    isDuplicate: duplicate
  }
}

// 上传单个文件
router.post('/files/upload', upload.single('file'), async (req: Request, res: Response) => {
  const file = (req as any).file as Express.Multer.File | undefined
  try {
    const userId = userIdOf(req)
    const parentId = parseParentId(req.body.parentId)
    if (!file) return res.status(400).json({ success: false, message: '请选择要上传的文件' })
    if (!(await validParent(userId, parentId))) {
      return res.status(404).json({ success: false, message: '文件夹不存在' })
    }

    const daily = await canUploadToday(userId)
    if (!daily.allowed) {
      return res.status(403).json({ success: false, message: daily.message })
    }

    const result = await saveUploadedFile(userId, file, parentId)
    res.json({ success: true, file: result })
  } catch (e) {
    console.error('上传文件失败:', e)
    res.status(400).json({ success: false, message: (e as Error).message || '上传文件失败' })
  } finally {
    if (file && existsSync(file.path)) unlinkSync(file.path)
  }
})

// 批量上传
router.post('/files/upload/batch', upload.array('files', 20), async (req: Request, res: Response) => {
  const files = ((req as any).files || []) as Express.Multer.File[]
  const results: any[] = []
  try {
    const userId = userIdOf(req)
    const parentId = parseParentId(req.body.parentId)
    if (!files.length) return res.status(400).json({ success: false, message: '请选择要上传的文件' })
    if (!(await validParent(userId, parentId))) {
      return res.status(404).json({ success: false, message: '文件夹不存在' })
    }

    for (const file of files) {
      try {
        const daily = await canUploadToday(userId)
        if (!daily.allowed) {
          results.push({ success: false, name: decodeFileName(file.originalname), message: daily.message })
          continue
        }
        const result = await saveUploadedFile(userId, file, parentId)
        results.push({ success: true, name: result.name, file: result })
      } catch (e) {
        results.push({ success: false, name: decodeFileName(file.originalname), message: (e as Error).message })
      } finally {
        if (existsSync(file.path)) unlinkSync(file.path)
      }
    }
    res.json({ success: true, results })
  } catch (e) {
    console.error('批量上传失败:', e)
    res.status(500).json({ success: false, message: '批量上传失败' })
  } finally {
    files.forEach((f) => {
      if (f.path && existsSync(f.path)) unlinkSync(f.path)
    })
  }
})

async function findFile(req: Request) {
  return await get<any>('SELECT * FROM drive_files WHERE user_id = ? AND id = ?', [
    userIdOf(req),
    req.params.id
  ])
}

// 下载（解密后以附件返回）
router.get('/files/:id/download', async (req: Request, res: Response) => {
  try {
    const file = await findFile(req)
    if (!file || file.type !== 'file') {
      return res.status(404).json({ success: false, message: '文件不存在' })
    }
    if (!existsSync(file.path)) {
      return res.status(404).json({ success: false, message: '文件已被删除或无法访问' })
    }
    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`
    )
    createDecryptStream(file.path, file.encryption_key, file.iv).pipe(res)
  } catch (e) {
    console.error('下载文件失败:', e)
    res.status(500).json({ success: false, message: '下载文件失败' })
  }
})

// 预览（内联返回，供图片/视频/音频/PDF 使用）
router.get('/files/:id/preview', async (req: Request, res: Response) => {
  try {
    const file = await findFile(req)
    if (!file || file.type !== 'file') {
      return res.status(404).json({ success: false, message: '文件不存在' })
    }
    if (!existsSync(file.path)) {
      return res.status(404).json({ success: false, message: '文件已被删除或无法访问' })
    }
    res.setHeader('Content-Type', mimeTypeOf(file.name))
    res.setHeader('Content-Disposition', 'inline')
    createDecryptStream(file.path, file.encryption_key, file.iv).pipe(res)
  } catch (e) {
    console.error('预览文件失败:', e)
    res.status(500).json({ success: false, message: '预览文件失败' })
  }
})

// 读取文本内容（在线编辑）
router.get('/files/:id/content', async (req: Request, res: Response) => {
  try {
    const file = await findFile(req)
    if (!file || file.type !== 'file') {
      return res.status(404).json({ success: false, message: '文件不存在' })
    }
    if (!existsSync(file.path)) {
      return res.status(404).json({ success: false, message: '文件已被删除' })
    }
    const plain = decryptBuffer(readFileSync(file.path), file.encryption_key, file.iv)
    res.json({ success: true, content: plain.toString('utf-8') })
  } catch (e) {
    console.error('读取文件内容失败:', e)
    res.status(500).json({ success: false, message: '读取文件内容失败' })
  }
})

// 保存文本内容（在线编辑）
router.put('/files/:id/content', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const file = await findFile(req)
    if (!file || file.type !== 'file') {
      return res.status(404).json({ success: false, message: '文件不存在' })
    }

    const content = String(req.body.content ?? '')
    const nextSize = Buffer.byteLength(content)
    const quota = await getQuota(userId)
    if (quota.used - file.size + nextSize > quota.total) {
      return res.status(403).json({ success: false, message: '存储空间不足，无法保存' })
    }

    writeFileSync(file.path, encryptBuffer(Buffer.from(content, 'utf-8'), file.encryption_key, file.iv))
    await run('UPDATE drive_files SET size = ?, md5 = ?, updated_at = ? WHERE id = ?', [
      nextSize,
      md5Text(content),
      new Date().toISOString(),
      file.id
    ])
    res.json({ success: true, message: '文件内容已更新' })
  } catch (e) {
    console.error('保存文件内容失败:', e)
    res.status(500).json({ success: false, message: '保存文件内容失败' })
  }
})

// 重命名
router.put('/files/:id', async (req: Request, res: Response) => {
  try {
    const file = await findFile(req)
    if (!file) return res.status(404).json({ success: false, message: '文件不存在' })
    const name = String(req.body.name || '').trim()
    if (!name) return res.status(400).json({ success: false, message: '名称不能为空' })

    await run('UPDATE drive_files SET name = ?, updated_at = ? WHERE id = ?', [
      name,
      new Date().toISOString(),
      file.id
    ])
    res.json({ success: true, message: '重命名成功', name })
  } catch (e) {
    console.error('重命名失败:', e)
    res.status(500).json({ success: false, message: '重命名失败' })
  }
})

// 删除（文件夹会递归删除子文件，物理文件同步清理）
router.delete('/files/:id', async (req: Request, res: Response) => {
  try {
    const userId = userIdOf(req)
    const file = await findFile(req)
    if (!file) return res.status(404).json({ success: false, message: '文件不存在' })

    if (file.type === 'file') {
      if (existsSync(file.path)) unlinkSync(file.path)
      await run('DELETE FROM drive_files WHERE id = ?', [file.id])
    } else {
      const children = await collectDescendantFiles(userId, file.id)
      for (const child of children) {
        if (child.path && existsSync(child.path)) unlinkSync(child.path)
        await run('DELETE FROM drive_files WHERE id = ?', [child.id])
      }
      await run('DELETE FROM drive_files WHERE id = ?', [file.id])
    }
    res.json({ success: true, message: '删除成功' })
  } catch (e) {
    console.error('删除文件失败:', e)
    res.status(500).json({ success: false, message: '删除文件失败' })
  }
})

export default router
