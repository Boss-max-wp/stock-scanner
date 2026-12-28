import { TYPE } from './lib/format.js'
/** 帳本裡某個人的稱呼：自己一律叫「我」 */
export const who = (app, ledger, uid) => uid === app.me.uid ? '我' : (app.partner?.uid === uid && app.partner.name) || ledger.names?.[uid] || '對方'
export const canEdit = (l, uid) => l.members.includes(uid)
export const ledgerName = (app, l) => l.type === 'personal' && l.ownerUid !== app.me.uid ? `${who(app, l, l.ownerUid)}的${l.name.replace(/^我的/, '')}` : l.name
export const entryTitle = (app, e, l) => e.type === 'repay' ? `${who(app, l, e.paidBy)}還給${who(app, l, e.to)}` : e.item || e.category || TYPE[e.type]
/** 給搜尋用：付款人也找得到 */
export const searchLabel = (app) => (e, l) => `${ledgerName(app, l)} ${l.type === 'debts' ? '' : entryTitle(app, e, l)} ${e.paidBy ? who(app, l, e.paidBy) : ''}`
