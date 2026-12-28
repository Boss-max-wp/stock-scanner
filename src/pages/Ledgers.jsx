import { useState } from 'react'
import { money, monthOf, today } from '../lib/format.js'
import { byNewest, filterRecords, myPart, savingsBalance, savingsIn, settle, summarize } from '../lib/calc.js'
import { Empty, Icon, Money, MonthNav } from '../ui.jsx'
import { canEdit, ledgerName, who } from '../names.js'
import EntryRow from './EntryRow.jsx'

export function Ledgers({ app }) {
  const { me, ledgers, entries, records, partner, open, go } = app
  const month = monthOf(today())
  const mine = ledgers.filter((l) => l.type === 'personal' && l.ownerUid === me.uid)
  const theirs = ledgers.filter((l) => l.type === 'personal' && l.ownerUid !== me.uid)
  const shared = ledgers.filter((l) => l.type === 'shared')
  const Row = ({ l }) => {
    const s = l.type === 'shared' ? settle(entries[l.id] || []) : null
    const status = l.type === 'shared' ? (l.members.length > 1 ? `和${who(app, l, l.members.find((u) => u !== me.uid))}一起記` : '目前只有我')
      : l.ownerUid !== me.uid ? '只能看' : !l.share ? '只有我看得到' : partner ? `分享給${partner.name}看` : '只有我看得到（配對後會分享）'
    return <li><button onClick={() => go('ledger', l.id)}>
      <span className="what"><b>{ledgerName(app, l)}</b><small>{status}</small></span>
      <span className="amt">{l.type === 'personal'
        ? <><Money n={summarize(filterRecords(records, me.uid, { month, ledger: l.id })).expense} /><small>本月支出</small></>
        : s ? <><Money n={s.amount} className={s.to === me.uid ? 'pos' : 'neg'} /><small>{s.to === me.uid ? '要還我' : '我要還'}</small></> : <small>目前結清</small>}</span>
      <Icon name="next" size={18} />
    </button></li>
  }
  const list = (l) => <ul className="rows">{l.map((x) => <Row key={x.id} l={x} />)}</ul>
  return <>
    <div className="head"><h1>帳本</h1><button className="btn" onClick={() => open({ kind: 'newLedger' })}>新增帳本</button></div>
    <section><h2>個人帳本</h2>{list(mine)}</section>
    <section><h2>共同帳本</h2>{shared.length ? list(shared)
      : <Empty action={<button className="btn primary" onClick={() => open(partner ? { kind: 'newLedger', type: 'shared' } : { kind: 'settings' })}>{partner ? '建立共同帳本' : '邀請對方'}</button>}>和對方一起記帳，會自動算誰欠誰。</Empty>}</section>
    {partner && <section><h2>{partner.name}的個人帳本</h2>{theirs.length ? list(theirs) : <p className="hint">對方目前沒有分享個人帳本。</p>}</section>}
    <button className="btn wide" onClick={() => go('accounts', 'savings')}>存款帳本</button>
  </>
}

export function Ledger({ app, sub: id }) {
  const { me, ledgers, entries, open, go } = app
  const [month, setMonth] = useState(monthOf(today()))
  const l = ledgers.find((x) => x.id === id)
  if (!l) return <Empty action={<button className="btn" onClick={() => go('ledgers')}>回到帳本</button>}>這本帳本已經刪除，或對方關閉了分享。</Empty>
  const all = entries[id] || []
  const list = all.filter((e) => monthOf(e.date) === month).map((e) => ({ e, l, mine: myPart(e, l, me.uid) })).sort(byNewest)
  const total = (t) => list.filter((r) => r.e.type === t).reduce((n, r) => n + r.e.amount, 0)
  const savings = l.type === 'savings', saved = savingsBalance(all)
  const s = l.type === 'shared' ? settle(all) : null
  const edit = canEdit(l, me.uid)
  return <>
    <div className="head">
      <button className="iconbtn" onClick={() => go(savings ? 'accounts' : 'ledgers', savings ? 'savings' : undefined)} aria-label="返回"><Icon name="back" /></button>
      <h1 className="grow">{ledgerName(app, l)}</h1>
      {edit && <button className="btn" onClick={() => open({ kind: 'ledger', id })}>設定</button>}
    </div>
    {savings && <section className="hero">
      <p>目前存款</p><Money n={saved} className="huge" />
      {l.goal > 0 && <><div className="meter" role="img" aria-label={`目標進度 ${Math.round((saved / l.goal) * 100)}%`}><b style={{ width: `${Math.min(100, Math.max(0, (saved / l.goal) * 100))}%` }} /></div>
        <small>{saved >= l.goal ? `達成目標 ${money(l.goal)}` : `目標 ${money(l.goal)}，還差 ${money(l.goal - saved)}`}</small></>}
      <small>累積存入 {money(savingsIn(all))}・累積取出 {money(savingsIn(all) - saved)}</small>
    </section>}
    {l.type === 'shared' && <section>
      <h2>誰欠誰</h2>
      {l.members.length < 2 && <p className="hint">對方還沒加入這本帳本。{app.partner ? '到右上角設定把對方加進來。' : '先到設定邀請對方配對。'}</p>}
      {s ? <ul className="rows"><li><div>
        <span className="what"><b>{who(app, l, s.from)}要給{who(app, l, s.to)}</b></span><Money n={s.amount} />
        <button className="btn" onClick={() => open({ kind: 'entry', ledger: l, preset: { type: 'repay', paidBy: s.from, to: s.to, amount: s.amount } })}>還款</button>
      </div></li></ul> : l.members.length > 1 && <p className="hint">目前結清，沒有人欠錢。</p>}
    </section>}
    <MonthNav value={month} onChange={setMonth} />
    <p className="totals">{savings ? <>存入 <Money n={total('deposit') + total('interest')} />　取出 <Money n={total('withdraw')} /></>
      : <>收入 <Money n={total('income')} />　支出 <Money n={total('expense')} /></>}</p>
    {list.length ? <ul className="rows">{list.map((r) => <EntryRow key={r.e.id} app={app} rec={r} />)}</ul> : <Empty>這個月沒有紀錄。</Empty>}
    {edit ? <button className="btn primary wide" onClick={() => open({ kind: 'entry', ledger: l })}>{savings ? '存入或取出' : '記一筆'}</button>
      : <p className="hint center">這本帳本只能看，不能修改。</p>}
  </>
}
