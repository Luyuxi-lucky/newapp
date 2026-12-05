import { useEffect, useRef, useState } from 'react'
import { X, Send, Sparkles, Loader2, Crown } from 'lucide-react'
import { aiChatStream, aiHistory, aiQuota, AiQuota } from '../lib/driveApi'
import { parseMessage } from '../lib/parseMessage'
import CodeBlock from './CodeBlock'

interface Props {
  isOpen: boolean
  onClose: () => void
}

interface ChatItem {
  role: 'user' | 'ai'
  content: string
}

export default function AIChatPanel({ isOpen, onClose }: Props) {
  const [items, setItems] = useState<ChatItem[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [quota, setQuota] = useState<AiQuota | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    window.setTimeout(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
    }, 30)
  }

  // 打开面板时加载永久保存的对话历史和剩余次数
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    ;(async () => {
      try {
        const [history, q] = await Promise.all([aiHistory(), aiQuota()])
        if (cancelled) return
        setItems(history.map((h) => ({ role: h.role, content: h.content })))
        setQuota(q)
        scrollToBottom()
      } catch {
        // 历史/配额读取失败不阻塞使用
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isOpen])

  const quotaLeft = quota ? quota.remaining : null

  const send = async () => {
    const text = input.trim()
    if (!text || loading) return
    if (quotaLeft !== null && quotaLeft <= 0) return
    setInput('')
    setItems((prev) => [...prev, { role: 'user', content: text }, { role: 'ai', content: '' }])
    setLoading(true)
    scrollToBottom()

    try {
      await aiChatStream(
        text,
        (chunk) => {
          setItems((prev) => {
            const next = [...prev]
            const last = next[next.length - 1]
            if (last && last.role === 'ai') next[next.length - 1] = { ...last, content: last.content + chunk }
            return next
          })
          scrollToBottom()
        },
        (q) => setQuota(q)
      )
    } catch (e) {
      const message = (e as Error).message
      setItems((prev) => {
        const next = [...prev]
        const last = next[next.length - 1]
        if (last && last.role === 'ai' && !last.content) {
          next[next.length - 1] = { role: 'ai', content: `请求失败：${message}` }
        }
        return next
      })
      // 次数用尽时刷新配额，界面立刻变成不可发送
      aiQuota().then(setQuota).catch(() => {})
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  // 把 AI 回复拆成普通文本和代码块分别渲染，代码块带复制/运行按钮
  const renderAi = (content: string) => {
    const segments = parseMessage(content)
    return segments.map((seg, i) => {
      if (seg.type === 'code') {
        return <CodeBlock key={i} code={seg.content} lang={seg.lang} complete={seg.complete} />
      }
      return (
        <span key={i} className="whitespace-pre-wrap break-words">
          {seg.content}
        </span>
      )
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm px-0 sm:px-4">
      <div className="bg-white w-full max-w-full sm:max-w-2xl h-full sm:h-[80vh] rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-bold text-gray-800">AI 助手</h2>
            {quota && (
              <span
                className={`flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-full ${
                  quota.vip
                    ? 'bg-amber-50 text-amber-600'
                    : quota.remaining > 0
                      ? 'bg-gray-100 text-gray-500'
                      : 'bg-red-50 text-red-500'
                }`}
                title="AI 对话次数（累计）"
              >
                {quota.vip && <Crown className="w-3 h-3" />}
                {quota.used}/{quota.limit}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 overflow-auto px-4 py-3 space-y-3 bg-gray-50">
          {items.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-2">
              <Sparkles className="w-10 h-10 text-gray-200" />
              <p className="text-sm">问我任何编程问题，我可以直接生成代码</p>
            </div>
          )}
          {items.map((item, index) => (
            <div key={index} className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm break-words ${
                  item.role === 'user'
                    ? 'bg-accent text-white rounded-br-md whitespace-pre-wrap'
                    : 'bg-white text-gray-700 rounded-bl-md shadow-sm'
                }`}
              >
                {item.role === 'ai'
                  ? item.content
                    ? renderAi(item.content)
                    : loading && <Loader2 className="w-4 h-4 animate-spin" />
                  : item.content}
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-gray-100">
          {quotaLeft !== null && quotaLeft <= 0 ? (
            <div className="px-4 py-3 bg-red-50 rounded-xl text-xs text-red-500 text-center">
              对话次数已用完（{quota?.used}/{quota?.limit}），开通 VIP 可提升到 50 次
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
                placeholder="描述你的需求，例如：写一个实时时钟网页"
                className="flex-1 px-3 py-2 bg-gray-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-accent/40"
              />
              <button
                onClick={send}
                disabled={loading || !input.trim()}
                className="p-2.5 bg-accent text-white rounded-xl hover:opacity-90 disabled:opacity-40 transition-all"
                title="发送"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          )}
          {quotaLeft !== null && quotaLeft > 0 && (
            <p className="mt-1.5 text-[11px] text-gray-400">
              剩余 {quotaLeft} 次 · 对话永久保存
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
