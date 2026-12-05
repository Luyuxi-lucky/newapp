const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('path')
const backupStore = require('./backup-store.cjs')

// 后端定位前端构建产物（打包后位于 asar 内，__dirname 仍可读取）
process.env.APP_ROOT = __dirname
// 打包后数据库放到用户数据目录，避免安装目录不可写导致数据无法保存
if (app.isPackaged) {
  process.env.DB_PATH = path.join(app.getPath('userData'), 'database.sqlite')
}

// 集中式部署：设置 CHAT_SERVER_URL（如 http://192.168.1.10:3001）时，本实例作为纯客户端
// 连接共享服务器，不再启动本地后端；未设置则为自托管模式，本机起后端并连接本机。
const SERVER_URL = process.env.CHAT_SERVER_URL
const APP_URL = SERVER_URL || 'http://127.0.0.1:3001'

// 仅在「本机自托管」模式下默认开启代码运行（AI 生成的 C++ 在本机编译执行）。
// 这是用户自己的桌面环境，风险可控；连接远程服务器或公网部署时保持关闭，
// 除非你明确在环境变量里设了 ALLOW_CODE_RUN=true。
if (!SERVER_URL && !process.env.ALLOW_CODE_RUN) {
  process.env.ALLOW_CODE_RUN = 'true'
}

// 本地备份保留份数，可通过 BACKUP_KEEP 调整，默认 30 份，自动轮转清理更旧的
const BACKUP_KEEP = parseInt(process.env.BACKUP_KEEP || '30', 10) || 30

// 惰性获取：app.getPath('userData') 需在 app ready 之后调用
function getBackupsDir() {
  return path.join(app.getPath('userData'), 'backups')
}

let mainWindow

function startBackend() {
  // 修正路径：后端编译产物在 api/dist/server.js
  require(path.join(__dirname, './api/dist/server.js'))
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  })
  // 通过同源地址加载页面，保证 /api 与 socket.io 相对地址可用（自托管或共享服务器均可）
  mainWindow.loadURL(APP_URL)
  mainWindow.webContents.openDevTools()

  mainWindow.on('closed', function () {
    mainWindow = null
  })
}

// 备份相关 IPC：仅 Electron 客户端可用，浏览器下 window.electronAPI 为 undefined
ipcMain.handle('backup:save', (_event, arrayBuffer) => {
  try {
    const name = backupStore.saveBackup(getBackupsDir(), arrayBuffer, BACKUP_KEEP)
    return { success: true, filename: name }
  } catch (e) {
    return { success: false, message: String((e && e.message) || e) }
  }
})

ipcMain.handle('backup:list', () => backupStore.listBackups(getBackupsDir()))

ipcMain.handle('backup:openFolder', async () => {
  backupStore.listBackups(getBackupsDir()) // 确保目录存在
  await shell.openPath(getBackupsDir())
})

ipcMain.handle('backup:delete', (_event, filename) => {
  backupStore.deleteBackup(getBackupsDir(), filename)
})

app.whenReady().then(async () => {
  if (!SERVER_URL) {
    startBackend()
    // 等待1.2秒，等后端HTTP端口监听完成
    await new Promise((resolve) => setTimeout(resolve, 1200))
  }
  createWindow()
})

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', function () {
  if (mainWindow === null) {
    createWindow()
  }
})
