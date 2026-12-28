// 帳本的資料操作。畫面只呼叫這裡，不直接碰 Firestore。
// #backend 由 vite.config.js 決定：正式＝Firebase、demo＝記憶體假資料、sim＝本機測試後端。
import * as be from '#backend'

export const { watchAuth, login, logout, demo } = be
const now = be.NOW

export class Conflict extends Error { code = 'conflict' }
const u = (uid) => `users/${uid}`

const newLedger = (me, type, name, partner, extra = {}) => ({
  type, name, ownerUid: me.uid, goal: 0, ratio: null, share: true,
  members: partner ? [me.uid, partner.uid] : [me.uid],
  names: { [me.uid]: me.name, ...(partner && { [partner.uid]: partner.name }) },
  createdAt: now, updatedAt: now, ...extra,
})

/** 第一次登入：一次建立個人資料、個人帳本（預設分享）、現金帳戶 */
export const ensureUser = (me) => be.transact(async (tx) => {
  if (await tx.get(u(me.uid))) return
  tx.set(u(me.uid), { name: me.name, favorites: [], createdAt: now, updatedAt: now })
  tx.set(`ledgers/p-${me.uid}`, newLedger(me, 'personal', '我的帳本'))
  tx.set(`${u(me.uid)}/accounts/cash`, { name: '現金', kind: 'cash', opening: 0, archived: false, createdAt: now, updatedAt: now, rev: 1 })
})

export const watchUser = (uid, cb, err) => be.watchDoc(u(uid), cb, err)
export const watchLink = (uid, cb, err) => be.watchDoc(`links/${uid}`, cb, err)
export const watchMine = (uid, col, cb, err) => be.watchQuery(`${u(uid)}/${col}`, [], cb, err)
export const watchInvites = (uid, cb, err) => be.watchQuery('invites', [['from', '==', uid]], cb, err)
export const watchMyLedgers = (uid, cb, err) => be.watchQuery('ledgers', [['members', 'array-contains', uid]], cb, err)
export const watchPartnerLedgers = (partner, cb, err) => be.watchQuery('ledgers',
  [['ownerUid', '==', partner], ['type', '==', 'personal'], ['share', '==', true]], cb, err)
export const watchEntries = (lid, cb, err) => be.watchQuery(`ledgers/${lid}/entries`, [], cb, err)

export const newId = be.newId
export const saveFavorites = (uid, favorites) => be.write([['update', u(uid), { favorites, updatedAt: now }]])

/**
 * 新增或修改一筆。prev 是打開表單時看到的版本：
 * - 新增時用固定的 id，網路不穩重送也只會有一筆。
 * - 修改時如果別支手機已經改過或刪掉，會擋下來，不會蓋掉別人的修改。
 */
const upsert = (path, prev, data, onCreate) => be.transact(async (tx) => {
  const cur = await tx.get(path)
  if (!prev) {
    if (!cur) tx.set(path, { ...data, ...onCreate, createdAt: now, updatedAt: now, rev: 1 })
    return
  }
  if (!cur) throw new Conflict('這筆剛剛被刪掉了。')
  if (cur.rev !== prev.rev) throw new Conflict('這筆剛剛在另一支手機改過，請關掉後重新打開再改。')
  tx.update(path, { ...data, updatedAt: now, rev: cur.rev + 1 })
})
export const saveEntry = (lid, id, prev, data, uid) =>
  upsert(`ledgers/${lid}/entries/${id}`, prev, data, { createdBy: uid })
export const deleteEntry = (lid, id) => be.write([['delete', `ledgers/${lid}/entries/${id}`]])
export const saveMine = (uid, col, id, prev, data) => upsert(`${u(uid)}/${col}/${id}`, prev, data, {})
export const deleteMine = (uid, col, id) => be.write([['delete', `${u(uid)}/${col}/${id}`]])

/** 還款一定以資料庫裡最新的欠款重新計算，兩支手機同時記也不會還超過 */
export const addRepayment = (uid, debtId, r) => be.transact(async (tx) => {
  const path = `${u(uid)}/debts/${debtId}`
  const d = await tx.get(path)
  if (!d) throw new Conflict('這筆欠款剛剛被刪掉了。')
  const list = d.repayments || []
  if (list.some((x) => x.id === r.id)) return
  const left = d.amount - list.reduce((t, x) => t + x.amount, 0)
  if (r.amount > left) throw new Conflict('還款超過剩下的金額，可能另一支手機剛記過。')
  tx.update(path, { repayments: [...list, r], updatedAt: now, rev: d.rev + 1 })
})
export const removeRepayment = (uid, debtId, rid) => be.transact(async (tx) => {
  const path = `${u(uid)}/debts/${debtId}`
  const d = await tx.get(path)
  if (d) tx.update(path, { repayments: d.repayments.filter((x) => x.id !== rid), updatedAt: now, rev: d.rev + 1 })
})

export async function createLedger(me, type, name, partner, goal = 0) {
  const id = be.newId()
  await be.write([['set', `ledgers/${id}`, newLedger(me, type, name, partner, { goal })]])
  return id
}
export const updateLedger = (id, patch) => be.write([['update', `ledgers/${id}`, { ...patch, updatedAt: now }]])
export const addPartnerTo = (l, me, partner) => updateLedger(l.id, {
  members: [me.uid, partner.uid], names: { ...l.names, [partner.uid]: partner.name },
})
export async function deleteLedger(id) {
  const all = await be.list(`ledgers/${id}/entries`)
  for (let i = 0; i < all.length; i += 400)
    await be.write(all.slice(i, i + 400).map((e) => ['delete', `ledgers/${id}/entries/${e.id}`]))
  await be.write([['delete', `ledgers/${id}`]])
}

// ───── 雙人配對 ─────
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code20 = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => ABC[b % 32]).join('')
/** 建立新邀請，順便作廢舊的 */
export async function createInvite(me, old = []) {
  const code = code20()
  await be.write([
    ...old.filter((i) => i.status === 'pending').map((i) => ['delete', `invites/${i.id}`]),
    ['set', `invites/${code}`, { from: me.uid, fromName: me.name, status: 'pending', acceptedBy: null,
      createdAt: now, expiresAt: new Date(Date.now() + 7 * 864e5) }],
  ])
  return code
}
export const cancelInvites = (list) => be.write(list.filter((i) => i.status === 'pending').map((i) => ['delete', `invites/${i.id}`]))
export const getInvite = (code) => be.get(`invites/${code}`)
/** 接受邀請：邀請狀態、雙方配對、共同帳本，四筆一起成功或一起失敗 */
export async function acceptInvite(me, code, inv) {
  const partner = { uid: inv.from, name: inv.fromName }
  const lid = be.newId()
  await be.write([
    ['update', `invites/${code}`, { status: 'accepted', acceptedBy: me.uid }],
    ['set', `links/${me.uid}`, { partner: partner.uid, partnerName: partner.name, code, createdAt: now }],
    ['set', `links/${partner.uid}`, { partner: me.uid, partnerName: me.name, code, createdAt: now }],
    ['set', `ledgers/${lid}`, newLedger(me, 'shared', '我們的帳本', partner)],
  ])
  return lid
}
export const unlink = (uid, partner) => be.write([['delete', `links/${uid}`], ['delete', `links/${partner}`], ['delete', `summaries/${uid}`]])

// ───── 我有多少錢（給對方看的合計）─────
export const watchSummary = (uid, cb, err) => be.watchDoc(`summaries/${uid}`, cb, err)
export const shareSummary = (uid, partner, totals) => be.write([['set', `summaries/${uid}`, { partner, ...totals, updatedAt: now }]])
export const hideSummary = (uid) => be.write([['delete', `summaries/${uid}`]])
