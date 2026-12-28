import { test as t } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Store, NOW } from '../src/data/store.js'
import { makeAuthorize } from './sim/rules-engine.js'
import { scenarios } from './scenarios.js'

const authorize = makeAuthorize(fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'))
let store
const h = {
  NOW,
  as: (uid) => ({
    get: async (p) => store.get(uid, p), list: async (c, w) => store.list(uid, c, w), write: async (o) => store.commit(uid, o),
  }),
  ok: (p) => p,
  no: (p) => assert.rejects(p, (e) => { assert.equal(e.code, 'permission-denied'); return true }),
}
scenarios((name, fn) => t(name, () => { store = new Store(authorize); return fn() }), h)
