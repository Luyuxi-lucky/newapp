import { create } from 'zustand'

export interface Message {
  id: string
  senderId: string
  receiverId: string
  content: string
  createdAt: string
}

export interface ChatWindow {
  friendId: string
  friendNickname: string
  messages: Message[]
  isOpen: boolean
}

interface ChatState {
  windows: Map<string, ChatWindow>
  addWindow: (friendId: string, friendNickname: string) => void
  removeWindow: (friendId: string) => void
  addMessage: (friendId: string, message: Message) => void
  setMessages: (friendId: string, messages: Message[]) => void
  toggleWindow: (friendId: string) => void
}

const useChatStore = create<ChatState>((set) => ({
  windows: new Map(),
  addWindow: (friendId, friendNickname) => set((state) => {
    const newWindows = new Map(state.windows)
    newWindows.set(friendId, {
      friendId,
      friendNickname,
      messages: [],
      isOpen: true
    })
    return { windows: newWindows }
  }),
  removeWindow: (friendId) => set((state) => {
    const newWindows = new Map(state.windows)
    newWindows.delete(friendId)
    return { windows: newWindows }
  }),
  addMessage: (friendId, message) => set((state) => {
    const newWindows = new Map(state.windows)
    const window = newWindows.get(friendId)
    if (window) {
      window.messages.push(message)
      newWindows.set(friendId, window)
    }
    return { windows: newWindows }
  }),
  setMessages: (friendId, messages) => set((state) => {
    const newWindows = new Map(state.windows)
    const window = newWindows.get(friendId)
    if (window) {
      window.messages = messages
      newWindows.set(friendId, window)
    }
    return { windows: newWindows }
  }),
  toggleWindow: (friendId) => set((state) => {
    const newWindows = new Map(state.windows)
    const window = newWindows.get(friendId)
    if (window) {
      window.isOpen = !window.isOpen
      newWindows.set(friendId, window)
    }
    return { windows: newWindows }
  })
}))

export default useChatStore