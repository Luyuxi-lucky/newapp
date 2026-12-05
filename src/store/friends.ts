import { create } from 'zustand'

export interface Friend {
  id: string
  nickname: string
  createdAt: string
}

export interface FriendRequest {
  id: string
  requester_id: string
  nickname: string
  createdAt: string
}

interface FriendsState {
  friends: Friend[]
  requests: FriendRequest[]
  setFriends: (friends: Friend[]) => void
  addFriend: (friend: Friend) => void
  setRequests: (requests: FriendRequest[]) => void
  removeRequest: (requesterId: string) => void
}

const useFriendsStore = create<FriendsState>((set) => ({
  friends: [],
  requests: [],
  setFriends: (friends) => set({ friends }),
  addFriend: (friend) => set((state) => ({ friends: [friend, ...state.friends] })),
  setRequests: (requests) => set({ requests }),
  removeRequest: (requesterId) => set((state) => ({
    requests: state.requests.filter(r => r.requester_id !== requesterId)
  }))
}))

export default useFriendsStore