// 备份文件本地存储的纯逻辑（不依赖 Electron），便于主进程调用与单元测试
const fs = require('fs')
const path = require('path')

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function timestampName() {
  const d = new Date()
  const rand = Math.random().toString(36).slice(2, 6)
  return `chat-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}-${rand}.tar.gz`
}

// 列出本地备份，按修改时间倒序
function listBackups(backupsDir) {
  ensureDir(backupsDir)
  return fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((f) => {
      const st = fs.statSync(path.join(backupsDir, f))
      return { name: f, size: st.size, mtime: st.mtimeMs }
    })
    .sort((a, b) => b.mtime - a.mtime)
}

// 写入一份备份并按 keep 数量轮转清理旧文件，返回保存的文件名
function saveBackup(backupsDir, arrayBuffer, keep = 30) {
  ensureDir(backupsDir)
  const buf = Buffer.from(arrayBuffer)
  const name = timestampName()
  fs.writeFileSync(path.join(backupsDir, name), buf)
  prune(backupsDir, keep)
  return name
}

// 仅保留最近 keep 份，删除更旧的
function prune(backupsDir, keep) {
  const list = listBackups(backupsDir)
  if (list.length <= keep) return
  list.slice(keep).forEach((f) => {
    try {
      fs.unlinkSync(path.join(backupsDir, f.name))
    } catch (_) {
      /* ignore */
    }
  })
}

function deleteBackup(backupsDir, filename) {
  const full = path.join(backupsDir, filename)
  if (fs.existsSync(full)) fs.unlinkSync(full)
}

module.exports = { saveBackup, listBackups, prune, deleteBackup }
