// 临时探测 sqlite3 6.x backup 正确用法，测完删除
const sqlite3 = require('sqlite3')
const path = require('path')
const os = require('os')
const fs = require('fs')

const src = path.join(os.tmpdir(), 'probe-src-' + Date.now() + '.sqlite')
const db = new sqlite3.Database(src)
db.serialize(() => {
  db.run('CREATE TABLE t(x)')
  for (let i = 0; i < 100; i++) db.run('INSERT INTO t VALUES (?)', ['row' + i])
})

setTimeout(async () => {
  // 方式 A：callback 形式
  const tA = src + '.A'
  await new Promise((res, rej) => db.backup(tA, (e) => (e ? rej(e) : res())))
  console.log('A (callback) size =', fs.statSync(tA).size)

  // 方式 B：step(-1) + finish
  const tB = src + '.B'
  const b = db.backup(tB)
  const more = await b.step(-1)
  await b.finish()
  console.log('B (step+finish) size =', fs.statSync(tB).size, 'more=', more)
  // 校验 B 的内容
  const vb = new sqlite3.Database(tB, sqlite3.OPEN_READONLY)
  vb.get('SELECT COUNT(*) c FROM t', (e, r) => {
    console.log('B row count =', r && r.c)
    vb.close()
    db.close()
    ;[src, tA, tB].forEach((f) => fs.existsSync(f) && fs.unlinkSync(f))
  })
}, 200)
