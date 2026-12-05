import { useEffect } from 'react'
import AuthForm from './components/AuthForm'
import ChatApp from './components/ChatApp'
import AdminPage from './components/AdminPage'
import useAuthStore, { initializeAuth } from './store/auth'

// 管理员后台是独立页面，不依赖聊天账号登录
const isAdminRoute = window.location.pathname.replace(/\/+$/, '') === '/admin'

export default function App() {
  useEffect(() => {
    initializeAuth()
  }, [])

  const isLoggedIn = useAuthStore((state) => state.isLoggedIn)

  if (isAdminRoute) {
    return <AdminPage />
  }

  return isLoggedIn ? <ChatApp /> : <AuthForm />
}
