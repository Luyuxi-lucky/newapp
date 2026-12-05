import { X, Check, X as XIcon } from 'lucide-react'
import useAuthStore from '../store/auth'
import useFriendsStore from '../store/friends'

interface FriendRequestsModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function FriendRequestsModal({ isOpen, onClose }: FriendRequestsModalProps) {
  const user = useAuthStore((state) => state.user)
  const requests = useFriendsStore((state) => state.requests)
  const removeRequest = useFriendsStore((state) => state.removeRequest)
  const addFriend = useFriendsStore((state) => state.addFriend)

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

  const handleAccept = async (requesterId: string, nickname: string) => {
    if (!user) return

    try {
      const response = await fetchWithAuth('/api/friends/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, requesterId })
      })

      const data = await response.json()
      if (data.success) {
        removeRequest(requesterId)
        addFriend({ id: requesterId, nickname, createdAt: new Date().toISOString() })
      }
    } catch {
      console.error('接受好友请求失败')
    }
  }

  const handleReject = async (requesterId: string) => {
    if (!user) return

    try {
      await fetchWithAuth('/api/friends/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, requesterId })
      })

      removeRequest(requesterId)
    } catch {
      console.error('拒绝好友请求失败')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-800">好友请求</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {requests.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p>暂无好友请求</p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map(request => (
              <div
                key={request.id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-xl"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-full flex items-center justify-center">
                    <span className="text-white font-semibold">{request.nickname[0]}</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">{request.nickname}</p>
                    <p className="text-xs text-gray-500">请求添加好友</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleAccept(request.requester_id, request.nickname)}
                    className="p-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors"
                    title="接受"
                  >
                    <Check className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => handleReject(request.requester_id)}
                    className="p-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors"
                    title="拒绝"
                  >
                    <XIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}