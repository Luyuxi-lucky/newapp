const { contextBridge, ipcRenderer } = require('electron')

// 仅暴露最小必要的能力给渲染进程，避免开启 nodeIntegration
contextBridge.exposeInMainWorld('electronAPI', {
  // 把下载到的备份二进制存到本地 userData/backups，并轮转保留最近若干份
  saveBackup: (arrayBuffer, filename) => ipcRenderer.invoke('backup:save', arrayBuffer, filename),
  // 列出本地已保存的备份
  listBackups: () => ipcRenderer.invoke('backup:list'),
  // 在系统文件管理器中打开备份目录
  openBackupFolder: () => ipcRenderer.invoke('backup:openFolder'),
  // 删除指定本地备份
  deleteBackup: (filename) => ipcRenderer.invoke('backup:delete', filename)
})
