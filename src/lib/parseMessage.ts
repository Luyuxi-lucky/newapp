// 把 AI 返回的 Markdown 文本拆成「普通文本」和「代码块」两类片段，
// 用于在气泡里分别渲染（代码块带复制/运行按钮）。
export interface Segment {
  type: 'text' | 'code'
  lang?: string
  content: string
  complete: boolean // 代码块是否已闭合（流式输出时可能还没写完）
}

export function parseMessage(content: string): Segment[] {
  const segments: Segment[] = []
  const fence = '```'
  let i = 0

  while (i < content.length) {
    const idx = content.indexOf(fence, i)
    if (idx === -1) {
      if (i < content.length) {
        segments.push({ type: 'text', content: content.slice(i), complete: true })
      }
      break
    }

    if (idx > i) {
      segments.push({ type: 'text', content: content.slice(i, idx), complete: true })
    }

    const langStart = idx + 3
    const nl = content.indexOf('\n', langStart)
    const lang = (nl === -1 ? content.slice(langStart) : content.slice(langStart, nl))
      .trim()
      .toLowerCase()
    const codeStart = nl === -1 ? content.length : nl + 1
    const closeIdx = content.indexOf(fence, codeStart)

    if (closeIdx === -1) {
      // 流式输出中尚未闭合的代码块
      segments.push({ type: 'code', lang, content: content.slice(codeStart), complete: false })
      break
    }

    segments.push({ type: 'code', lang, content: content.slice(codeStart, closeIdx), complete: true })
    const after = closeIdx + 3
    i = content[after] === '\n' ? after + 1 : after
  }

  return segments
}
