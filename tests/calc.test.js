import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/lib/calc.js'

const eq = assert.deepEqual
let n = 0
const e = (type, amount, paidBy, x = {}) => ({ id: `${++n}`, type, amount, paidBy, date: '2026-12-01', createdAt: n, ...x })
const shared = (amount, paidBy, weights, x) => e('expense', amount, paidBy, { split: c.splitByWeight(amount, weights, paidBy), ...x })
const half = { a: 1, b: 1 }

test('50/50：雙數平分，單數零頭由付款人負擔，加總一定等於總額', () => {
  eq(c.splitByWeight(1000, half, 'a'), { a: 500, b: 500 })
  eq(c.splitByWeight(1351, half, 'a'), { a: 676, b: 675 })
  eq(c.splitByWeight(1351, half, 'b'), { a: 675, b: 676 })
  for (let i = 1; i < 3000; i++) for (const w of [half, { a: 70, b: 30 }, { a: 33, b: 67 }]) {
    const s = c.splitByWeight(i, w, 'b')
    assert.equal(s.a + s.b, i)
  }
})
test('自訂比例 70/30、0/100', () => {
  eq(c.splitByWeight(1000, { a: 70, b: 30 }, 'a'), { a: 700, b: 300 })
  eq(c.splitByWeight(999, { a: 0, b: 100 }, 'a'), { b: 999 })
})
test('欠款產生、互相抵銷、分次還款、改金額、刪除後回復', () => {
  const dinner = shared(1000, 'a', half)
  eq(c.settle([dinner]), { from: 'b', to: 'a', amount: 500 })
  const taxi = shared(300, 'b', half)
  eq(c.settle([dinner, taxi]), { from: 'b', to: 'a', amount: 350 })
  const r1 = e('repay', 200, 'b', { to: 'a' }), r2 = e('repay', 150, 'b', { to: 'a' })
  eq(c.settle([dinner, taxi, r1]), { from: 'b', to: 'a', amount: 150 })
  eq(c.settle([dinner, taxi, r1, r2]), null)
  eq(c.settle([dinner, taxi, r1]), { from: 'b', to: 'a', amount: 150 }) // 刪掉第二次還款
  eq(c.settle([shared(1200, 'a', half), taxi, r1]), { from: 'b', to: 'a', amount: 250 }) // 晚餐改成 1200
  eq(c.settle([]), null)
})
test('替對方全額代墊；共同收入由收款人欠對方', () => {
  eq(c.settle([shared(480, 'b', { a: 1 })]), { from: 'a', to: 'b', amount: 480 })
  eq(c.settle([e('income', 1000, 'a', { split: { a: 500, b: 500 } })]), { from: 'a', to: 'b', amount: 500 })
})
const bank = { id: 'bank', opening: 10000 }, cash = { id: 'cash', opening: 500 }
test('帳戶餘額：付款扣整筆、收入增加、對方付款不影響我、刪除後回復', () => {
  const list = [shared(1000, 'a', half, { accountId: 'bank' }), e('income', 3000, 'a', { accountId: 'bank' }), shared(800, 'b', half, { accountId: 'bank' })]
  assert.equal(c.accountBalance(bank, 'a', list, [], []), 12000)
  assert.equal(c.accountBalance(bank, 'a', list.slice(1), [], []), 13000)
  assert.equal(c.accountBalance(bank, 'a', [], [], []), 10000)
})
test('轉帳：兩個帳戶一減一增，合計不變，也不算收支', () => {
  const m = [{ id: 'm', from: 'bank', to: 'cash', amount: 2000, date: '2026-12-02' }]
  assert.equal(c.accountBalance(bank, 'a', [], m, []), 8000)
  assert.equal(c.accountBalance(cash, 'a', [], m, []), 2500)
})
test('還款：付的人帳戶減、收的人帳戶增', () => {
  const r = [e('repay', 200, 'b', { to: 'a', accountId: 'bank', toAccountId: 'cash' })]
  assert.equal(c.accountBalance(cash, 'a', r, [], []), 700)
  assert.equal(c.accountBalance(bank, 'b', r, [], []), 9800)
  assert.equal(c.accountBalance(bank, 'a', r, [], []), 10000)
  const s = c.summarize(c.allRecords([{ id: 'S', type: 'shared' }], { S: r }, [], 'a'))
  eq([s.income, s.expense, s.refund], [0, -200, 200]) // 收到還款：支出減少，不算收入
})
test('存款不算支出；存入扣帳戶、取出加回、利息不動帳戶', () => {
  const v = [e('deposit', 3000, 'a', { accountId: 'bank' }), e('withdraw', 500, 'a', { accountId: 'bank' }), e('interest', 20, 'a')]
  assert.equal(c.savingsBalance(v), 2520)
  assert.equal(c.savingsIn(v), 3020)
  assert.equal(c.accountBalance(bank, 'a', v, [], []), 7500)
  eq(c.summarize(c.allRecords([{ id: 'V', type: 'savings' }], { V: v }, [], 'a')).expense, 0)
})
test('朋友先付 1000，我的份 500：我欠 500、還錢時才算支出、帳戶還沒動；分兩次還清才扣帳戶', () => {
  const d = { id: 'd', kind: 'bill', dir: 'owed', person: '阿凱', total: 1000, myShare: 500, amount: c.billOwed('owed', 1000, 500), date: '2026-12-01', accountId: null, category: '餐飲', repayments: [] }
  assert.equal(c.debtLeft(d), 500)
  assert.equal(c.accountBalance(bank, 'a', [], [], [d]), 10000)
  assert.equal(c.summarize(c.billRecords([d])).expense, 0) // 朋友付的，還錢才算我的
  d.repayments = [{ id: '1', amount: 200, date: '2026-12-02', accountId: 'bank' }]
  assert.equal(c.debtLeft(d), 300)
  d.repayments.push({ id: '2', amount: 300, date: '2026-12-03', accountId: 'bank' })
  assert.equal(c.debtLeft(d), 0)
  assert.equal(c.accountBalance(bank, 'a', [], [], [d]), 9500)
  assert.equal(c.summarize(c.billRecords([d])).expense, 500) // 兩次還款加起來剛好是我的份
})
test('我先付 1000，朋友的份 600：帳戶扣 1000、支出先算 1000、朋友還錢後變 400', () => {
  const d = { id: 'd', kind: 'bill', dir: 'lent', total: 1000, myShare: 400, amount: c.billOwed('lent', 1000, 400), date: '2026-12-01', accountId: 'bank', repayments: [] }
  assert.equal(d.amount, 600)
  assert.equal(c.accountBalance(bank, 'a', [], [], [d]), 9000)
  assert.equal(c.summarize(c.billRecords([d])).expense, 1000)
  d.repayments = [{ id: '1', amount: 600, date: '2026-12-05', accountId: 'cash' }]
  assert.equal(c.accountBalance(cash, 'a', [], [], [d]), 1100)
  assert.equal(c.summarize(c.billRecords([d])).expense, 400)
})
test('純借錢：不算收支', () => {
  const d = { id: 'd', kind: 'loan', dir: 'lent', amount: 1500, date: '2026-12-01', accountId: 'bank', repayments: [] }
  assert.equal(c.accountBalance(bank, 'a', [], [], [d]), 8500)
  eq(c.billRecords([d]), [])
})
test('帳戶歷史：每筆之後的餘額正確，新的在前', () => {
  const h = c.accountHistory(bank, 'a', [e('income', 100, 'a', { accountId: 'bank', date: '2026-12-03' }), e('expense', 40, 'a', { accountId: 'bank', date: '2026-12-01' })], [], [])
  eq(h.map((r) => [r.delta, r.balance]), [[100, 10060], [-40, 9960]])
})
test('總覽篩選：月份、帳本、分類、文字；對方的個人帳本不會混進我的總計', () => {
  const L = [{ id: 'pa', type: 'personal', ownerUid: 'a', name: '我的' }, { id: 'pb', type: 'personal', ownerUid: 'b', name: '他的' }, { id: 'S', type: 'shared', name: '共同' }]
  const E = { pa: [e('expense', 100, 'a', { category: '餐飲', item: '早餐' }), e('expense', 70, 'a', { category: '交通', date: '2026-11-01' })],
    pb: [e('expense', 999, 'b', { category: '餐飲' })], S: [shared(1000, 'b', half, { category: '餐飲' })] }
  const all = c.allRecords(L, E, [], 'a')
  const sum = (f) => c.summarize(c.filterRecords(all, 'a', f)).expense
  assert.equal(sum({ month: '2026-12' }), 100) // 共同那筆是 b 付的，先不算 a 的
  assert.equal(sum({}), 170)
  assert.equal(sum({ ledger: 'pb' }), 999)
  assert.equal(sum({ category: '交通' }), 70)
  assert.equal(sum({ text: '早餐' }), 100)
})
test('誰先付就整筆算誰的，還錢後兩邊都回到各自的份', () => {
  const L = [{ id: 'S', type: 'shared' }], dinner = shared(1000, 'a', half, { category: '餐飲' }), back = e('repay', 500, 'b', { to: 'a' })
  const spent = (u, list) => c.summarize(c.allRecords(L, { S: list }, [], u)).expense
  eq([spent('a', [dinner]), spent('b', [dinner])], [1000, 0])
  eq([spent('a', [dinner, back]), spent('b', [dinner, back])], [500, 500])
  const part = e('repay', 200, 'b', { to: 'a' })
  eq([spent('a', [dinner, part]), spent('b', [dinner, part])], [800, 200]) // 只還一部分
})
test('日期：星期幾、月曆格子', async () => {
  const f = await import('../src/lib/format.js')
  assert.equal(f.weekday('2026-12-28'), 1)
  assert.match(f.dateText('2026-12-28'), /12月28日 週一$/)
  const d = f.monthDays('2026-12')
  eq([d.length, d.slice(0, 3), d.at(-1)], [33, [null, null, '2026-12-01'], '2026-12-31'])
  assert.equal(f.monthDays('2028-02').filter(Boolean).length, 29)
})
