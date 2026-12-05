// 云盘接口封装：统一带 JWT，路径与后端 /api/drive 对齐

export interface DriveFile {
  id: string
  name: string
  parent_id: string | null
  type: 'file' | 'folder'
  size: number
  md5?: string
  created_at: string
  updated_at: string
}

export interface QuotaInfo {
  used: number
  total: number
  bonus: number
  vip: boolean
  remaining: number
  points: number
  memberExpiresAt: string
  uploadMaxPerDay: number
  uploadToday: number
}

function authHeader(): Record<string, string> {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/drive${path}`, {
    ...init,
    headers: { ...authHeader(), ...(init.headers || {}) }
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.success === false) {
    throw new Error((data && data.message) || `请求失败(${res.status})`)
  }
  return data as T
}

export function getQuota(): Promise<QuotaInfo> {
  return request<QuotaInfo>('/quota')
}

// 积分兑换空间：100 积分换 500MB
export async function redeemQuota(): Promise<{ success: boolean; message: string; quota: QuotaInfo }> {
  const res = await fetch('/api/drive/redeem-quota', { method: 'POST', headers: authHeader() })
  const data = await res.json().catch(() => null)
  if (!data) throw new Error('兑换失败')
  if (!res.ok || !data.success) throw new Error(data.message || '兑换失败')
  return data
}

export function listFiles(parentId: string | null): Promise<{ files: DriveFile[] }> {
  return request(`/files${parentId ? `?parentId=${encodeURIComponent(parentId)}` : ''}`)
}

export function searchFiles(keyword: string): Promise<{ files: DriveFile[] }> {
  return request(`/files/search?keyword=${encodeURIComponent(keyword)}`)
}

export function createFolder(name: string, parentId: string | null) {
  return request('/files/folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parentId })
  })
}

// 用 XHR 上传，才能拿到进度
export function uploadFile(
  file: File,
  parentId: string | null,
  onProgress?: (percent: number) => void
): Promise<{ file: DriveFile; pointsEarned: number; isDuplicate: boolean }> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    if (parentId) form.append('parentId', parentId)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/drive/files/upload')
    const token = localStorage.getItem('token')
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300 && data.success !== false) resolve(data)
        else reject(new Error(data.message || '上传失败'))
      } catch {
        reject(new Error('上传失败'))
      }
    }
    xhr.onerror = () => reject(new Error('网络错误，上传失败'))
    xhr.send(form)
  })
}

export async function downloadFile(fileId: string, fileName: string): Promise<void> {
  const res = await fetch(`/api/drive/files/${fileId}/download`, { headers: authHeader() })
  if (!res.ok) throw new Error('下载失败')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// 预览内容需要鉴权，先取 blob 再转成本地 URL
export async function fetchPreviewUrl(fileId: string): Promise<string> {
  const res = await fetch(`/api/drive/files/${fileId}/preview`, { headers: authHeader() })
  if (!res.ok) throw new Error('预览失败')
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}

export function getFileContent(fileId: string): Promise<{ content: string }> {
  return request(`/files/${fileId}/content`)
}

export function saveFileContent(fileId: string, content: string) {
  return request(`/files/${fileId}/content`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content })
  })
}

export function renameFile(fileId: string, name: string) {
  return request(`/files/${fileId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  })
}

export function deleteFile(fileId: string) {
  return request(`/files/${fileId}`, { method: 'DELETE' })
}

// AI 对话（流式）
export async function aiChatStream(
  message: string,
  onChunk: (text: string) => void,
  onQuota?: (q: AiQuota) => void
): Promise<void> {
  const res = await fetch('/api/ai/chat/stream', {
    method: 'POST',
    headers: { ...authHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message })
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error((data && data.message) || 'AI 服务请求失败')
  }
  if (!res.body) throw new Error('AI 服务请求失败')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      try {
        const payload = JSON.parse(line.slice(6))
        if (payload.content) onChunk(payload.content)
        if (payload.quota && onQuota) onQuota(payload.quota)
      } catch {
        // 忽略不完整分片
      }
    }
  }
}

export interface AiQuota {
  used: number
  limit: number
  remaining: number
  vip: boolean
}

export interface AiHistoryItem {
  id: string
  role: 'user' | 'ai'
  content: string
  createdAt: string
}

// 读取永久保存的 AI 对话历史
export async function aiHistory(): Promise<AiHistoryItem[]> {
  const res = await fetch('/api/ai/history', { headers: authHeader() })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error((data && data.message) || '读取历史失败')
  return data.messages as AiHistoryItem[]
}

// 读取 AI 对话剩余次数
export async function aiQuota(): Promise<AiQuota> {
  const res = await fetch('/api/ai/quota', { headers: authHeader() })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.success) throw new Error((data && data.message) || '读取配额失败')
  return { used: data.used, limit: data.limit, remaining: data.remaining, vip: data.vip }
}
