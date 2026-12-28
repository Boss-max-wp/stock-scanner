// 本機測試用的前端資料層，介面和 src/data/firebase.js 相同。網址加 ?as=名字 就是用那個人登入。
export { NOW } from '../../src/data/store.js'
const q = new URLSearchParams(location.search)
const uid = q.get('as') || sessionStorage.getItem('as') || 'amy'
sessionStorage.setItem('as', uid)
const person = { uid, name: { amy: '小雨', bob: '小彰', eve: '外人' }[uid] || uid, email: `${uid}@example.com`, photo: null }
const api = async (body) => {
  const r = await (await fetch(`/api?as=${uid}`, { method: 'POST', body: JSON.stringify(body) })).json()
  if (r.err) throw Object.assign(new Error(r.msg), { code: r.err })
  return r.out
}
export const demo = null
export const watchAuth = (cb) => { cb(sessionStorage.getItem('out') ? null : person); return () => {} }
export const login = async () => { sessionStorage.removeItem('out'); location.reload() }
export const logout = async () => { sessionStorage.setItem('out', 1); location.reload() }
export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 20)
export const get = async (p) => (await api({ op: 'get', p })).doc
export const list = (p) => api({ op: 'list', p })
const fix = (ops) => ops.map(([o, p, d]) => [o, p, d && Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v instanceof Date ? v.getTime() : v]))])
export const write = (ops) => api({ op: 'commit', ops: fix(ops) })
function watch(body, cb, err) {
  // 測試用：每 150 毫秒問一次，模擬 Firestore 的即時監聽
  let last, stopped = false
  const tick = async () => {
    if (stopped) return
    try {
      const v = body.kind === 'doc' ? await get(body.p) : await api({ op: 'query', p: body.p, w: body.w })
      const s = JSON.stringify(v)
      if (!stopped && s !== last) { last = s; cb(v) }
    } catch (e) { if (!stopped) { stopped = true; err?.(e) } return }
    setTimeout(tick, 150)
  }
  tick()
  return () => { stopped = true }
}
export const watchDoc = (p, cb, err) => watch({ kind: 'doc', p }, cb, err)
export const watchQuery = (p, w, cb, err) => watch({ kind: 'col', p, w }, cb, err)
export async function transact(fn) {
  for (let n = 0; ; n++) {
    const ops = [], pre = []
    const r = await fn({
      get: async (p) => { const { doc, ver } = await api({ op: 'get', p }); pre.push([p, ver]); return doc },
      set: (p, d) => ops.push(['set', p, d]), update: (p, d) => ops.push(['update', p, d]),
    })
    if (!ops.length) return r
    try { await api({ op: 'commit', ops: fix(ops), pre }); return r } catch (e) { if (e.code !== 'aborted' || n > 4) throw e }
  }
}
