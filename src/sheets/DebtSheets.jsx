import { useState } from 'react'
import { CATEGORIES, dateText, money, today } from '../lib/format.js'
import { billOwed, repaid } from '../lib/calc.js'
import { Amount, Chips, Confirm, DateField, Field, Money, NoteField, Seg, Sheet, useSaving } from '../ui.jsx'
import AccountSelect from './AccountSelect.jsx'

export function DebtForm({ app, debt, onClose }) {
  const { me, db } = app
  const [id] = useState(() => debt?.id || db.newId())
  const [kind, setKind] = useState(debt?.kind || 'bill')
  const [dir, setDir] = useState(debt?.dir || 'owed')
  const [person, setPerson] = useState(debt?.person || '')
  const [total, setTotal] = useState(debt ? String(debt.kind === 'bill' ? debt.total : debt.amount) : '')
  const [share, setShare] = useState(debt?.kind === 'bill' ? String(debt.myShare) : null) // null＝自動一半
  const [category, setCategory] = useState(debt?.category || '餐飲')
  const [date, setDate] = useState(debt?.date || today())
  const [note, setNote] = useState(debt?.note || '')
  const [account, setAccount] = useState(debt?.accountId || '')
  const [busy, save] = useSaving(app, onClose)
  const bill = kind === 'bill', t = Number(total) || 0
  const mine = share === null ? Math.ceil(t / 2) : Number(share) || 0
  const owed = bill ? billOwed(dir, t, mine) : t
  const paid = debt ? repaid(debt) : 0
  const problem = !t ? '' : bill && mine > t ? '我的份不能超過總額。' : owed <= 0 ? '這樣算起來沒有人欠錢。' : owed < paid ? `已經還了 ${money(paid)}，欠款不能比這個少。` : ''
  const usesAccount = !bill || dir === 'lent'
  const submit = (e) => {
    e.preventDefault()
    save(() => db.saveMine(me.uid, 'debts', id, debt, {
      kind, dir, person: person.trim(), amount: owed, total: bill ? t : null, myShare: bill ? mine : null, category: bill ? category : '',
      date, note: note.trim(), accountId: (usesAccount && account) || null, ...(!debt && { repayments: [] }),
    }), '已儲存')
  }
  return <Sheet title={debt ? '修改欠款' : '新增欠款'} onClose={onClose}><form onSubmit={submit}>
    <Seg label="種類" value={kind} onChange={setKind} options={[['bill', '一起消費'], ['loan', '借錢']]} />
    <Chips label="方向" value={dir} onChange={setDir} options={bill ? [['owed', '朋友先付'], ['lent', '我先付']] : [['owed', '我跟別人借'], ['lent', '我借給別人']]} />
    <Amount big autoFocus={!debt} value={total} onChange={setTotal} aria-label={bill ? '總金額' : '金額'} />
    <div className="two">
      <Field label="對方是誰"><input value={person} maxLength={20} required onChange={(e) => setPerson(e.target.value)} /></Field>
      {bill && <Field label="我的份"><Amount value={share ?? (t ? String(mine) : '')} onChange={setShare} /></Field>}
    </div>
    {t > 0 && !problem && <p className="status">{dir === 'lent' ? `${person || '對方'}欠我` : `我欠${person || '對方'}`} <b>{money(owed)}</b>{bill && <><br />{dir === 'lent' ? `我的支出先算 ${money(t)}，對方還錢再扣` : '還錢的時候才算我的支出'}</>}</p>}
    {bill && <div className="field"><span>分類</span><Chips label="分類" value={category} onChange={setCategory} options={CATEGORIES.expense.map((c) => [c, c])} /></div>}
    <div className="two"><DateField value={date} onChange={setDate} />
      {usesAccount && <AccountSelect app={app} keep={account} value={account} onChange={setAccount} label={dir === 'lent' ? '從哪個帳戶付' : '存進哪個帳戶'} />}</div>
    <NoteField value={note} onChange={setNote} />
    {problem && <p className="err" role="alert">{problem}</p>}
    <button className="btn primary wide" disabled={busy || !t || !!problem || !person.trim() || !date}>{busy ? '儲存中…' : '儲存'}</button>
  </form></Sheet>
}

export function DebtDetail({ app, id, onClose }) {
  const { me, db, debts, run, toast, open } = app
  const d = debts.find((x) => x.id === id)
  const [rid, setRid] = useState(() => String(Date.now()))
  const [amount, setAmount] = useState(d ? String(Math.max(0, d.left)) : '')
  const [date, setDate] = useState(today())
  const [account, setAccount] = useState('')
  const [busy, setBusy] = useState(false)
  if (!d) return null
  const lent = d.dir === 'lent', n = Number(amount)
  const repay = async (e) => {
    e.preventDefault(); setBusy(true)
    const ok = await run(() => db.addRepayment(me.uid, id, { id: rid, amount: n, date, accountId: account || null }))
    setBusy(false)
    if (ok) { setRid(String(Date.now())); setAmount(String(d.left - n)); toast('已記下還款') }
  }
  return <Sheet title={lent ? `${d.person}欠我` : `我欠${d.person}`} onClose={onClose}>
    <section className="hero"><p>{d.left > 0 ? '尚未償還' : '已還清'}</p><Money n={d.left} className="huge" />
      <small>原本 {money(d.amount)}・已還 {money(d.amount - d.left)}</small>
      <small>{[dateText(d.date), d.kind === 'bill' && `總額 ${money(d.total)}，${lent ? '我' : d.person}先付，我的份 ${money(d.myShare)}`, d.note].filter(Boolean).join('・')}</small></section>
    {d.repayments.length > 0 && <section><h3>還款紀錄</h3><ul className="rows">{d.repayments.map((r) => <li key={r.id}><div>
      <span className="what"><b>{dateText(r.date)}</b><small>{app.accounts.find((a) => a.id === r.accountId)?.name || '沒有記帳戶'}</small></span><Money n={r.amount} />
      <Confirm className="btn" ask="確定刪除" onConfirm={async () => { if (await run(() => db.removeRepayment(me.uid, id, r.id))) setAmount(String(d.left + r.amount)) }}>刪除</Confirm></div></li>)}</ul></section>}
    {d.left > 0 && <form onSubmit={repay}><h3>記一次還款</h3>
      <Amount value={amount} onChange={setAmount} aria-label="還款金額" />
      <div className="two"><DateField value={date} onChange={setDate} /><AccountSelect app={app} value={account} onChange={setAccount} label={lent ? '存進哪個帳戶' : '從哪個帳戶'} /></div>
      {n > d.left && <p className="err">還款不能超過剩下的 {money(d.left)}。</p>}
      <button className="btn primary wide" disabled={busy || !n || n > d.left || !date}>記下還款</button></form>}
    <button className="btn wide" onClick={() => open({ kind: 'debtForm', debt: d })}>修改這筆欠款</button>
    <Confirm ask="再按一次刪除（還款紀錄也會刪掉）" onConfirm={async () => { onClose(); if (await run(() => db.deleteMine(me.uid, 'debts', id))) toast('已刪除') }}>刪除這筆欠款</Confirm>
  </Sheet>
}
