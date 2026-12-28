// 試玩版：假資料，全部放在記憶體，重新整理就還原。可以切換成兩個人看看各自的畫面。
import { Store, NOW as N } from './store.js'
import { today, monthOf, shiftMonth } from '../lib/format.js'
import { splitByWeight } from '../lib/calc.js'

export const NOW = N
const store = new Store()
const people = {
  me: { uid: 'me', name: '小彰', email: 'demo-a@example.com', photo: null },
  gf: { uid: 'gf', name: '小雨', email: 'demo-b@example.com', photo: null },
}
let who = 'me'
let n = 0
const authSubs = new Set()
export const demo = {
  people: Object.values(people),
  current: () => who,
  switchTo(uid) { who = uid; authSubs.forEach((f) => f(people[who])) },
}

const M = monthOf(today()), P = shiftMonth(M, -1)
const put = (path, d) => store.docs.set(path, { createdAt: ++n, updatedAt: n, rev: 1, ...d })
const ledger = (id, type, name, ownerUid, members, x = {}) => put(`ledgers/${id}`, {
  type, name, ownerUid, members, share: true, goal: 0, ratio: null, names: Object.fromEntries(members.map((m) => [m, people[m].name])), ...x })
const entry = (lid, type, amount, date, item, category, x = {}) => {
  const paidBy = x.paidBy || 'me'
  const weights = x.weights || null
  put(`ledgers/${lid}/entries/x${++n}`, { type, amount, date, item, category, note: '', paidBy, accountId: null, to: null, toAccountId: null,
    split: weights && splitByWeight(amount, weights, paidBy), splitMode: weights ? 'equal' : null, weights, createdBy: paidBy, ...x })
}
const half = { weights: { me: 1, gf: 1 } }
for (const p of ['me', 'gf']) {
  const o = p === 'me' ? 'gf' : 'me'
  put(`users/${p}`, { name: people[p].name, favorites: [{ type: 'expense', item: '早餐', category: '餐飲' }] })
  put(`links/${p}`, { partner: o, partnerName: people[o].name, code: 'demo' })
  put(`users/${p}/accounts/cash`, { name: '現金', kind: 'cash', opening: 3000, archived: false })
  put(`users/${p}/accounts/bank`, { name: p === 'me' ? '郵局' : '銀行', kind: 'bank', opening: 25000, archived: false })
  ledger(`p-${p}`, 'personal', '我的帳本', p, [p])
}
ledger('s', 'shared', '我們的帳本', 'me', ['me', 'gf'])
ledger('v', 'savings', '日本旅遊基金', 'me', ['me', 'gf'], { goal: 60000 })
entry('p-me', 'income', 12000, `${M}-05`, '打工薪水', '兼職', { accountId: 'bank' })
entry('p-me', 'expense', 85, `${M}-06`, '早餐', '餐飲', { accountId: 'cash' })
entry('p-me', 'expense', 1290, `${M}-08`, '外套', '購物', { accountId: 'bank' })
entry('p-me', 'expense', 500, `${P}-20`, '加油', '交通', { accountId: 'cash' })
entry('p-gf', 'expense', 320, `${M}-07`, '咖啡豆', '餐飲', { paidBy: 'gf', accountId: 'cash' })
entry('s', 'expense', 1351, `${M}-09`, '全聯買菜', '日用品', { ...half, accountId: 'cash' })
entry('s', 'expense', 480, `${M}-12`, '晚餐', '餐飲', { paidBy: 'gf', accountId: 'cash', weights: { me: 1 }, splitMode: 'advance' })
entry('v', 'deposit', 8000, `${M}-05`, '', '', { accountId: 'bank' })
entry('v', 'deposit', 6000, `${M}-06`, '', '', { paidBy: 'gf', accountId: 'bank' })
put('users/me/debts/d1', { kind: 'loan', dir: 'lent', person: '阿凱', amount: 1500, total: null, myShare: null, category: '', date: `${M}-03`, note: '演唱會門票',
  accountId: 'bank', repayments: [{ id: '1', amount: 500, date: `${M}-10`, accountId: 'cash' }] })
put('users/me/debts/d2', { kind: 'bill', dir: 'owed', person: '小杰', amount: 500, total: 1000, myShare: 500, category: '餐飲', date: `${M}-11`, note: '火鍋', accountId: null, repayments: [] })

put('summaries/gf', { partner: 'me', bank: 19000, cash: 2200, savings: 6000 })
for (let i = 1; i < 6; i++) {
  const m = shiftMonth(M, -i)
  entry('p-me', 'income', 9000 + i * 700, `${m}-05`, '打工薪水', '兼職', { accountId: '' })
  entry('p-me', 'expense', 2600 + ((i * 1370) % 3100), `${m}-15`, '生活開銷', '餐飲', { accountId: '' })
}
entry('p-me', 'expense', 420, `${M}-10`, '看電影', '娛樂', { accountId: 'cash' })
entry('p-me', 'expense', 360, `${M}-11`, '捷運加值', '交通', { accountId: 'cash' })

export const watchAuth = (cb) => { authSubs.add(cb); cb(people[who]); return () => authSubs.delete(cb) }
export const login = async () => {}
export const logout = async () => {}
export const newId = () => `n${Date.now()}${++n}`
export const get = async (p) => store.get(who, p) || null
export const list = async (c) => store.list(who, c)
export const write = async (ops) => store.commit(who, ops)
export const watchDoc = (p, cb, err) => store.watch(() => store.get(who, p) || null, cb, err)
export const watchQuery = (c, w, cb, err) => store.watch(() => store.list(who, c, w), cb, err)
export async function transact(fn) {
  const ops = []
  const r = await fn({ get, set: (p, d) => ops.push(['set', p, d]), update: (p, d) => ops.push(['update', p, d]) })
  if (ops.length) store.commit(who, ops)
  return r
}
