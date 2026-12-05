import { useEffect, useState } from 'react'
import { X, Loader2, Gamepad2 } from 'lucide-react'

interface Props {
  isOpen: boolean
  onClose: () => void
}

// 方块大冒险内嵌窗口：同源 iframe 加载游戏页面，
// 游戏会用当前浏览器里的聊天 token 自动登录并同步云端存档。
export default function GameEmbed({ isOpen, onClose }: Props) {
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!isOpen) setLoaded(false)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="h-12 shrink-0 flex items-center justify-between px-4 bg-gray-900 text-white">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-medium">方块大冒险</span>
          <span className="text-[11px] text-gray-400">进度自动同步到云端</span>
        </div>
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs transition-all"
        >
          <X className="w-4 h-4" />
          退出游戏
        </button>
      </div>

      <div className="flex-1 relative bg-black">
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-3">
            <Loader2 className="w-8 h-8 animate-spin" />
            <p className="text-sm">正在加载游戏…</p>
          </div>
        )}
        <iframe
          src="/game/index.html"
          title="方块大冒险"
          className="w-full h-full border-0"
          allow="fullscreen; pointer-lock; autoplay; gamepad"
          onLoad={() => setLoaded(true)}
        />
      </div>
    </div>
  )
}
