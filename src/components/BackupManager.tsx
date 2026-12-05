import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Database,
  Upload,
  FolderOpen,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'
import useAuthStore from '../store/auth'
import { getAdminToken } from '../lib/adminApi'

// 每 10 分钟自动把服务器数据（数据库 + 云盘文件）备份到本地
const BACKUP_INTERVAL = 10 * 60 * 1000

// 有管理员会话就用管理员 token（不依赖 ADMIN_USER_ID），否则退回聊天 token
function backupHeaders(): Record<string, string> {
  const adminToken = getAdminToken()
  if (adminToken) return { Authorization: `Bearer ${adminToken}` }
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function formatTime(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function BackupManager() {
  // 仅 Electron 客户端有此能力，浏览器访问时整个组件不渲染
  const api = window.electronAPI
  const user = useAuthStore((s) => s.user)
  // 管理员会话（在 /admin 登录过）或老的 ADMIN_USER_ID 账号都能看到恢复入口
  const canRestore = !!getAdminToken() || !!user?.isAdmin

  const [lastBackup, setLastBackup] = useState<number | null>(null)
  const [count, setCount] = useState(0)
  const [backing, setBacking] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<number | null>(null)

  const doBackup = useCallback(
    async (manual = false) => {
      if (!api) return
      const headers = backupHeaders()
      if (!headers.Authorization) return

      setBacking(true)
      setMsg(null)
      try {
        const res = await fetch('/api/backup/download', { headers })
        if (!res.ok) {
          // 403：既没有管理员会话，当前账号也不是 ADMIN_USER_ID
          if (res.status === 401 || res.status === 403) {
            setMsg({ type: 'err', text: '备份不可用：请先打开 /admin 登录管理员' })
            if (timerRef.current) {
              clearInterval(timerRef.current)
              timerRef.current = null
            }
            return
          }
          throw new Error('HTTP ' + res.status)
        }

        const buf = await res.arrayBuffer()
        const r = await api.saveBackup(buf)
        if (r.success) {
          setLastBackup(Date.now())
          setMsg({ type: 'ok', text: manual ? `已备份：${r.filename}` : '已自动备份' })
          const list = await api.listBackups()
          setCount(list.length)
        } else {
          setMsg({ type: 'err', text: '保存失败：' + (r.message || '') })
        }
      } catch (e) {
        setMsg({ type: 'err', text: '备份失败：' + (e as Error).message })
      } finally {
        setBacking(false)
      }
    },
    [api]
  )

  useEffect(() => {
    if (!api) return
    api.listBackups().then((list) => {
      setCount(list.length)
      if (list[0]) setLastBackup(list[0].mtime)
    })
    // 登录后立即备份一次，之后按间隔定时
    doBackup()
    timerRef.current = window.setInterval(() => doBackup(), BACKUP_INTERVAL)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [api, doBackup])

  const onPickRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const headers = backupHeaders()
    if (!headers.Authorization) return

    setBacking(true)
    setMsg(null)
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers,
        body: file
      })
      const data = await res.json()
      if (data.success) {
        setMsg({ type: 'ok', text: '恢复成功，正在刷新…' })
        setTimeout(() => window.location.reload(), 1200)
      } else {
        setMsg({ type: 'err', text: '恢复失败：' + (data.message || '') })
      }
    } catch (err) {
      setMsg({ type: 'err', text: '恢复失败：' + (err as Error).message })
    } finally {
      setBacking(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (!api) return null

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => doBackup(true)}
        disabled={backing}
        title="立即备份数据库到本地"
        className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-200 disabled:opacity-50 transition-all"
      >
        {backing ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Database className="w-4 h-4" />
        )}
        备份
      </button>

      <span
        title={lastBackup ? `上次备份 ${formatTime(lastBackup)}` : '尚未备份'}
        className={lastBackup ? 'text-green-500' : 'text-gray-400'}
      >
        {lastBackup ? (
          <CheckCircle2 className="w-4 h-4" />
        ) : (
          <AlertCircle className="w-4 h-4" />
        )}
      </span>

      {count > 0 && <span className="text-xs text-gray-400">{count}份</span>}

      {canRestore && (
        <>
          <button
            onClick={() => api.openBackupFolder()}
            title="打开本地备份文件夹"
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={backing}
            title="从本地备份恢复服务器（仅管理员）"
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg disabled:opacity-50 transition-all"
          >
            <Upload className="w-4 h-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".gz,.tar.gz,.sqlite"
            className="hidden"
            onChange={onPickRestore}
          />
        </>
      )}

      {msg && (
        <span
          className={`text-xs ${
            msg.type === 'ok' ? 'text-green-600' : 'text-red-500'
          } max-w-[200px] truncate`}
          title={msg.text}
        >
          {msg.text}
        </span>
      )}
    </div>
  )
}
