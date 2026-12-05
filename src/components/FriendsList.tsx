import { useEffect } from 'react'
import { User, Plus, Users, Bell, X } from 'lucide-react'
import useAuthStore from '../store/auth'
import useFriendsStore from '../store/friends'
import useChatStore from '../store/chat'

interface FriendsListProps {
  onOpenInvite: () => void
  onOpenRequests: () => void
  // 手机端以抽屉形式打开时的状态与关闭回调
  isOpen?: boolean
  onClose?: () => void
}

export default function FriendsList({ onOpenInvite, onOpenRequests, isOpen = false, onClose }: FriendsListProps) {
  const user = useAuthStore((state) => state.user)
  const friends = useFriendsStore((state) => state.friends)
  const requests = useFriendsStore((state) => state.requests)
  const addWindow = useChatStore((state) => state.addWindow)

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
    if (user) {
      fetchWithAuth(`/api/friends/${user.id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            useFriendsStore.getState().setFriends(data.friends)
          }
        })

      fetchWithAuth(`/api/friends/requests/${user.id}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            useFriendsStore.getState().setRequests(data.requests)
          }
        })
    }
  }, [user])

  const handleFriendClick = (friend: typeof friends[0]) => {
    addWindow(friend.id, friend.nickname)
  }

  return (
    <div
      className={`fixed md:static inset-y-0 left-0 z-40 w-72 bg-gray-900 text-white flex flex-col h-full transition-transform duration-300 md:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            好友列表
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenInvite}
              className="p-2 bg-primary hover:bg-primary/80 rounded-lg transition-colors"
              title="添加好友"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors md:hidden"
              title="关闭"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {requests.length > 0 && (
          <button
            onClick={onOpenRequests}
            className="w-full flex items-center justify-between bg-gray-800 hover:bg-gray-700 p-3 rounded-lg transition-colors"
          >
            <span className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-accent" />
              好友请求
            </span>
            <span className="bg-accent text-gray-900 text-sm font-bold px-2 py-1 rounded-full">
              {requests.length}
            </span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {friends.length === 0 ? (
          <div className="text-center text-gray-500 py-8">
            <User className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>暂无好友</p>
            <p className="text-sm mt-1">点击上方按钮添加好友</p>
          </div>
        ) : (
          friends.map(friend => (
            <button
              key={friend.id}
              onClick={() => handleFriendClick(friend)}
              className="w-full flex items-center gap-3 p-3 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors text-left"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-full flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{friend.nickname}</p>
                <p className="text-xs text-gray-500">在线</p>
              </div>
            </button>
          ))
        )}
      </div>

      <div className="p-4 border-t border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-accent to-amber-600 rounded-full flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <p className="font-medium">{user?.nickname}</p>
            <p className="text-xs text-gray-500">在线</p>
          </div>
        </div>
      </div>
    </div>
  )
}