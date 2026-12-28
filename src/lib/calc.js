// 所有金額計算都在這裡，而且都是「從原始紀錄即時算出來」，不另外存餘額。
// 所以新增、修改、刪除一筆紀錄後，餘額和欠款不可能忘記回復或重複扣款。
import { monthOf } from './format.js'

/** 依權重把整數金額分給每個人，加總一定等於總額；除不盡的零頭由付款人先負擔。 */
export function splitByWeight(amount, weights, payer) {
  const uids = Object.keys(weights).filter((u) => weights[u] > 0)
  const sum = uids.reduce((t, u) => t + weights[u], 0)
  if (!sum) return {}
  const out = {}
  let used = 0
  for (const u of uids) {
    out[u] = Math.floor((amount * weights[u]) / sum)
    used += out[u]
  }
  const order = [...uids].sort((a, b) => (b === payer) - (a === payer) || weights[b] - weights[a] || a.localeCompare(b))
  for (let left = amount - used, i = 0; left > 0; left--, i = (i + 1) % order.length) out[order[i]] += 1
  return out
}

/** 共同帳本裡每個人的淨額：正數＝別人要還他，負數＝他要還別人。 */
export function netOf(entries) {
  const net = {}
  const add = (u, n) => { net[u] = (net[u] || 0) + n }
  for (const e of entries) {
    if (e.type === 'repay') {
      add(e.paidBy, e.amount)
      add(e.to, -e.amount)
    } else if (e.type === 'expense' || e.type === 'income') {
      const sign = e.type === 'expense' ? 1 : -1
      add(e.paidBy, sign * e.amount)
      for (const [u, part] of Object.entries(e.split || { [e.paidBy]: e.amount })) add(u, -sign * part)
    }
  }
  return net
}

/** 誰要給誰多少。帳本最多兩個人，所以最多一筆。 */
export function settle(entries) {
  const list = Object.entries(netOf(entries))
  const from = list.find(([, n]) => n < 0)
  const to = list.find(([, n]) => n > 0)
  return from && to ? { from: from[0], to: to[0], amount: to[1] } : null
}

export const savingsBalance = (entries) =>
  entries.reduce((t, e) => t + (e.type === 'withdraw' ? -e.amount : e.amount), 0)
/** 累積存入（不扣掉取出的） */
export const savingsIn = (entries) =>
  entries.reduce((t, e) => t + (e.type === 'withdraw' ? 0 : e.amount), 0)

export const repaid = (debt) => (debt.repayments || []).reduce((t, r) => t + r.amount, 0)
export const debtLeft = (debt) => debt.amount - repaid(debt)

/** 一起消費：依「總額、我的份、誰先付」算出欠款。 */
export const billOwed = (dir, total, myShare) => (dir === 'lent' ? total - myShare : myShare)

/** 某個帳戶的所有進出，依日期新到舊，附上每筆之後的餘額。 */
export function accountHistory(account, me, entries, moves, debts) {
  const id = account.id
  const rows = []
  const add = (key, date, at, delta, ref) => rows.push({ key, date, at: at || 0, delta, ...ref })
  for (const e of entries) {
    if (e.paidBy === me && e.accountId === id && e.type !== 'interest')
      add(`e${e.id}`, e.date, e.createdAt, e.type === 'income' || e.type === 'withdraw' ? e.amount : -e.amount, { entry: e })
    if (e.type === 'repay' && e.to === me && e.toAccountId === id)
      add(`t${e.id}`, e.date, e.createdAt, e.amount, { entry: e })
  }
  for (const m of moves) {
    if (m.from === id) add(`f${m.id}`, m.date, m.createdAt, -m.amount, { move: m })
    if (m.to === id) add(`o${m.id}`, m.date, m.createdAt, m.amount, { move: m })
  }
  for (const d of debts) {
    if (d.accountId === id) {
      // 一起消費時我先付：從帳戶付掉的是整張帳單，不只是對方欠的部分
      const out = d.kind === 'bill' ? d.total : d.amount
      add(`d${d.id}`, d.date, d.createdAt, d.dir === 'lent' ? -out : d.amount, { debt: d })
    }
    for (const r of d.repayments || [])
      if (r.accountId === id) add(`r${d.id}${r.id}`, r.date, Number(r.id) || 0, d.dir === 'lent' ? r.amount : -r.amount, { debt: d, repayment: r })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
  let bal = account.opening || 0
  for (const r of rows) r.balance = bal += r.delta
  return rows.reverse()
}
export const accountBalance = (account, ...rest) => accountHistory(account, ...rest)[0]?.balance ?? (account.opening || 0)

/**
 * 這筆算我多少。規則：錢從誰那裡付出去，就整筆先算誰的；還錢的時候再補回來。
 * 還款：我還出去是正的（我的支出變多），對方還我是負的（我的支出變少）。
 */
export const myPart = (e, ledger, me) => {
  if (ledger.type === 'personal') return e.amount
  if (ledger.type !== 'shared') return 0
  if (e.type === 'repay') return e.paidBy === me ? e.amount : e.to === me ? -e.amount : 0
  return e.paidBy === me ? e.amount : 0
}

export const REPAY = '還款'
/** 統計和篩選用的分類。共同帳本的還款沒有分類，統一歸在「還款」 */
export const categoryOf = (e) => e.category || (e.type === 'repay' ? REPAY : e.type === 'expense' ? '其他' : '')

export const DEBT_LEDGER = { id: 'debts', type: 'debts', name: '朋友分帳', members: [], names: {} }
/** 和朋友一起消費也照同一個規則：我先付就算整筆，朋友還錢再扣；朋友先付，我還錢時才算。純借錢不算收支。 */
export const billRecords = (debts) => debts.filter((d) => d.kind === 'bill').flatMap((d) => {
  const lent = d.dir === 'lent', item = d.note || `和${d.person}`
  const rec = (id, type, amount, mine, date, note, createdAt) => ({ l: DEBT_LEDGER, debt: d, mine,
    e: { id: `bill-${d.id}-${id}`, type, amount, date, item, category: type === 'repay' ? REPAY : d.category || '其他', note, createdAt } })
  return [...(lent ? [rec('0', 'expense', d.total, d.total, d.date, `我先付，${d.person}要還 $${d.amount}`, d.createdAt)] : []),
    ...(d.repayments || []).map((r) => lent ? rec(r.id, 'repay', r.amount, -r.amount, r.date, `${d.person}還我`, Number(r.id) || 0)
      : rec(r.id, 'expense', r.amount, r.amount, r.date, `還給${d.person}`, Number(r.id) || 0))]
})

/** 把所有帳本攤平成一份清單，給總覽和收支紀錄共用。 */
export const allRecords = (ledgers, entries, debts, me) => [
  ...ledgers.flatMap((l) => (entries[l.id] || []).map((e) => ({ e, l, mine: myPart(e, l, me) }))),
  ...billRecords(debts),
]
export const byNewest = (a, b) => b.e.date.localeCompare(a.e.date) || (b.e.createdAt || 0) - (a.e.createdAt || 0)

/**
 * 收支統計。存款、轉帳、借錢都不算。
 * expense 已經扣掉別人還我的錢（refund）；categories 是付出去的總額，還沒扣。
 */
export function summarize(records) {
  let income = 0, paid = 0, refund = 0
  const cats = {}
  for (const { e, mine } of records) {
    if (e.type === 'income') income += mine
    else if (e.type === 'expense' || e.type === 'repay') {
      if (mine < 0) refund -= mine
      else if (mine) { paid += mine; cats[categoryOf(e)] = (cats[categoryOf(e)] || 0) + mine }
    }
  }
  const expense = paid - refund
  return { income, expense, paid, refund, balance: income - expense, categories: Object.entries(cats).sort((a, b) => b[1] - a[1]) }
}

/** ledger: 'all'＝自己的＋共同的（不含對方的個人帳本），或某一本的 id */
export const filterRecords = (records, me, { month, ledger = 'all', category = 'all', type = 'all', text = '' }, label = () => '') => {
  const q = text.trim().toLowerCase()
  return records.filter(({ e, l }) =>
    (!month || monthOf(e.date) === month) &&
    (ledger === 'all' ? l.type !== 'personal' || l.ownerUid === me : l.id === ledger) &&
    (category === 'all' || categoryOf(e) === category) &&
    (type === 'all' || e.type === type) &&
    (!q || [e.item, e.category, e.note, e.amount, l.name, label(e, l)].join(' ').toLowerCase().includes(q)))
}

/** 釘選的常用項目在前，後面接最近常記的 */
export function suggestions(type, me, entries, favorites = []) {
  const seen = new Map()
  const recent = entries.filter((e) => e.type === type && e.createdBy === me && e.item)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300)
  for (const e of recent) {
    const hit = seen.get(e.item)
    if (hit) hit.count += 1
    else seen.set(e.item, { type, item: e.item, category: e.category, count: 1 })
  }
  const pinned = favorites.filter((f) => f.type === type)
  const names = new Set(pinned.map((f) => f.item))
  return [...pinned.map((f) => ({ ...f, pinned: true })),
    ...[...seen.values()].filter((f) => !names.has(f.item)).sort((a, b) => b.count - a.count)].slice(0, 12)
}
