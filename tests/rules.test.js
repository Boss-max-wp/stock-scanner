// 官方 Firestore 模擬器版本：npm run test:rules
import { test as t, before, after, beforeEach } from 'node:test'
import fs from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, collection, query, where, getDoc, getDocs, writeBatch, serverTimestamp } from 'firebase/firestore'
import { scenarios } from './scenarios.js'

let env
before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-jizhang', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') } }) })
beforeEach(() => env.clearFirestore())
after(() => env.cleanup())
// 每個人只開一條連線，不然每次讀寫都重連會很慢
const open = new Map()
const fsOf = (uid) => {
  if (!open.has(uid)) open.set(uid, (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore())
  return open.get(uid)
}
const NOW = Symbol('now')
scenarios(t, {
  NOW, ok: assertSucceeds, no: assertFails,
  as: (uid) => ({
    get: async (p) => getDoc(doc(fsOf(uid), p)),
    list: async (c, w = []) => getDocs(query(collection(fsOf(uid), c), ...w.map((x) => where(...x)))),
    write: async (ops) => {
      const f = fsOf(uid), b = writeBatch(f)
      for (const [op, p, d] of ops) d
        ? b[op](doc(f, p), Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === NOW ? serverTimestamp() : v])))
        : b.delete(doc(f, p))
      return b.commit()
    },
  }),
})
