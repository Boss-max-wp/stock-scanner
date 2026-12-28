// 本機測試後端：所有讀寫都先通過 firestore.rules。給兩個瀏覽器模擬兩支手機用。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { Store } from '../../src/data/store.js'
import { makeAuthorize } from './rules-engine.js'

const root = path.resolve(import.meta.dirname, '../..')
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json' }
export function start(port = 5180) {
  const store = new Store(makeAuthorize(fs.readFileSync(`${root}/firestore.rules`, 'utf8')))
  const ver = (p) => JSON.stringify(store.docs.get(p) ?? null)
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    if (!url.pathname.startsWith('/api')) {
      let f = path.join(root, 'dist-sim', url.pathname)
      if (!f.startsWith(path.join(root, 'dist-sim')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = `${root}/dist-sim/index.html`
      res.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' })
      return res.end(fs.readFileSync(f))
    }
    const uid = url.searchParams.get('as')
    let body = ''
    for await (const c of req) body += c
    const { op, p, w, ops, pre } = JSON.parse(body)
    try {
      let out = null
      if (op === 'get') out = { doc: store.get(uid, p) || null, ver: ver(p) }
      else if (op === 'list' || op === 'query') out = store.list(uid, p, w || [])
      else {
        if (pre?.some(([q, v]) => ver(q) !== v)) throw Object.assign(new Error('aborted'), { code: 'aborted' })
        store.commit(uid, ops)
      }
      res.end(JSON.stringify({ out }))
    } catch (e) { res.end(JSON.stringify({ err: e.code || e.message, msg: e.message })) }
  })
  return new Promise((ok) => server.listen(port, () => ok({ store, close: () => { server.closeAllConnections(); server.close() } })))
}
