import { useState, useEffect, useRef } from 'react'
import { Gamepad2, LogOut, HardDrive, Sparkles, Menu, Puzzle } from 'lucide-react'
import { io, Socket } from 'socket.io-client'
import useAuthStore from '../store/auth'
import useChatStore from '../store/chat'
import FriendsList from './FriendsList'
import ChatWindow from './ChatWindow'
import FriendInviteModal from './FriendInviteModal'
import FriendRequestsModal from './FriendRequestsModal'
import Game from './Game'
import GameEmbed from './GameEmbed'
import BackupManager from './BackupManager'
import DriveModal from './drive/DriveModal'
import AIChatPanel from './AIChatPanel'

export default function ChatApp() {
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [showRequestsModal, setShowRequestsModal] = useState(false)
  const [showGame, setShowGame] = useState(false)
  const [showBlockGame, setShowBlockGame] = useState(false)
  const [showDrive, setShowDrive] = useState(false)
  const [showAI, setShowAI] = useState(false)
  // 手机端好友列表以抽屉形式展示
  const [showFriends, setShowFriends] = useState(false)

  const logout = useAuthStore((state) => state.logout)
  const windows = useChatStore((state) => state.windows)
  const addMessage = useChatStore((state) => state.addMessage)

  const socketRef = useRef<Socket | null>(null)

  useEffect(() => {
    // 同源连接：页面从哪台服务器加载，socket 就连哪台，客户端无需配置即可连共享服务器
    socketRef.current = io()

    socketRef.current.on('connect', () => {
      // 用 token 认证，服务端校验通过后才建立 用户↔连接 映射，杜绝伪造 userId
      const token = localStorage.getItem('token')
      if (token) {
        socketRef.current?.emit('authenticate', token)
      }
    })

    socketRef.current.on('unauthorized', () => {
      console.warn('Socket 认证失败，请重新登录')
    })

    socketRef.current.on('new-message', (message) => {
      addMessage(message.senderId, message)
    })

    socketRef.current.on('friend-request-received', (data) => {
      console.log('Friend request received:', data)
      window.location.reload()
    })

    socketRef.current.on('friend-request-accepted', (data) => {
      console.log('Friend request accepted:', data)
      window.location.reload()
    })

    return () => {
      socketRef.current?.disconnect()
    }
  }, [addMessage])

  return (
    <div className="h-[100dvh] flex bg-gray-100">
      <FriendsList
        onOpenInvite={() => setShowInviteModal(true)}
        onOpenRequests={() => setShowRequestsModal(true)}
        isOpen={showFriends}
        onClose={() => setShowFriends(false)}
      />

      {/* 手机端抽屉遮罩 */}
      {showFriends && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setShowFriends(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-3 md:px-6 py-2.5 md:py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setShowFriends(true)}
              className="p-2 -ml-1 text-gray-600 hover:bg-gray-100 rounded-lg md:hidden"
              title="好友列表"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base md:text-xl font-bold text-gray-800 truncate">安全聊天</h1>
          </div>
          <div className="flex items-center gap-1.5 md:gap-4 shrink-0">
            <BackupManager />
            <button
              onClick={() => setShowDrive(true)}
              className="flex items-center gap-2 px-3 md:px-4 py-2 bg-gradient-to-r from-accent to-amber-600 text-white font-medium rounded-xl hover:opacity-90 transition-all"
              title="智能云盘"
            >
              <HardDrive className="w-5 h-5" />
              <span className="hidden sm:inline">智能云盘</span>
            </button>
            <button
              onClick={() => setShowAI(true)}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="AI 助手"
            >
              <Sparkles className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowGame(true)}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="小游戏"
            >
              <Puzzle className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowBlockGame(true)}
              className="flex items-center gap-2 px-3 md:px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-medium rounded-xl hover:opacity-90 transition-all"
              title="方块大冒险"
            >
              <Gamepad2 className="w-5 h-5" />
              <span className="hidden sm:inline">方块大冒险</span>
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-2 p-2 md:px-4 bg-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-300 transition-all"
              title="退出"
            >
              <LogOut className="w-5 h-5" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center">
          <div className="text-center text-gray-500">
            <div className="w-24 h-24 bg-gray-200 rounded-full mx-auto mb-4 flex items-center justify-center">
              <span className="text-4xl">💬</span>
            </div>
            <h2 className="text-xl font-semibold mb-2">开始聊天</h2>
            <p className="text-sm">从左侧列表选择好友，或添加新好友</p>
          </div>
        </main>
      </div>

      {Array.from(windows.values()).map((window) => (
        window.isOpen && (
          <ChatWindow
            key={window.friendId}
            friendId={window.friendId}
            friendNickname={window.friendNickname}
            messages={window.messages}
          />
        )
      ))}

      <FriendInviteModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
      />

      <FriendRequestsModal
        isOpen={showRequestsModal}
        onClose={() => setShowRequestsModal(false)}
      />

      <Game
        isOpen={showGame}
        onClose={() => setShowGame(false)}
      />

      <DriveModal isOpen={showDrive} onClose={() => setShowDrive(false)} />

      <GameEmbed isOpen={showBlockGame} onClose={() => setShowBlockGame(false)} />

      <AIChatPanel isOpen={showAI} onClose={() => setShowAI(false)} />
    </div>
  )
}