import { useState, useEffect, useRef } from 'react'
import { X, Send, Smile } from 'lucide-react'
import useAuthStore from '../store/auth'
import useChatStore from '../store/chat'
import type { Message } from '../store/chat'

interface ChatWindowProps {
  friendId: string
  friendNickname: string
  messages: Message[]
}

const EMOJIS = ['😀', '😂', '🤣', '😍', '🥰', '😎', '🤔', '😢', '😡', '👍', '👎', '🎉', '🔥', '⭐', '💯']

export default function ChatWindow({ friendId, friendNickname, messages }: ChatWindowProps) {
  const user = useAuthStore((state) => state.user)
  const [input, setInput] = useState('')
  const [showEmojis, setShowEmojis] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const addMessage = useChatStore((state) => state.addMessage)
  const removeWindow = useChatStore((state) => state.removeWindow)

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (user) {
      fetchWithAuth(`/api/messages/${user.id}/${friendId}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            useChatStore.getState().setMessages(friendId, data.messages)
          }
        })
    }
  }, [user, friendId])

  const handleSend = async () => {
    if (!input.trim() || !user) return

    try {
      const response = await fetchWithAuth('/api/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: user.id,
          receiverId: friendId,
          content: input
        })
      })

      const data = await response.json()
      if (data.success) {
        addMessage(friendId, data.message)
        setInput('')
      }
    } catch {
      console.error('发送消息失败')
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleEmojiClick = (emoji: string) => {
    setInput(input + emoji)
    setShowEmojis(false)
  }

  return (
    <div className="fixed inset-0 z-30 sm:inset-auto sm:bottom-4 sm:right-4 sm:w-96 bg-white sm:rounded-2xl shadow-2xl border border-gray-100 flex flex-col max-h-full sm:max-h-[70vh]">
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
        <h3 className="font-semibold text-gray-800">{friendNickname}</h3>
        <button
          onClick={() => removeWindow(friendId)}
          className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.senderId === user?.id ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] p-3 rounded-2xl ${
                msg.senderId === user?.id
                  ? 'bg-primary text-white rounded-tr-sm'
                  : 'bg-gray-100 text-gray-800 rounded-tl-sm'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
              <p
                className={`text-xs mt-1 ${
                  msg.senderId === user?.id ? 'text-white/60' : 'text-gray-500'
                }`}
              >
                {new Date(msg.createdAt).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 border-t border-gray-100">
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setShowEmojis(!showEmojis)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Smile className="w-5 h-5 text-gray-500" />
            </button>
            {showEmojis && (
              <div className="absolute bottom-full left-0 mb-2 p-3 bg-white rounded-xl shadow-lg border border-gray-100 grid grid-cols-5 gap-1">
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => handleEmojiClick(emoji)}
                    className="text-xl hover:bg-gray-100 rounded-lg p-1 transition-colors"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="输入消息..."
            className="flex-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="p-2 bg-primary hover:bg-primary/80 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  )
}