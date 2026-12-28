import { TYPE, money } from '../lib/format.js'
import { Day, Money } from '../ui.jsx'
import { canEdit, entryTitle, ledgerName, who } from '../names.js'

export default function EntryRow({ app, rec, showLedger, hideDate }) {
  const { e, l, debt } = rec
  const me = app.me.uid
  const plus = ['income', 'deposit', 'interest'].includes(e.type) || (e.type === 'repay' && rec.mine < 0)
  const two = l.members.length > 1
  const detail = [showLedger && ledgerName(app, l), two && e.type !== 'repay' && `${who(app, l, e.paidBy)}${{ expense: '付', income: '收' }[e.type] || TYPE[e.type]}`,
    e.item && e.category, e.note].filter(Boolean).join('・')
  const part = l.type === 'shared' && e.split ? e.split[me] || 0 : null
  const inside = <>
    {!hideDate && <Day date={e.date} />}
    <span className="what"><b>{debt ? e.item : entryTitle(app, e, l)}</b><small>{detail}</small></span>
    <span className="amt"><Money n={plus ? e.amount : -e.amount} sign className={plus ? 'pos' : ''} />{part !== null && part !== e.amount && <small>我的份 {money(part)}</small>}</span>
  </>
  const edit = debt ? () => app.open({ kind: 'debt', id: debt.id }) : canEdit(l, me) && (() => app.open({ kind: 'entry', ledger: l, entry: e }))
  return <li>{edit ? <button onClick={edit}>{inside}</button> : <div>{inside}</div>}</li>
}
