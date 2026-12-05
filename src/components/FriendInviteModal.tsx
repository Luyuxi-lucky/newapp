import { useState } from 'react'
import { X, Copy, Check, Plus, Wifi } from 'lucide-react'
import useAuthStore from '../store/auth'

interface FriendInviteModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function FriendInviteModal({ isOpen, onClose }: FriendInviteModalProps) {
  const user = useAuthStore((state) => state.user)
  const [inviteCode, setInviteCode] = useState('')
  const [ipAddress, setIpAddress] = useState('')
  const [copied, setCopied] = useState(false)
  const [targetCode, setTargetCode] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const fetchWithAuth = async (url: string, options?: RequestInit) => {
    const token = localStorage.getItem('token')
    return fetch(url, {
      ...options,
      headers: {
        ...options?.headers,
        Authorization: `Bearer ${token}`
      }
    })
  }

  const handleGenerateInvite = async () => {
    if (!user) return

    try {
      const response = await fetchWithAuth('/api/friends/generate-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id })
      })

      const data = await response.json()
      if (data.success) {
        setInviteCode(data.inviteCode)
        // 统一走同一台服务器：地址显示当前访问地址，换城市/换网络都不影响加好友
        setIpAddress(window.location.origin)
      }
    } catch {
      setError('生成邀请码失败')
    }
  }

  const handleCopy = async () => {
    const text = `访问地址: ${ipAddress}\n邀请码: ${inviteCode}\n（用同一个地址打开，输入邀请码即可加好友）`
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleSendRequest = async () => {
    if (!user || !targetCode) {
      setError('请填写对方邀请码')
      return
    }

    try {
      const response = await fetchWithAuth('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: user.id,
          inviteCode: targetCode
        })
      })

      const data = await response.json()
      if (data.success) {
        setSuccess('好友请求已发送')
        setTargetCode('')
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(data.message)
      }
    } catch {
      setError('发送请求失败')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-800">好友邀请</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg mb-4 text-sm">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-50 border border-green-200 text-green-600 px-4 py-3 rounded-lg mb-4 text-sm">
            {success}
          </div>
        )}

        <div className="space-y-6">
          <div>
            <h3 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              发起邀请
            </h3>
            <button
              onClick={handleGenerateInvite}
              className="w-full py-3 bg-gradient-to-r from-primary to-primary/80 text-white font-semibold rounded-xl hover:from-primary/90 hover:to-primary/70 transition-all"
            >
              生成邀请码
            </button>

            {inviteCode && (
              <div className="mt-4 p-4 bg-gray-50 rounded-xl">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-500 flex items-center gap-2">
                    <Wifi className="w-4 h-4" />
                    站点地址（双方共用）
                  </span>
                </div>
                <p className="font-mono text-lg text-gray-800 mb-4">{ipAddress}</p>

                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-500">专属邀请码</span>
                  <button
                    onClick={handleCopy}
                    className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4 text-gray-500" />
                    )}
                  </button>
                </div>
                <p className="font-mono text-lg text-primary font-bold">{inviteCode}</p>
              </div>
            )}
          </div>

          <div className="border-t pt-6">
            <h3 className="font-semibold text-gray-700 mb-3">接受邀请</h3>
            <div className="space-y-3">
              <input
                type="text"
                value={targetCode}
                onChange={(e) => setTargetCode(e.target.value.toUpperCase())}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all font-mono"
                placeholder="对方邀请码"
              />
              <button
                onClick={handleSendRequest}
                className="w-full py-3 bg-gray-800 text-white font-semibold rounded-xl hover:bg-gray-700 transition-all"
              >
                发送好友请求
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
