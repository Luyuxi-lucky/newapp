// 临时冒烟：备份/恢复/权限端到端验证，测完删除
const fs = require('fs')
const path = require('path')
const os = require('os')
const BASE = 'http://127.0.0.1:3014'

const ids = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'chat-bk-ids.json'), 'utf8'))

async function login(nickname) {
  const res = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname, password: '123456' })
  })
  return res.json()
}

async function rawGet(p, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  return fetch(BASE + p, { headers })
}

async function jsonApi(p, method, token, body) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return res.json()
}

;(async () => {
  const pass = []
  const fail = []
  const check = (name, cond, extra) => {
    if (cond) pass.push(name)
    else fail.push(name + (extra ? ' -> ' + extra : ''))
  }

  const adminLogin = await login('bkAdmin')
  const normalLogin = await login('bkNormal')
  const adminTok = adminLogin.token
  const normalTok = normalLogin.token
  check('admin login isAdmin=true', adminLogin.user.isAdmin === true, JSON.stringify(adminLogin.user))
  check('normal login isAdmin=false', normalLogin.user.isAdmin === false, JSON.stringify(normalLogin.user))

  // 1. 管理员下载 → 200 + sqlite magic
  const dl = await rawGet('/api/backup/download', adminTok)
  check('admin download 200', dl.status === 200, 'status=' + dl.status)
  const buf = Buffer.from(await dl.arrayBuffer())
  const magic = buf.slice(0, 16).toString()
  check('download is sqlite file', magic === 'SQLite format 3\0', 'magic=' + JSON.stringify(magic))
  fs.writeFileSync(path.join(os.tmpdir(), 'chat-bk-snapshot.sqlite'), buf)
  console.log('snapshot saved, size=', buf.length)

  // 2. 非管理员下载 → 403
  const dl2 = await rawGet('/api/backup/download', normalTok)
  check('normal download 403', dl2.status === 403, 'status=' + dl2.status)

  // 3. 无 token → 401
  const dl3 = await rawGet('/api/backup/download', null)
  check('no-token download 401', dl3.status === 401, 'status=' + dl3.status)

  // 4. 写入一条消息，再用上面的快照恢复，验证消息消失（恢复真的覆盖了 DB）
  // 建立好友关系：admin 邀请 normal，normal 接受
  const invite = await jsonApi('/api/friends/invite', 'POST', adminTok, { friendId: ids.normalId })
  check('invite success', invite.success === true, JSON.stringify(invite))
  const accept = await jsonApi('/api/friends/accept', 'POST', normalTok, { friendId: ids.adminId })
  check('accept success', accept.success === true, JSON.stringify(accept))

  // admin 发消息给 normal
  const sent = await jsonApi('/api/messages/send', 'POST', adminTok, {
    receiverId: ids.normalId,
    content: 'restore-test-msg'
  })
  check('send msg success', sent.success === true, JSON.stringify(sent))

  // 确认消息存在
  const msgsBefore = await jsonApi('/api/messages?friendId=' + ids.normalId, 'GET', adminTok)
  const hasMsgBefore = JSON.stringify(msgsBefore).includes('restore-test-msg')
  check('msg exists before restore', hasMsgBefore)

  // 恢复
  const snap = fs.readFileSync(path.join(os.tmpdir(), 'chat-bk-snapshot.sqlite'))
  const rest = await fetch(BASE + '/api/backup/restore', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminTok}`, 'Content-Type': 'application/octet-stream' },
    body: snap
  })
  const restData = await rest.json()
  check('restore success', rest.status === 200 && restData.success === true, JSON.stringify(restData))

  // 恢复后消息应消失（回到快照时点）
  const msgsAfter = await jsonApi('/api/messages?friendId=' + ids.normalId, 'GET', adminTok)
  const hasMsgAfter = JSON.stringify(msgsAfter).includes('restore-test-msg')
  check('msg gone after restore', !hasMsgAfter, JSON.stringify(msgsAfter))

  // 5. 非管理员恢复 → 403
  const rest2 = await fetch(BASE + '/api/backup/restore', {
    method: 'POST',
    headers: { Authorization: `Bearer ${normalTok}`, 'Content-Type': 'application/octet-stream' },
    body: snap
  })
  check('normal restore 403', rest2.status === 403, 'status=' + rest2.status)

  // 6. 上传非 sqlite 文件 → 400
  const rest3 = await fetch(BASE + '/api/backup/restore', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminTok}`, 'Content-Type': 'application/octet-stream' },
    body: Buffer.from('this is not a sqlite file')
  })
  check('invalid file 400', rest3.status === 400, 'status=' + rest3.status)

  console.log('\n=== PASS ===')
  pass.forEach((p) => console.log('  +', p))
  console.log('=== FAIL ===')
  fail.forEach((f) => console.log('  -', f))
  console.log(`\n总计: ${pass.length} 通过, ${fail.length} 失败`)
  process.exit(fail.length ? 1 : 0)
})().catch((e) => {
  console.error('脚本异常:', e)
  process.exit(1)
})
