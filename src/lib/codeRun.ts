// 调用后端 C++ 编译运行接口
export interface RunResult {
  success: boolean
  compileError?: string
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut?: boolean
  message?: string
}

export async function runCode(
  code: string,
  language = 'cpp'
): Promise<RunResult> {
  const token = localStorage.getItem('token')
  const res = await fetch('/api/coderun', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ code, language })
  })
  const data = await res.json().catch(() => null)
  if (!data) throw new Error('运行请求失败')
  return data as RunResult
}

// 哪些语言标签显示「运行」按钮
export function isRunnable(lang: string): boolean {
  return ['cpp', 'c++', 'cxx', 'cc', 'c', 'python', 'python3', 'py'].includes(
    (lang || '').toLowerCase()
  )
}
