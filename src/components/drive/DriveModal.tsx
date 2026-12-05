import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X,
  Folder,
  FolderOpen,
  File,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  Upload,
  Download,
  Search,
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  Eye,
  ArrowLeft,
  Loader2,
  HardDrive,
  Crown,
  Star,
  AlertCircle,
  UploadCloud
} from 'lucide-react'
import {
  DriveFile,
  QuotaInfo,
  getQuota,
  listFiles,
  searchFiles,
  createFolder,
  uploadFile,
  downloadFile,
  renameFile,
  deleteFile,
  redeemQuota
} from '../../lib/driveApi'
import { getCategory, formatSize, formatDate, extensionOf } from '../../lib/fileTypes'
import DrivePreviewModal from './DrivePreviewModal'
import DriveEditorModal from './DriveEditorModal'

interface Props {
  isOpen: boolean
  onClose: () => void
}

interface Crumb {
  id: string | null
  name: string
}

interface UploadTask {
  name: string
  percent: number
  error?: string
}

function FileIcon({ file }: { file: DriveFile }) {
  const category = getCategory(file.name, file.type)
  if (category === 'folder') return <Folder className="w-5 h-5 text-accent" />
  if (category === 'image') return <FileImage className="w-5 h-5 text-blue-500" />
  if (category === 'video') return <FileVideo className="w-5 h-5 text-purple-500" />
  if (category === 'audio') return <FileAudio className="w-5 h-5 text-pink-500" />
  if (category === 'text') return <FileText className="w-5 h-5 text-emerald-600" />
  if (category === 'pdf') return <FileArchive className="w-5 h-5 text-red-500" />
  return <File className="w-5 h-5 text-gray-400" />
}

export default function DriveModal({ isOpen, onClose }: Props) {
  const [files, setFiles] = useState<DriveFile[]>([])
  const [folders, setFolders] = useState<DriveFile[]>([])
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: null, name: '全部文件' }])
  const [keyword, setKeyword] = useState('')
  const [searchMode, setSearchMode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [quota, setQuota] = useState<QuotaInfo | null>(null)
  const [uploads, setUploads] = useState<UploadTask[]>([])
  const [previewFile, setPreviewFile] = useState<DriveFile | null>(null)
  const [editFile, setEditFile] = useState<DriveFile | null>(null)
  const [prompt, setPrompt] = useState<{ mode: 'create' | 'rename'; file?: DriveFile } | null>(null)
  const [promptValue, setPromptValue] = useState('')
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const currentFolderId = crumbs[crumbs.length - 1].id

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => setToast(null), 2600)
  }

  const loadQuota = useCallback(async () => {
    try {
      setQuota(await getQuota())
    } catch {
      // 配额展示失败不影响主流程
    }
  }, [])

  // 积分兑换：100 积分换 500MB 空间
  const [redeeming, setRedeeming] = useState(false)
  const doRedeem = async () => {
    if (redeeming) return
    setRedeeming(true)
    try {
      const r = await redeemQuota()
      setQuota(r.quota)
      showToast('ok', r.message || '兑换成功')
    } catch (e) {
      showToast('err', (e as Error).message)
    } finally {
      setRedeeming(false)
    }
  }

  const loadFolders = useCallback(async () => {
    try {
      const data = await searchFiles('')
      setFolders(data.files.filter((f) => f.type === 'folder'))
    } catch {
      // 侧边栏树加载失败可忽略
    }
  }, [])

  const loadFiles = useCallback(async (parentId: string | null) => {
    setLoading(true)
    try {
      const data = await listFiles(parentId)
      setFiles(data.files)
    } catch (e) {
      showToast('err', (e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    setSearchMode(false)
    setKeyword('')
    setCrumbs([{ id: null, name: '全部文件' }])
    loadFiles(null)
    loadFolders()
    loadQuota()
  }, [isOpen, loadFiles, loadFolders, loadQuota])

  const openFolder = (folder: DriveFile) => {
    setSearchMode(false)
    setKeyword('')
    setCrumbs((prev) => [...prev, { id: folder.id, name: folder.name }])
    loadFiles(folder.id)
  }

  const gotoCrumb = (index: number) => {
    const target = crumbs[index]
    setSearchMode(false)
    setKeyword('')
    setCrumbs(crumbs.slice(0, index + 1))
    loadFiles(target.id)
  }

  const goUp = () => {
    if (crumbs.length <= 1) return
    gotoCrumb(crumbs.length - 2)
  }

  const refresh = () => {
    if (searchMode) return runSearch()
    loadFiles(currentFolderId)
    loadFolders()
    loadQuota()
  }

  const runSearch = async () => {
    const text = keyword.trim()
    if (!text) {
      setSearchMode(false)
      loadFiles(currentFolderId)
      return
    }
    setLoading(true)
    setSearchMode(true)
    try {
      const data = await searchFiles(text)
      setFiles(data.files)
    } catch (e) {
      showToast('err', (e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  // 上传：逐个上传并显示进度
  const doUpload = async (list: File[], parentId: string | null) => {
    const candidates = list.filter((f) => f.size > 0 || f.type === '')
    if (!candidates.length) return

    setUploads(candidates.map((f) => ({ name: f.name, percent: 0 })))
    for (let i = 0; i < candidates.length; i++) {
      const file = candidates[i]
      try {
        await uploadFile(file, parentId, (percent) =>
          setUploads((prev) => prev.map((u, idx) => (idx === i ? { ...u, percent } : u)))
        )
        setUploads((prev) => prev.map((u, idx) => (idx === i ? { ...u, percent: 100 } : u)))
      } catch (e) {
        setUploads((prev) =>
          prev.map((u, idx) => (idx === i ? { ...u, error: (e as Error).message } : u))
        )
      }
    }
    loadFiles(parentId)
    loadFolders()
    loadQuota()
    window.setTimeout(() => setUploads([]), 1800)
  }

  // 文件夹上传：按相对路径重建目录结构
  const doUploadFolder = async (list: File[]) => {
    const parentId = currentFolderId
    const map = new Map<string, string | null>()
    setUploads([])
    try {
      for (const file of list) {
        const rel = (file as any).webkitRelativePath as string
        const parts = rel.split('/')
        if (parts.length <= 1) continue
        const dirKey = parts.slice(0, -1).join('/')
        let folderId = map.get(dirKey)
        if (folderId === undefined) {
          const parentKey = parts.slice(0, -2).join('/')
          const parentFolderId = parentKey ? map.get(parentKey) ?? parentId : parentId
          await createFolder(parts[parts.length - 2], parentFolderId)
          const refreshed = await listFiles(parentFolderId)
          const created = refreshed.files.find(
            (f) => f.type === 'folder' && f.name === parts[parts.length - 2]
          )
          folderId = created ? created.id : null
          map.set(dirKey, folderId)
        }
        if (folderId) {
          setUploads((prev) => [...prev, { name: file.name, percent: 0 }])
          try {
            await uploadFile(file, folderId, (percent) =>
              setUploads((prev) => {
                const idx = prev.findIndex((u) => u.name === file.name && u.percent === 0)
                if (idx < 0) return prev
                const next = [...prev]
                next[idx] = { ...next[idx], percent }
                return next
              })
            )
          } catch (e) {
            showToast('err', `${file.name}：${(e as Error).message}`)
          }
        }
      }
      showToast('ok', '文件夹上传完成')
    } catch (e) {
      showToast('err', (e as Error).message)
    } finally {
      loadFiles(parentId)
      loadFolders()
      loadQuota()
      window.setTimeout(() => setUploads([]), 1800)
    }
  }

  const confirmPrompt = async () => {
    const value = promptValue.trim()
    if (!value || !prompt) return
    try {
      if (prompt.mode === 'create') {
        await createFolder(value, currentFolderId)
        showToast('ok', '文件夹已创建')
      } else if (prompt.file) {
        await renameFile(prompt.file.id, value)
        showToast('ok', '重命名成功')
      }
      setPrompt(null)
      refresh()
    } catch (e) {
      showToast('err', (e as Error).message)
    }
  }

  const handleDelete = async (file: DriveFile) => {
    if (!window.confirm(`确定删除「${file.name}」？文件夹会连同内部文件一起删除。`)) return
    try {
      await deleteFile(file.id)
      showToast('ok', '已删除')
      refresh()
    } catch (e) {
      showToast('err', (e as Error).message)
    }
  }

  if (!isOpen) return null

  const usedPercent = quota ? Math.min(100, (quota.used / quota.total) * 100) : 0

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm px-0 sm:px-4">
      <div className="bg-white w-full max-w-full sm:max-w-5xl h-full sm:h-[86vh] rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* 顶栏 */}
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-accent" />
            <h2 className="text-lg font-bold text-gray-800">智能云盘</h2>
            {quota?.vip && (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-600 text-xs font-medium rounded-full">
                <Crown className="w-3 h-3" /> VIP
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1 text-xs text-gray-500">
              <Star className="w-3.5 h-3.5 text-accent" />
              积分 {quota?.points ?? 0}
            </div>
            <button
              onClick={onClose}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="关闭"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 空间占用 */}
        <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5 gap-2">
            <span className="truncate">
              已用 {formatSize(quota?.used ?? 0)} / {formatSize(quota?.total ?? 0)}
              {quota
                ? quota.bonus > 0
                  ? `（${quota.vip ? 'VIP 10G' : '普通 1G'} + 兑换 ${formatSize(quota.bonus)}）`
                  : `（${quota.vip ? 'VIP 10G' : '普通 1G'}）`
                : ''}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span>
                今日上传 {quota?.uploadToday ?? 0}/{quota?.uploadMaxPerDay ?? 0}
              </span>
              <button
                onClick={doRedeem}
                disabled={redeeming || (quota?.points ?? 0) < 100}
                title={
                  (quota?.points ?? 0) < 100
                    ? `积分不足（当前 ${quota?.points ?? 0}，需要 100）`
                    : '用 100 积分兑换 500MB 云盘空间'
                }
                className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {redeeming ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Star className="w-3 h-3" />
                )}
                100 积分兑 500MB
              </button>
            </div>
          </div>
          <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-accent to-amber-600 transition-all"
              style={{ width: `${usedPercent}%` }}
            />
          </div>
        </div>

        {/* 工具栏 */}
        <div className="px-5 py-3 flex flex-wrap items-center gap-2 border-b border-gray-100">
          <button
            onClick={goUp}
            disabled={crumbs.length <= 1 || searchMode}
            className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg disabled:opacity-40 transition-all"
            title="返回上一级"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1 text-sm text-gray-600 min-w-0 flex-1">
            {crumbs.map((crumb, index) => (
              <span key={`${crumb.id || 'root'}-${index}`} className="flex items-center gap-1">
                {index > 0 && <span className="text-gray-300">/</span>}
                <button
                  onClick={() => gotoCrumb(index)}
                  className={`px-1.5 py-0.5 rounded-md hover:bg-gray-100 truncate max-w-[120px] ${
                    index === crumbs.length - 1 ? 'font-medium text-gray-800' : 'text-gray-500'
                  }`}
                >
                  {crumb.name}
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 rounded-xl">
              <Search className="w-4 h-4 text-gray-400" />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                placeholder="搜索文件"
                className="w-28 sm:w-36 bg-transparent text-sm outline-none placeholder:text-gray-400"
              />
            </div>
            <button
              onClick={() => {
                setPrompt({ mode: 'create' })
                setPromptValue('新建文件夹')
              }}
              className="flex items-center gap-1 px-3 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-xl hover:bg-gray-200 transition-all"
            >
              <Plus className="w-4 h-4" /> 文件夹
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-3 py-2 bg-accent text-white text-sm font-medium rounded-xl hover:opacity-90 transition-all"
            >
              <Upload className="w-4 h-4" /> 上传
            </button>
            <button
              onClick={() => folderInputRef.current?.click()}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="上传整个文件夹"
            >
              <UploadCloud className="w-4 h-4" />
            </button>
            <button
              onClick={refresh}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="刷新"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = Array.from(e.target.files || [])
            e.target.value = ''
            doUpload(list, currentFolderId)
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-expect-error 目录选择是非标准属性，主流浏览器支持
          webkitdirectory="true"
          className="hidden"
          onChange={(e) => {
            const list = Array.from(e.target.files || [])
            e.target.value = ''
            doUploadFolder(list)
          }}
        />

        {/* 内容区 */}
        <div className="flex-1 flex overflow-hidden">
          {/* 文件夹树 */}
          <aside className="w-44 border-r border-gray-100 py-3 px-2 overflow-auto hidden md:block">
            <p className="px-2 mb-2 text-xs font-medium text-gray-400">文件夹</p>
            {folders.length === 0 && <p className="px-2 text-xs text-gray-300">暂无文件夹</p>}
            {folders.map((folder) => (
              <button
                key={folder.id}
                onClick={() => openFolder(folder)}
                className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-gray-600 rounded-lg hover:bg-gray-100 transition-all text-left"
                title={folder.name}
              >
                <FolderOpen className="w-4 h-4 text-accent shrink-0" />
                <span className="truncate">{folder.name}</span>
              </button>
            ))}
          </aside>

          {/* 文件列表 */}
          <div className="flex-1 overflow-auto px-4 py-3">
            {uploads.length > 0 && (
              <div className="mb-3 space-y-2">
                {uploads.map((task, index) => (
                  <div key={`${task.name}-${index}`} className="px-3 py-2 bg-gray-50 rounded-xl">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600 truncate max-w-[70%]">{task.name}</span>
                      <span className={task.error ? 'text-red-500' : 'text-gray-400'}>
                        {task.error ? task.error : `${task.percent}%`}
                      </span>
                    </div>
                    <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all"
                        style={{ width: `${task.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {loading ? (
              <div className="h-40 flex items-center justify-center text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : files.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-gray-400 gap-2">
                <Folder className="w-12 h-12 text-gray-200" />
                <p className="text-sm">{searchMode ? '没有找到匹配的文件' : '这里还是空的'}</p>
                {!searchMode && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 px-4 py-2 bg-accent text-white text-sm rounded-xl hover:opacity-90 transition-all"
                  >
                    上传第一个文件
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                {files.map((file) => (
                  <div
                    key={file.id}
                    className="group flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-all"
                  >
                    <button
                      onClick={() => (file.type === 'folder' ? openFolder(file) : setPreviewFile(file))}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <FileIcon file={file} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-700 truncate">{file.name}</p>
                        <p className="text-xs text-gray-400">
                          {file.type === 'folder'
                            ? '文件夹'
                            : `${formatSize(file.size)} · ${extensionOf(file.name) || '无扩展名'}`}
                          {searchMode ? ` · ${formatDate(file.created_at)}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
                      {file.type === 'file' && (
                        <>
                          <button
                            onClick={() => setPreviewFile(file)}
                            className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg"
                            title="预览"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => downloadFile(file.id, file.name).catch(() => showToast('err', '下载失败'))}
                            className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg"
                            title="下载"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {getCategory(file.name, file.type) === 'text' && (
                            <button
                              onClick={() => setEditFile(file)}
                              className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg"
                              title="在线编辑"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                      <button
                        onClick={() => {
                          setPrompt({ mode: 'rename', file })
                          setPromptValue(file.name)
                        }}
                        className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg"
                        title="重命名"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(file)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 提示 */}
        {toast && (
          <div
            className={`absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl text-sm text-white shadow-lg ${
              toast.type === 'ok' ? 'bg-emerald-500' : 'bg-red-500'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {toast.type === 'ok' ? <Eye className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {toast.text}
            </span>
          </div>
        )}
      </div>

      {/* 新建/重命名 */}
      {prompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5">
            <h3 className="font-semibold text-gray-800 mb-3">
              {prompt.mode === 'create' ? '新建文件夹' : '重命名'}
            </h3>
            <input
              autoFocus
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && confirmPrompt()}
              className="w-full px-3 py-2 bg-gray-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-accent/40"
            />
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setPrompt(null)}
                className="px-4 py-2 bg-gray-100 text-gray-600 text-sm rounded-xl hover:bg-gray-200 transition-all"
              >
                取消
              </button>
              <button
                onClick={confirmPrompt}
                className="px-4 py-2 bg-accent text-white text-sm rounded-xl hover:opacity-90 transition-all"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}

      <DrivePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      <DriveEditorModal
        file={editFile}
        onClose={() => setEditFile(null)}
        onSaved={() => {
          showToast('ok', '已保存')
          refresh()
        }}
      />
    </div>
  )
}
