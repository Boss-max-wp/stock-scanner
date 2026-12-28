import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Store, NOW } from '../src/data/store.js'
import { makeAuthorize } from './sim/rules-engine.js'

test('限定帳號：名單外、沒驗證 Email 的都不能用', () => {
  execFileSync('node', ['scripts/lock-rules.mjs'], { env: { ...process.env, ALLOWED_EMAILS: 'amy@example.com,bob@example.com' } })
  const store = new Store(makeAuthorize(fs.readFileSync('firestore.deploy.rules', 'utf8')))
  fs.unlinkSync('firestore.deploy.rules')
  const make = (uid, token) => store.commit({ uid, token }, [['set', `users/${uid}`, { name: uid, favorites: [], createdAt: NOW, updatedAt: NOW }]])
  make('amy', { email: 'amy@example.com', email_verified: true })
  assert.throws(() => make('eve', { email: 'eve@example.com', email_verified: true }), { code: 'permission-denied' })
  assert.throws(() => make('bob', { email: 'bob@example.com', email_verified: false }), { code: 'permission-denied' })
})
