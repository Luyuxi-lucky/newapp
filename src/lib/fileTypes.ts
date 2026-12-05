// 按扩展名判断文件类别，供图标、预览、在线编辑使用

export type FileCategory = 'folder' | 'image' | 'video' | 'audio' | 'text' | 'pdf' | 'other'

const IMAGE = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.bmp', '.ico', '.tiff']
const VIDEO = ['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv', '.flv', '.wmv', '.m4v']
const AUDIO = ['.mp3', '.wav', '.flac', '.aac', '.wma', '.m4a', '.ape']
const TEXT = [
  '.txt',
  '.md',
  '.json',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.css',
  '.html',
  '.xml',
  '.csv',
  '.sql',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.go',
  '.rs',
  '.sh',
  '.yml',
  '.yaml',
  '.log',
  '.ini'
]

export function extensionOf(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx >= 0 ? name.slice(idx).toLowerCase() : ''
}

export function getCategory(name: string, type: 'file' | 'folder'): FileCategory {
  if (type === 'folder') return 'folder'
  const ext = extensionOf(name)
  if (IMAGE.includes(ext)) return 'image'
  if (VIDEO.includes(ext)) return 'video'
  if (AUDIO.includes(ext)) return 'audio'
  if (TEXT.includes(ext)) return 'text'
  if (ext === '.pdf') return 'pdf'
  return 'other'
}

export function isPreviewable(name: string, type: 'file' | 'folder'): boolean {
  const category = getCategory(name, type)
  return ['image', 'video', 'audio', 'text', 'pdf'].includes(category)
}

// 可在线编辑的只有纯文本类
export function isEditable(name: string): boolean {
  return getCategory(name, 'file') === 'text'
}

export function formatSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(2))} ${units[i]}`
}

export function formatDate(value: string): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
