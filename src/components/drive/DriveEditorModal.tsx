import { useEffect, useState } from 'react'
import { X, Loader2, Save } from 'lucide-react'
import { DriveFile, getFileContent, saveFileContent } from '../../lib/driveApi'

interface Props {
  file: DriveFile | null
  onClose: () => void
  onSaved: () => void
}

export default function DriveEditorModal({ file, onClose, onSaved }: Props) {
  const [content, setContent] = useState('')
  const [original, setOriginal] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!file) return
    setLoading(true)
    setError('')
    getFileContent(file.id)
      .then((data) => {
        setContent(data.content)
        setOriginal(data.content)
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false))
  }, [file])

  if (!file) return null

  const dirty = content !== original

  const handleSave = async () => {
    setSaving(true)
    setError('')
    try {
      await saveFileContent(file.id, content)
      setOriginal(content)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl h-[80vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-800 truncate">{file.name}</h3>
            <p className="text-xs text-gray-400">在线编辑{dirty ? ' · 未保存' : ''}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={handleSave}
              disabled={saving || loading || !dirty}
              className="flex items-center gap-1.5 px-3 py-2 bg-accent text-white text-sm font-medium rounded-xl hover:opacity-90 disabled:opacity-50 transition-all"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              保存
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

        {error && <div className="px-5 py-2 text-sm text-red-500 bg-red-50">{error}</div>}

        <div className="flex-1 p-4 bg-gray-50 overflow-hidden">
          {loading ? (
            <div className="h-full flex items-center justify-center text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              spellCheck={false}
              className="w-full h-full resize-none font-mono text-xs leading-5 text-gray-700 bg-white rounded-xl p-4 outline-none border border-gray-100 focus:border-accent transition-all"
            />
          )}
        </div>
      </div>
    </div>
  )
}
