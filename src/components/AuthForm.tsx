import { useState, useEffect } from 'react'
import { User, Lock, Eye, EyeOff, LogIn, UserPlus, Check } from 'lucide-react'
import useAuthStore from '../store/auth'
import LegalModal from './LegalModal'

// 同意状态持久化的 key，带版本号；条款更新后可改版本号让用户重新确认
const AGREED_KEY = 'agreed_legal_v1'

export default function AuthForm() {
  const [isRegister, setIsRegister] = useState(false)
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [legalOpen, setLegalOpen] = useState<'terms' | 'privacy' | null>(null)

  const login = useAuthStore((state) => state.login)

  // 勾过一次后记住同意状态，下次进入自动勾选，避免重复打扰
  useEffect(() => {
    if (localStorage.getItem(AGREED_KEY)) setAgreed(true)
  }, [])

  const toggleAgree = () => {
    const next = !agreed
    setAgreed(next)
    if (next) {
      localStorage.setItem(AGREED_KEY, String(Date.now()))
    } else {
      localStorage.removeItem(AGREED_KEY)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    // 明确的同意状态校验：未同意绝不允许提交，防止绕过
    if (!agreed) {
      setError('请先阅读并同意《用户服务协议》和《隐私政策》')
      return
    }

    setLoading(true)

    try {
      const url = isRegister ? '/api/auth/register' : '/api/auth/login'
      const body = isRegister
        ? { nickname, password, confirmPassword }
        : { nickname, password }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })

      const data = await response.json()

      if (data.success) {
        login(data.user, data.token)
      } else {
        setError(data.message)
      }
    } catch {
      setError('网络错误，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/10 via-white to-secondary/10">
      <div className="w-full max-w-md mx-4">
        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-secondary rounded-xl mx-auto mb-4 flex items-center justify-center">
              <LogIn className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-800">
              {isRegister ? '注册账号' : '登录'}
            </h1>
            <p className="text-gray-500 mt-2">
              {isRegister ? '创建新账号开始聊天' : '欢迎回来'}
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg mb-6 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">昵称</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                  placeholder="请输入昵称"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-12 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                  placeholder="请输入密码"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">确认密码</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-10 pr-12 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                    placeholder="请再次输入密码"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2 pt-1">
              <button
                type="button"
                onClick={toggleAgree}
                aria-checked={agreed}
                role="checkbox"
                className={`mt-0.5 w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center transition-all ${
                  agreed
                    ? 'bg-primary border-primary'
                    : 'bg-white border-gray-300 hover:border-primary/60'
                }`}
              >
                {agreed && <Check className="w-3 h-3 text-white" />}
              </button>
              <span className="text-xs text-gray-500 leading-relaxed">
                我已阅读并同意
                <button
                  type="button"
                  onClick={() => setLegalOpen('terms')}
                  className="text-primary hover:underline mx-0.5"
                >
                  《用户服务协议》
                </button>
                和
                <button
                  type="button"
                  onClick={() => setLegalOpen('privacy')}
                  className="text-primary hover:underline mx-0.5"
                >
                  《隐私政策》
                </button>
              </span>
            </div>

            <button
              type="submit"
              disabled={loading || !agreed}
              className="w-full py-3 bg-gradient-to-r from-primary to-primary/80 text-white font-semibold rounded-xl hover:from-primary/90 hover:to-primary/70 focus:ring-2 focus:ring-primary/50 focus:ring-offset-2 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '处理中...' : (isRegister ? '注册' : '登录')}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => setIsRegister(!isRegister)}
              className="text-primary font-medium hover:text-primary/80 transition-colors flex items-center justify-center gap-2 mx-auto"
            >
              {isRegister ? (
                <>
                  <LogIn className="w-4 h-4" />
                  已有账号？立即登录
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  没有账号？立即注册
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {legalOpen && (
        <LegalModal type={legalOpen} onClose={() => setLegalOpen(null)} />
      )}
    </div>
  )
}