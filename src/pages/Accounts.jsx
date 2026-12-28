import { useState } from 'react'
import { TYPE, dateText, money } from '../lib/format.js'
import { accountHistory, savingsBalance } from '../lib/calc.js'
import { Day, Empty, Icon, Money, Seg } from '../ui.jsx'
import { MoneySwitch } from './ShareMoney.jsx'
import { entryTitle, ledgerName } from '../names.js'

function Savings({ app }) {
  const { ledgers, entries, savingsTotal, open, go } = app
  const list = ledgers.filter((l) => l.type === 'savings')
  const add = <button className="btn primary" onClick={() => open({ kind: 'newLedger', type: 'savings' })}>新增存款帳本</button>
  if (!list.length) return <Empty action={add}>把旅遊基金、緊急預備金分開存，才知道每一筆存了多少。</Empty>
  return <>
    <section className="hero"><p>我存的錢</p><Money n={savingsTotal} className="huge" /><small>共同存款只算你存入的部分</small></section>
    <ul className="rows">{list.map((l) => {
      const n = savingsBalance(entries[l.id] || [])
      return <li key={l.id}><button className="stack" onClick={() => go('ledger', l.id)}>
        <span className="line"><b>{l.name}</b><Money n={n} /></span>
        {l.goal > 0 && <><span className="meter"><b style={{ width: `${Math.min(100, Math.max(0, (n / l.goal) * 100))}%` }} /></span><small>目標 {money(l.goal)}</small></>}
        {l.members.length > 1 && <small>兩個人一起存</small>}
      </button></li>
    })}</ul>{add}
  </>
}

export function Accounts({ app, sub }) {
  const { accounts, balances, moves, open, go } = app
  const shown = accounts.filter((a) => !a.archived), hidden = accounts.filter((a) => a.archived)
  const nameOf = (id) => accounts.find((a) => a.id === id)?.name || '已刪除的帳戶'
  const total = (list) => list.reduce((t, a) => t + balances[a.id], 0)
  const Group = ({ title, kind, empty }) => {
    const list = shown.filter((a) => a.kind === kind)
    return <section><div className="line"><h2>{title}</h2><Money n={total(list)} /></div>
      {list.length ? <ul className="rows">{list.map((a) => <li key={a.id}><button onClick={() => go('account', a.id)}>
        <span className="what"><b>{a.name}</b></span><Money n={balances[a.id]} className={balances[a.id] < 0 ? 'neg' : ''} /><Icon name="next" size={18} /></button></li>)}</ul>
        : <Empty action={<button className="btn" onClick={() => open({ kind: 'account', type: kind })}>新增</button>}>{empty}</Empty>}</section>
  }
  return <>
    <Seg label="帳戶或存款" value={sub === 'savings' ? 'savings' : 'all'} onChange={(v) => go('accounts', v === 'savings' ? v : undefined)} options={[['all', '銀行與現金'], ['savings', '存款帳本']]} />
    {sub === 'savings' ? <Savings app={app} /> : <>
      <section className="hero"><p>帳戶合計</p><Money n={total(shown)} className="huge" /></section>
      <ul className="rows"><MoneySwitch app={app} /></ul>
      <div className="two"><button className="btn" onClick={() => open({ kind: 'account' })}>新增帳戶</button>
        <button className="btn" disabled={shown.length < 2} onClick={() => open({ kind: 'move' })}>帳戶互轉</button></div>
      <Group title="銀行" kind="bank" empty="還沒有銀行帳戶。" />
      <Group title="現金" kind="cash" empty="還沒有現金帳戶。" />
      {moves.length > 0 && <section><h2>轉帳紀錄</h2><ul className="rows">{[...moves].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map((m) => (
        <li key={m.id}><button onClick={() => open({ kind: 'move', move: m })}><span className="what"><b>{nameOf(m.from)} → {nameOf(m.to)}</b><small>{[dateText(m.date), m.note].filter(Boolean).join('・')}</small></span><Money n={m.amount} /></button></li>))}</ul></section>}
      {hidden.length > 0 && <section><h2>已隱藏</h2><ul className="rows">{hidden.map((a) => <li key={a.id}><button onClick={() => go('account', a.id)}><span className="what"><b>{a.name}</b></span><Money n={balances[a.id]} /></button></li>)}</ul></section>}
    </>}
  </>
}

/** 單一帳戶：目前餘額＋每一筆進出和當時的餘額 */
export function Account({ app, sub: id }) {
  const { accounts, balances, moves, debts, flat, ledgers, entries, me, open, go } = app
  const [limit, setLimit] = useState(50)
  const a = accounts.find((x) => x.id === id)
  if (!a) return <Empty action={<button className="btn" onClick={() => go('accounts')}>回到帳戶</button>}>找不到這個帳戶。</Empty>
  const rows = accountHistory(a, me.uid, flat, moves, debts)
  const nameOf = (x) => accounts.find((y) => y.id === x)?.name || '已刪除的帳戶'
  const describe = (r) => {
    if (r.entry) {
      const l = ledgers.find((x) => (entries[x.id] || []).some((e) => e.id === r.entry.id))
      return [entryTitle(app, r.entry, l), `${ledgerName(app, l)}・${TYPE[r.entry.type]}`, () => open({ kind: 'entry', ledger: l, entry: r.entry })]
    }
    if (r.move) return [`${nameOf(r.move.from)} → ${nameOf(r.move.to)}`, '帳戶互轉', () => open({ kind: 'move', move: r.move })]
    const d = r.debt
    return [d.note || d.person, r.repayment ? (d.dir === 'lent' ? `${d.person}還我` : `還給${d.person}`) : d.kind === 'bill' ? `和${d.person}分帳，我先付` : d.dir === 'lent' ? `借給${d.person}` : `向${d.person}借`, () => open({ kind: 'debt', id: d.id })]
  }
  return <>
    <div className="head"><button className="iconbtn" onClick={() => go('accounts')} aria-label="返回"><Icon name="back" /></button><h1 className="grow">{a.name}</h1>
      <button className="btn" onClick={() => open({ kind: 'account', account: a })}>修改</button></div>
    <section className="hero"><p>目前餘額</p><Money n={balances[a.id]} className="huge" /><small>開始記帳時有 {money(a.opening)}</small></section>
    <section><h2>歷史紀錄</h2>
      {rows.length ? <ul className="rows">{rows.slice(0, limit).map((r) => {
        const [title, small, edit] = describe(r)
        return <li key={r.key}><button onClick={edit}><Day date={r.date} /><span className="what"><b>{title}</b><small>{small}</small></span>
          <span className="amt"><Money n={r.delta} sign className={r.delta > 0 ? 'pos' : ''} /><small>餘額 {money(r.balance)}</small></span></button></li>
      })}</ul> : <Empty>這個帳戶還沒有進出。</Empty>}
      {rows.length > limit && <button className="btn wide" onClick={() => setLimit(limit + 50)}>再顯示 50 筆</button>}
    </section>
  </>
}
