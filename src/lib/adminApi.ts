// 管理员接口：用 /admin 页面输入的密码换取独立管理员 token，
// 与聊天账号体系完全分离（localStorage 里单独存 adminToken）。

const ADMIN_TOKEN_KEY = 'adminToken'

export function getAdminToken(): string {
  return localStorage.getItem(ADMIN_TOKEN_KEY) || ''
}

export function setAdminToken(token: string) {
  localStorage.setItem(ADMIN_TOKEN_KEY, token)
}

export function clearAdminToken() {
  localStorage.removeItem(ADMIN_TOKEN_KEY)
}

export function hasAdminToken(): boolean {
  return !!getAdminToken()
}

export interface AdminUser {
  id: string
  nickname: string
  createdAt: string
  points: number
  memberExpiresAt: string
  isVip: boolean
  uploadCountToday: number
  aiChatCount: number
  banned: boolean
}

export interface AiSettings {
  source: 'admin' | 'env' | 'none'
  masked: string
  configured: boolean
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAdminToken()
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {})
    }
  })
  const data = await res.json().catch(() => null)
  if (res.status === 401 || res.status === 403) {
    clearAdminToken()
  }
  if (!res.ok || !data || data.success === false) {
    throw new Error((data && data.message) || `请求失败(${res.status})`)
  }
  return data as T
}

export async function adminLogin(password: string): Promise<void> {
  const data = await adminRequest<{ token: string }>('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  })
  setAdminToken(data.token)
}

export function listUsers(): Promise<{ users: AdminUser[] }> {
  return adminRequest('/users')
}

export function setVip(userId: string, days: number) {
  return adminRequest(`/users/${userId}/vip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ days })
  })
}

export function revokeVip(userId: string) {
  return adminRequest(`/users/${userId}/vip/revoke`, { method: 'POST' })
}

export function adjustPoints(userId: string, delta: number) {
  return adminRequest(`/users/${userId}/points`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delta })
  })
}

export function banUser(userId: string) {
  return adminRequest(`/users/${userId}/ban`, { method: 'POST' })
}

export function unbanUser(userId: string) {
  return adminRequest(`/users/${userId}/unban`, { method: 'POST' })
}

export function getSettings(): Promise<{ ai: AiSettings }> {
  return adminRequest('/settings')
}

export function saveAiKey(apiKey: string) {
  return adminRequest('/settings/ai', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey })
  })
}

export function changeAdminPassword(oldPassword: string, newPassword: string) {
  return adminRequest('/settings/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPassword, newPassword })
  })
}

// 数据备份走运维口令：管理员 token 直接可用
export async function downloadBackup(): Promise<Blob> {
  const res = await fetch('/api/backup/download', {
    headers: { Authorization: `Bearer ${getAdminToken()}` }
  })
  if (!res.ok) throw new Error(`备份失败(${res.status})`)
  return res.blob()
}

export async function restoreBackup(file: File): Promise<void> {
  const res = await fetch('/api/backup/restore', {
    method: 'POST',
    headers: { Authorization: `Bearer ${getAdminToken()}` },
    body: file
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) {
    throw new Error((data && data.message) || `恢复失败(${res.status})`)
  }
}
