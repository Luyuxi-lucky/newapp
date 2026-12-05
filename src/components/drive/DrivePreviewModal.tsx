import { useEffect, useState } from 'react'
import { X, Loader2, Download, AlertCircle } from 'lucide-react'
import { DriveFile, fetchPreviewUrl, getFileContent, downloadFile } from '../../lib/driveApi'
import { getCategory, formatSize } from '../../lib/fileTypes'

interface Props {
  file: DriveFile | null
  onClose: () => void
}

export default function DrivePreviewModal({ file, onClose }: Props) {
  const [url, setUrl] = useState<string | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!file) return
    let revoked: string | null = null
    let cancelled = false
    setLoading(true)
    setError('')
    setUrl(null)
    setText(null)

    const category = getCategory(file.name, file.type)

    if (category === 'text') {
      getFileContent(file.id)
        .then((data) => {
          if (!cancelled) setText(data.content)
        })
        .catch((e) => !cancelled && setError((e as Error).message))
        .finally(() => !cancelled && setLoading(false))
    } else {
      fetchPreviewUrl(file.id)
        .then((objectUrl) => {
          revoked = objectUrl
          if (cancelled) return
          setUrl(objectUrl)
        })
        .catch((e) => !cancelled && setError((e as Error).message))
        .finally(() => !cancelled && setLoading(false))
    }

    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [file])

  if (!file) return null
  const category = getCategory(file.name, file.type)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-800 truncate">{file.name}</h3>
            <p className="text-xs text-gray-400">{formatSize(file.size)}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => downloadFile(file.id, file.name).catch(() => setError('下载失败'))}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="下载"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-all"
              title="关闭"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-gray-50">
          {loading && (
            <div className="h-40 flex items-center justify-center text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          )}
          {!loading && error && (
            <div className="h-40 flex flex-col items-center justify-center text-red-500 gap-2">
              <AlertCircle className="w-6 h-6" />
              <span className="text-sm">{error}</span>
            </div>
          )}
          {!loading && !error && category === 'text' && (
            <pre className="text-xs text-gray-700 whitespace-pre-wrap break-words font-mono bg-white rounded-xl p-4 min-h-[200px]">
              {text}
            </pre>
          )}
          {!loading && !error && category === 'image' && url && (
            <img src={url} alt={file.name} className="max-w-full max-h-[60vh] mx-auto rounded-xl" />
          )}
          {!loading && !error && category === 'video' && url && (
            <video src={url} controls className="max-w-full max-h-[60vh] mx-auto rounded-xl" />
          )}
          {!loading && !error && category === 'audio' && url && (
            <audio src={url} controls className="w-full" />
          )}
          {!loading && !error && category === 'pdf' && url && (
            <iframe src={url} title={file.name} className="w-full h-[60vh] rounded-xl" />
          )}
          {!loading && !error && category === 'other' && (
            <div className="h-40 flex flex-col items-center justify-center text-gray-400 gap-2">
              <span className="text-sm">该类型暂不支持在线预览</span>
              <button
                onClick={() => downloadFile(file.id, file.name)}
                className="px-4 py-2 bg-accent text-white text-sm rounded-xl hover:opacity-90 transition-all"
              >
                下载到本地
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
