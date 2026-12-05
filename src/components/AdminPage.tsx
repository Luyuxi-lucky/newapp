import { useEffect, useState } from 'react'
import {
  ShieldCheck,
  Loader2,
  RefreshCw,
  Crown,
  Star,
  Users,
  Sparkles,
  Database,
  KeyRound,
  LogOut,
  Download,
  Upload
} from 'lucide-react'
import {
  AdminUser,
  listUsers,
  setVip,
  revokeVip,
  adjustPoints,
  banUser,
  unbanUser,
  getSettings,
  saveAiKey,
  changeAdminPassword,
  downloadBackup,
  restoreBackup,
  adminLogin,
  clearAdminToken,
  hasAdminToken
} from '../lib/adminApi'

type Tab = 'users' | 'ai' | 'backup' | 'security'

export default function AdminPage() {
  const [logged, setLogged] = useState(hasAdminToken())
  const [password, setPassword] = useState('')
  const [tab, setTab] = useState<Tab>('users')
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const onLogin = async () => {
    if (!password) return
    setBusy(true)
    setError('')
    try {
      await adminLogin(password)
      setPassword('')
      setLogged(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const logout = () => {
    clearAdminToken()
    setLogged(false)
  }

  if (!logged) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center px-4">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 sm:p-8">
          <div className="flex flex-col items-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center mb-3">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-xl font-bold text-gray-800">管理员后台</h1>
            <p className="text-xs text-gray-400 mt-1">请输入管理员密码</p>
          </div>

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onLogin()}
            placeholder="管理员密码"
            autoFocus
            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-400 focus:bg-white transition-all"
          />

          {error && <p className="mt-3 text-xs text-red-500">{error}</p>}

          <button
            onClick={onLogin}
            disabled={busy}
            className="mt-4 w-full py-3 bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-sm font-semibold rounded-xl hover:opacity-90 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            进入后台
          </button>

          <a
            href="/"
            className="mt-4 block text-center text-xs text-gray-400 hover:text-gray-600 transition-all"
          >
            返回聊天
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          <h1 className="text-base sm:text-lg font-bold text-gray-800">管理员后台</h1>
        </div>
        <div className="flex items-center gap-3">
          <a href="/" className="text-xs text-gray-500 hover:text-gray-700 transition-all">
            返回聊天
          </a>
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 text-gray-600 text-xs font-medium rounded-xl hover:bg-gray-200 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            退出后台
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6">
        <div className="flex items-center gap-2 mb-5 overflow-x-auto">
          {(
            [
              ['users', '用户管理', Users],
              ['ai', 'AI 配置', Sparkles],
              ['backup', '数据备份', Database],
              ['security', '安全设置', KeyRound]
            ] as Array<[Tab, string, any]>
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => {
                setTab(key)
                setError('')
                setMsg('')
              }}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl whitespace-nowrap transition-all ${
                tab === key
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200'
                  : 'bg-white text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {(error || msg) && (
          <div
            className={`mb-4 px-4 py-2.5 rounded-xl text-sm ${
              error ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {error || msg}
          </div>
        )}

        {tab === 'users' && <UsersTab onError={setError} onMsg={setMsg} />}
        {tab === 'ai' && <AiTab onError={setError} onMsg={setMsg} />}
        {tab === 'backup' && <BackupTab onError={setError} onMsg={setMsg} />}
        {tab === 'security' && <SecurityTab onError={setError} onMsg={setMsg} />}
      </div>
    </div>
  )
}

function UsersTab({ onError, onMsg }: { onError: (s: string) => void; onMsg: (s: string) => void }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [days, setDays] = useState(30)

  const load = async () => {
    setLoading(true)
    onError('')
    try {
      const data = await listUsers()
      setUsers(data.users)
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const run = async (userId: string, action: () => Promise<any>, success: string) => {
    setBusyId(userId)
    onError('')
    onMsg('')
    try {
      await action()
      onMsg(success)
      await load()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <span>VIP 时长</span>
          {[7, 30, 90, 365].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1 rounded-lg text-xs transition-all ${
                days === d ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {d} 天
            </button>
          ))}
        </div>
        <button
          onClick={load}
          className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
          title="刷新"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="h-40 flex items-center justify-center text-gray-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : users.length === 0 ? (
        <div className="h-40 flex items-center justify-center text-sm text-gray-400">暂无用户</div>
      ) : (
        <div className="divide-y divide-gray-50">
          {users.map((user) => (
            <div key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-gray-50/60 transition-all">
              <div className="flex-1 min-w-[180px]">
                <p className="text-sm text-gray-800 flex items-center gap-1.5">
                  {user.nickname}
                  {user.isVip && (
                    <span className="flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-50 text-amber-600 text-[10px] rounded-full">
                      <Crown className="w-3 h-3" /> VIP
                    </span>
                  )}
                  {user.banned && (
                    <span className="px-1.5 py-0.5 bg-red-50 text-red-500 text-[10px] rounded-full">
                      已封禁
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {user.isVip
                    ? `到期 ${new Date(user.memberExpiresAt).toLocaleDateString()} · 10G`
                    : '普通用户 · 1G'}
                  {' · AI '}
                  {user.aiChatCount} 次
                </p>
              </div>

              <div className="flex items-center gap-1 text-xs text-gray-500">
                <Star className="w-3.5 h-3.5 text-amber-500" />
                {user.points}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  disabled={busyId === user.id}
                  onClick={() => run(user.id, () => setVip(user.id, days), `已为 ${user.nickname} 设置 ${days} 天 VIP`)}
                  className="px-3 py-1.5 bg-amber-500 text-white text-xs font-medium rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
                >
                  设为 VIP
                </button>
                <button
                  disabled={busyId === user.id || !user.isVip}
                  onClick={() => run(user.id, () => revokeVip(user.id), `已取消 ${user.nickname} 的 VIP`)}
                  className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-lg hover:bg-gray-200 disabled:opacity-40 transition-all"
                >
                  取消 VIP
                </button>
                <button
                  disabled={busyId === user.id}
                  onClick={() => run(user.id, () => adjustPoints(user.id, 100), '积分 +100')}
                  className="px-2 py-1.5 bg-gray-100 text-gray-600 text-xs rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-all"
                >
                  +100
                </button>
                <button
                  disabled={busyId === user.id}
                  onClick={() => run(user.id, () => adjustPoints(user.id, -100), '积分 -100')}
                  className="px-2 py-1.5 bg-gray-100 text-gray-600 text-xs rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-all"
                >
                  -100
                </button>
                {user.banned ? (
                  <button
                    disabled={busyId === user.id}
                    onClick={() => run(user.id, () => unbanUser(user.id), `已解封 ${user.nickname}`)}
                    className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    解封
                  </button>
                ) : (
                  <button
                    disabled={busyId === user.id}
                    onClick={() => {
                      if (!confirm(`确定封禁 ${user.nickname} 吗？封禁后该账号无法登录和使用任何功能。`)) return
                      run(user.id, () => banUser(user.id), `已封禁 ${user.nickname}`)
                    }}
                    className="px-3 py-1.5 bg-red-500 text-white text-xs font-medium rounded-lg hover:opacity-90 disabled:opacity-50 transition-all"
                  >
                    封禁
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AiTab({ onError, onMsg }: { onError: (s: string) => void; onMsg: (s: string) => void }) {
  const [masked, setMasked] = useState('')
  const [source, setSource] = useState<'admin' | 'env' | 'none'>('none')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const data = await getSettings()
      setMasked(data.ai.masked)
      setSource(data.ai.source)
    } catch (e) {
      onError((e as Error).message)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const save = async () => {
    setBusy(true)
    onError('')
    onMsg('')
    try {
      await saveAiKey(input.trim())
      setInput('')
      onMsg('AI Key 已保存')
      await load()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6">
      <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
        <Sparkles className="w-4 h-4 text-indigo-500" />
        智谱 GLM API Key
      </h2>
      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
        前往 open.bigmodel.cn 注册获取免费 Key。保存后立即生效，无需重启服务。
        <br />
        当前状态：
        {source === 'none' ? (
          <span className="text-red-500">未配置</span>
        ) : (
          <span className="text-emerald-600">
            {source === 'admin' ? '已由管理员页面配置' : '来自服务器环境变量'}（{masked}）
          </span>
        )}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="粘贴新的 API Key（留空保存则清除）"
          className="flex-1 min-w-[240px] px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-400 focus:bg-white transition-all"
        />
        <button
          onClick={save}
          disabled={busy}
          className="px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:opacity-90 disabled:opacity-50 transition-all"
        >
          保存
        </button>
      </div>
    </div>
  )
}

function BackupTab({ onError, onMsg }: { onError: (s: string) => void; onMsg: (s: string) => void }) {
  const [busy, setBusy] = useState(false)

  const download = async () => {
    setBusy(true)
    onError('')
    onMsg('')
    try {
      const blob = await downloadBackup()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `chat-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`
      a.click()
      URL.revokeObjectURL(url)
      onMsg('备份已下载（含数据库与云盘文件）')
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!confirm('恢复会覆盖服务器当前数据，确定继续？')) {
      e.target.value = ''
      return
    }
    setBusy(true)
    onError('')
    onMsg('')
    try {
      await restoreBackup(file)
      onMsg('恢复成功')
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6">
      <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
        <Database className="w-4 h-4 text-indigo-500" />
        数据备份与恢复
      </h2>
      <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
        备份包为 .tar.gz，内含数据库与全部云盘文件。恢复是破坏性操作，会覆盖服务器当前数据。
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={download}
          disabled={busy}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:opacity-90 disabled:opacity-50 transition-all"
        >
          <Download className="w-4 h-4" />
          下载备份
        </button>
        <label className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-100 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-200 cursor-pointer transition-all">
          <Upload className="w-4 h-4" />
          上传备份并恢复
          <input type="file" accept=".gz,.tar.gz,.sqlite" className="hidden" onChange={onFile} disabled={busy} />
        </label>
      </div>
    </div>
  )
}

function SecurityTab({ onError, onMsg }: { onError: (s: string) => void; onMsg: (s: string) => void }) {
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    onError('')
    onMsg('')
    try {
      await changeAdminPassword(oldPassword, newPassword)
      setOldPassword('')
      setNewPassword('')
      onMsg('管理员密码已更新')
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 max-w-lg">
      <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
        <KeyRound className="w-4 h-4 text-indigo-500" />
        修改管理员密码
      </h2>
      <p className="text-xs text-gray-400 mt-1.5">密码保存在数据库里，换机器、换部署地址都不会失效。</p>

      <div className="mt-4 space-y-2">
        <input
          type="password"
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          placeholder="当前密码"
          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-400 focus:bg-white transition-all"
        />
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="新密码（至少 6 位）"
          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-400 focus:bg-white transition-all"
        />
        <button
          onClick={submit}
          disabled={busy}
          className="w-full py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:opacity-90 disabled:opacity-50 transition-all"
        >
          更新密码
        </button>
      </div>
    </div>
  )
}
