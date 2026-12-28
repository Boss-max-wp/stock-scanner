import { useState } from 'react'
import { today } from '../lib/format.js'
import { accountHistory } from '../lib/calc.js'
import { Amount, Confirm, DateField, Field, NoteField, Seg, Select, Sheet, useSaving } from '../ui.jsx'

export function AccountSheet({ app, account, type = 'bank', onClose }) {
  const { me, db, balances, flat, moves, debts } = app
  const [id] = useState(() => account?.id || db.newId())
  const [kind, setKind] = useState(account?.kind || type)
  const [name, setName] = useState(account?.name || '')
  const bal = account ? balances[account.id] : 0
  const [now, setNow] = useState(account ? String(bal) : '')
  const [busy, save] = useSaving(app, onClose)
  const used = account && accountHistory(account, me.uid, flat, moves, debts).length > 0
  const put = (x, msg) => save(() => db.saveMine(me.uid, 'accounts', id, account, x), msg)
  const submit = (e) => {
    e.preventDefault()
    // 直接改「目前餘額」：差額調整到起始金額，歷史紀錄不動
    put({ name: name.trim(), kind, archived: account?.archived || false, opening: (account?.opening || 0) + (Number(now) || 0) - bal }, '已儲存')
  }
  return <Sheet title={account ? account.name : '新增帳戶'} onClose={onClose}><form onSubmit={submit}>
    <Seg label="種類" value={kind} onChange={setKind} options={[['bank', '銀行'], ['cash', '現金']]} />
    <Field label="名稱"><input value={name} maxLength={20} required onChange={(e) => setName(e.target.value)} placeholder={kind === 'bank' ? '例如：郵局' : '例如：錢包'} /></Field>
    <Field label="目前餘額" hint={account ? '和實際不一樣時，直接改成正確的數字。' : '不用填帳號，只要填現在有多少錢。'}><Amount negative value={now} onChange={setNow} /></Field>
    <button className="btn primary wide" disabled={busy || !name.trim()}>儲存</button>
    {account && <button type="button" className="btn wide" disabled={busy} onClick={() => put({ archived: !account.archived })}>{account.archived ? '重新顯示' : '隱藏這個帳戶'}</button>}
    {account && (used ? <p className="hint center">這個帳戶有紀錄，只能隱藏，不能刪除。</p>
      : <Confirm ask="再按一次刪除" onConfirm={() => save(() => db.deleteMine(me.uid, 'accounts', id), '已刪除')}>刪除帳戶</Confirm>)}
  </form></Sheet>
}

export function MoveSheet({ app, move, onClose }) {
  const { me, db, accounts } = app
  const list = accounts.filter((a) => !a.archived || a.id === move?.from || a.id === move?.to).map((a) => [a.id, a.name])
  const [id] = useState(() => move?.id || db.newId())
  const [from, setFrom] = useState(move?.from || list[0]?.[0] || '')
  const [to, setTo] = useState(move?.to || list[1]?.[0] || '')
  const [amount, setAmount] = useState(move ? String(move.amount) : '')
  const [date, setDate] = useState(move?.date || today())
  const [note, setNote] = useState(move?.note || '')
  const [busy, save] = useSaving(app, onClose)
  const submit = (e) => { e.preventDefault(); save(() => db.saveMine(me.uid, 'moves', id, move, { from, to, amount: Number(amount), date, note: note.trim() }), '已儲存') }
  return <Sheet title="帳戶互轉" onClose={onClose}><form onSubmit={submit}>
    <p className="hint">領錢、存錢、轉帳用這個，不會算成收入或支出。</p>
    <Amount big autoFocus={!move} value={amount} onChange={setAmount} aria-label="金額" />
    <div className="two"><Select label="從" value={from} onChange={setFrom} options={list} /><Select label="到" value={to} onChange={setTo} options={list} /></div>
    {from === to && <p className="err">兩個帳戶不能一樣。</p>}
    <DateField value={date} onChange={setDate} /><NoteField value={note} onChange={setNote} />
    <button className="btn primary wide" disabled={busy || !Number(amount) || from === to || !date}>儲存</button>
    {move && <Confirm ask="再按一次刪除" onConfirm={() => save(() => db.deleteMine(me.uid, 'moves', id), '已刪除，兩個帳戶的餘額都回復了')}>刪除這筆</Confirm>}
  </form></Sheet>
}
