// 記憶體版的小型資料庫：給試玩版與本機測試用，正式網站不會用到。
export const NOW = { __now: true }
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const parent = (path) => path.slice(0, path.lastIndexOf('/'))
const matches = (d, [f, op, v]) => (op === '==' ? d[f] === v : (d[f] || []).includes(v))

export class Store {
  docs = new Map()
  subs = new Set()
  constructor(authorize = () => {}) { this.authorize = authorize }
  view = (uid, before = this.docs, after = this.docs, time = Date.now()) => ({ uid, before, after, time })
  withId = (path, d) => d && { ...clone(d), id: path.split('/').pop() }

  get(uid, path) {
    this.authorize('get', path, this.view(uid))
    return this.withId(path, this.docs.get(path))
  }
  list(uid, col, wheres = []) {
    this.authorize('list', col, { ...this.view(uid), wheres })
    return [...this.docs].filter(([p, d]) => parent(p) === col && wheres.every((w) => matches(d, w))).map(([p, d]) => this.withId(p, d))
  }
  commit(uid, ops) {
    const time = Date.now()
    const after = new Map(this.docs)
    const real = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) =>
      [k, v && v.__now ? time : v instanceof Date ? v.getTime() : clone(v)]))
    for (const [op, path, data] of ops) {
      if (op === 'delete') after.delete(path)
      else if (op === 'set') after.set(path, real(data))
      else {
        if (!after.has(path)) throw Object.assign(new Error(`not-found ${path}`), { code: 'not-found' })
        after.set(path, { ...after.get(path), ...real(data) })
      }
    }
    for (const [op, path] of ops)
      this.authorize(op === 'delete' ? 'delete' : this.docs.has(path) ? 'update' : 'create', path, this.view(uid, this.docs, after, time))
    this.docs = after
    this.subs.forEach((s) => s())
  }
  watch(run, cb, err = console.error) {
    let last
    const fire = () => {
      try {
        const v = run()
        const s = JSON.stringify(v)
        if (s !== last) { last = s; cb(v) }
      } catch (e) { this.subs.delete(fire); err(e) }
    }
    this.subs.add(fire)
    queueMicrotask(() => this.subs.has(fire) && fire())
    return () => this.subs.delete(fire)
  }
}
