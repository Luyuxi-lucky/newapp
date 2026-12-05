import db from '../database.js'

// sqlite3 是回调式 API，这里统一包一层 Promise，云盘相关逻辑用 async/await 写起来更清楚
export function all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err: Error | null, rows: T[]) => (err ? reject(err) : resolve(rows)))
  })
}

export function get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err: Error | null, row: T) => (err ? reject(err) : resolve(row)))
  })
}

export function run(sql: string, params: any[] = []): Promise<{ changes: number }> {
  return new Promise((resolve, reject) => {
    // 用普通 function 拿 this.changes，调用方可据此判断条件更新是否真的命中
    db.run(sql, params, function (this: any, err: Error | null) {
      if (err) reject(err)
      else resolve({ changes: this.changes || 0 })
    })
  })
}
