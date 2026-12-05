import { Router, Request, Response } from 'express'
import { spawn, ChildProcess } from 'child_process'
import { randomUUID } from 'crypto'
import { tmpdir } from 'os'
import { join } from 'path'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'fs'

const router = Router()

// 代码运行是高危操作：默认关闭，只有显式设置 ALLOW_CODE_RUN=true 才启用。
// 在 Render 等公网环境强烈建议保持关闭（且 Linux 环境未必装了 g++），
// 本地 / Electron 客户端可以打开。
const CODE_RUN_ENABLED = process.env.ALLOW_CODE_RUN === 'true'
const COMPILE_TIMEOUT_MS = 15000
const RUN_TIMEOUT_MS = 10000
const MAX_CODE_BYTES = 64 * 1024
const MAX_OUTPUT_BYTES = 100 * 1024

// 支持运行的语言：C/C++ 走 g++ 编译，Python 直接解释执行
const CPP_LANGS = new Set(['cpp', 'c++', 'cxx', 'cc', 'c'])
const PY_LANGS = new Set(['python', 'python3', 'py'])

interface RunResult {
  success: boolean
  language?: string
  compileError?: string
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut?: boolean
  message?: string
}

function trim(buf: Buffer): string {
  let s = buf.toString('utf8')
  if (Buffer.byteLength(s, 'utf8') > MAX_OUTPUT_BYTES) {
    s = s.slice(0, 20000) + '\n…(输出过长，已截断)'
  }
  return s
}

// 跨平台执行一个进程，带超时自动 kill
function exec(
  cmd: string,
  args: string[],
  timeoutMs: number,
  cwd?: string
): Promise<{ stdout: string; stderr: string; code: number | null; timedOut: boolean }> {
  return new Promise((resolve) => {
    let child: ChildProcess
    try {
      child = spawn(cmd, args, { cwd, windowsHide: true })
    } catch (e) {
      resolve({ stdout: '', stderr: (e as Error).message, code: null, timedOut: false })
      return
    }

    let stdout = Buffer.alloc(0)
    let stderr = Buffer.alloc(0)
    let done = false

    const timer = setTimeout(() => {
      if (done) return
      done = true
      try {
        child.kill('SIGKILL')
        // Windows 下 kill 可能不彻底，尽量杀掉进程树
        if (process.platform === 'win32') {
          try {
            spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { windowsHide: true })
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* ignore */
      }
      resolve({ stdout: trim(stdout), stderr: trim(stderr) + '\n(运行超时，已终止)', code: null, timedOut: true })
    }, timeoutMs)

    child.stdout?.on('data', (d: Buffer) => {
      stdout = Buffer.concat([stdout, d])
    })
    child.stderr?.on('data', (d: Buffer) => {
      stderr = Buffer.concat([stderr, d])
    })
    child.on('error', (err) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({ stdout: trim(stdout), stderr: trim(stderr) + '\n' + err.message, code: null, timedOut: false })
    })
    child.on('close', (code) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve({ stdout: trim(stdout), stderr: trim(stderr), code, timedOut: false })
    })
  })
}

router.post('/', async (req: Request, res: Response) => {
  if (!CODE_RUN_ENABLED) {
    return res.json({
      success: false,
      message:
        '代码运行功能未启用。Electron 本机客户端默认已开启；浏览器/开发模式请在启动服务前设置环境变量 ALLOW_CODE_RUN=true。公网服务器请勿开启（会允许任意用户在服务器上执行代码）。'
    })
  }

  try {
    const code = String(req.body?.code ?? '')
    const language = String(req.body?.language ?? 'cpp').toLowerCase()

    const isCpp = CPP_LANGS.has(language)
    const isPython = PY_LANGS.has(language)
    if (!isCpp && !isPython) {
      return res.json({ success: false, message: `暂不支持运行 ${language}，目前支持 C/C++ 和 Python` })
    }
    if (!code.trim()) {
      return res.json({ success: false, message: '代码为空' })
    }
    if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      return res.json({ success: false, message: '代码过长（上限 64KB）' })
    }

    const workDir = join(tmpdir(), `coderun-${randomUUID()}`)
    mkdirSync(workDir, { recursive: true })

    const isWin = process.platform === 'win32'
    const result: RunResult = { success: false, stdout: '', stderr: '', exitCode: null }

    try {
      // Python：直接解释执行，无需编译
      if (isPython) {
        const pyFile = 'main.py'
        writeFileSync(join(workDir, pyFile), code, 'utf8')
        const pyCmd = isWin ? 'python' : 'python3'
        const run = await exec(pyCmd, ['-u', pyFile], RUN_TIMEOUT_MS, workDir)
        result.success = !run.timedOut
        result.stdout = run.stdout
        result.stderr = run.stderr
        result.exitCode = run.code
        result.timedOut = run.timedOut
        if (run.timedOut) result.message = `运行超时（${RUN_TIMEOUT_MS / 1000} 秒）`
        return res.json(result)
      }

      const srcName = 'main.cpp'
      const outName = isWin ? 'main.exe' : 'main'
      writeFileSync(join(workDir, srcName), code, 'utf8')

      // 1) 编译：-static-libgcc -static-libstdc++ 避免运行时找不到 DLL
      const compile = await exec(
        'g++',
        ['-std=c++17', '-O2', '-static-libgcc', '-static-libstdc++', '-o', outName, srcName],
        COMPILE_TIMEOUT_MS,
        workDir
      )
      if (compile.code !== 0) {
        result.compileError = compile.stderr || compile.stdout || '编译失败'
        result.message = '编译失败'
        return res.json(result)
      }

      // 2) 运行
      const run = await exec(`./${outName}`, [], RUN_TIMEOUT_MS, workDir)
      result.success = !run.timedOut
      result.stdout = run.stdout
      result.stderr = run.stderr
      result.exitCode = run.code
      result.timedOut = run.timedOut
      if (run.timedOut) result.message = `运行超时（${RUN_TIMEOUT_MS / 1000} 秒）`
      return res.json(result)
    } finally {
      try {
        if (existsSync(workDir)) rmSync(workDir, { recursive: true, force: true })
      } catch {
        /* ignore */
      }
    }
  } catch (e) {
    console.error('代码运行失败:', e)
    res.status(500).json({ success: false, message: '运行出错：' + (e as Error).message })
  }
})

export default router
