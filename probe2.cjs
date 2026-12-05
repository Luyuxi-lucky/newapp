// 临时诊断：原生 sqlite3 backup 的 step/finish 行为，测完删除
const sqlite3 = require('sqlite3')
const path = require('path')
const os = require('os')
const fs = require('fs')

const src = path.join(os.tmpdir(), 'p2-' + Date.now() + '.sqlite')
const db = new sqlite3.Database(src)
db.serialize(() => {
  db.run('CREATE TABLE t(x)')
  db.run('INSERT INTO t VALUES (1)')
})

setTimeout(async () => {
  const dst = src + '.bak'
  console.log('typeof db.backup =', typeof db.backup)
  const b = db.backup(dst)
  const proto = Object.getPrototypeOf(b)
  console.log('backup proto methods =', Object.getOwnPropertyNames(proto))
  console.log('typeof b.step =', typeof b.step, '| typeof b.finish =', typeof b.finish)
  try {
    const r = await b.step(-1)
    console.log('step(-1) returned =', JSON.stringify(r), '(type=' + typeof r + ')')
    const f = await b.finish()
    console.log('finish returned =', JSON.stringify(f))
    console.log('dst exists =', fs.existsSync(dst), 'size =', fs.existsSync(dst) ? fs.statSync(dst).size : 0)
  } catch (e) {
    console.log('ERROR:', e.message)
  }
  db.close()
  ;[src, dst].forEach((f) => fs.existsSync(f) && fs.unlinkSync(f))
}, 200)
