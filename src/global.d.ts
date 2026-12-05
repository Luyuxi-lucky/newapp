// 渲染进程通过 preload 暴露的 Electron 能力（仅在 Electron 客户端存在，浏览器下为 undefined）
export interface BackupInfo {
  name: string
  size: number
  mtime: number
}

export interface ElectronAPI {
  saveBackup: (arrayBuffer: ArrayBuffer, filename?: string) => Promise<{ success: boolean; filename?: string; message?: string }>
  listBackups: () => Promise<BackupInfo[]>
  openBackupFolder: () => Promise<void>
  deleteBackup: (filename: string) => Promise<void>
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}

export {}
