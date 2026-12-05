// 极简 tar 读写：备份时把数据库和云盘文件打成一个包，避免引入额外依赖
const BLOCK = 512

function writeOctal(buf: Buffer, offset: number, length: number, value: number) {
  const str = value.toString(8).padStart(length - 1, '0')
  buf.write(str, offset, 'ascii')
  buf[offset + length - 1] = 0
}

function buildHeader(name: string, size: number, mode: number): Buffer {
  const header = Buffer.alloc(BLOCK, 0)
  header.write(name, 0, 100, 'utf-8')
  writeOctal(header, 100, 8, mode)
  writeOctal(header, 108, 8, 0)
  writeOctal(header, 116, 8, 0)
  writeOctal(header, 124, 12, size)
  writeOctal(header, 136, 12, Math.floor(Date.now() / 1000))
  header.write('        ', 148, 'ascii') // 计算校验和时先把校验位当空格
  header[156] = '0'.charCodeAt(0) // 普通文件
  header.write('ustar\0', 257, 'ascii')
  header.write('00', 263, 'ascii')

  let sum = 0
  for (let i = 0; i < BLOCK; i++) sum += header[i]
  header.write(sum.toString(8).padStart(6, '0'), 148, 'ascii')
  header[154] = 0
  header[155] = 0x20
  return header
}

function pad(data: Buffer): Buffer {
  const rest = data.length % BLOCK
  return rest === 0 ? data : Buffer.concat([data, Buffer.alloc(BLOCK - rest, 0)])
}

export interface TarEntry {
  name: string
  data: Buffer
}

export function createTar(entries: TarEntry[]): Buffer {
  const parts: Buffer[] = []
  for (const entry of entries) {
    parts.push(buildHeader(entry.name, entry.data.length, 0o644))
    parts.push(pad(entry.data))
  }
  parts.push(Buffer.alloc(BLOCK * 2, 0)) // 结束标记
  return Buffer.concat(parts)
}

export function extractTar(buf: Buffer): TarEntry[] {
  const entries: TarEntry[] = []
  let offset = 0

  while (offset + BLOCK <= buf.length) {
    const header = buf.subarray(offset, offset + BLOCK)
    const name = header.toString('utf-8', 0, 100).replace(/\0.*$/, '')
    if (!name) break

    const sizeStr = header.toString('ascii', 124, 136).replace(/\0.*$/, '').trim()
    const size = parseInt(sizeStr, 8) || 0
    offset += BLOCK

    const data = buf.subarray(offset, offset + size)
    entries.push({ name, data: Buffer.from(data) })
    offset += Math.ceil(size / BLOCK) * BLOCK
  }

  return entries
}
