import { useState } from 'react'
import { Copy, Check, Play, Loader2 } from 'lucide-react'
import { runCode, isRunnable, RunResult } from '../lib/codeRun'

interface Props {
  code: string
  lang?: string
  complete: boolean
}

export default function CodeBlock({ code, lang, complete }: Props) {
  const [copied, setCopied] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<RunResult | null>(null)

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* ignore */
    }
  }

  const onRun = async () => {
    setRunning(true)
    setResult(null)
    try {
      const r = await runCode(code, lang)
      setResult(r)
    } catch (e) {
      setResult({ success: false, stdout: '', stderr: '', exitCode: null, message: (e as Error).message })
    } finally {
      setRunning(false)
    }
  }

  const showRun = complete && isRunnable(lang || '')

  return (
    <div className="my-2 rounded-lg overflow-hidden bg-gray-900 text-gray-100 shadow-sm">
      <div className="flex items-center justify-between px-3 py-1.5 bg-gray-800">
        <span className="text-[11px] font-medium text-gray-300">
          {lang ? lang.toUpperCase() : 'CODE'}
          {!complete && <span className="ml-2 text-amber-400">生成中…</span>}
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={onCopy}
            className="flex items-center gap-1 px-2 py-1 text-[11px] text-gray-300 hover:text-white hover:bg-gray-700 rounded transition-all"
            title="复制代码"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copied ? '已复制' : '复制'}
          </button>
          {showRun && (
            <button
              onClick={onRun}
              disabled={running}
              className="flex items-center gap-1 px-2 py-1 text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-all disabled:opacity-50"
              title="编译并运行"
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              {running ? '运行中' : '运行'}
            </button>
          )}
        </div>
      </div>

      <pre className="text-xs font-mono overflow-x-auto p-3 m-0 whitespace-pre text-gray-100 leading-relaxed">
        {code}
      </pre>

      {result && (
        <div className="border-t border-gray-700 bg-gray-950 px-3 py-2 text-xs font-mono space-y-1">
          {result.message && (
            <div className="text-amber-300">{result.message}</div>
          )}
          {result.compileError && (
            <div className="text-red-300 whitespace-pre-wrap break-all">{result.compileError}</div>
          )}
          {result.stdout && (
            <div className="text-emerald-300 whitespace-pre-wrap break-all">{result.stdout}</div>
          )}
          {result.stderr && !result.compileError && (
            <div className="text-amber-300 whitespace-pre-wrap break-all">{result.stderr}</div>
          )}
          {!result.message && !result.compileError && result.exitCode !== null && (
            <div className="text-gray-500 text-[11px]">进程退出码：{result.exitCode}</div>
          )}
        </div>
      )}
    </div>
  )
}
