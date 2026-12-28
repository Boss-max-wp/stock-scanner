import { dateText, money } from '../lib/format.js'
import { settle } from '../lib/calc.js'
import { Empty, Money } from '../ui.jsx'
import { who } from '../names.js'

export default function Debts({ app }) {
  const { me, ledgers, entries, debts, open, go } = app
  const shared = ledgers.filter((l) => l.type === 'shared').map((l) => ({ l, s: settle(entries[l.id] || []) })).filter((x) => x.s)
  const active = debts.filter((d) => d.left > 0), done = debts.filter((d) => d.left <= 0)
  const total = (mine) => shared.filter((x) => (x.s.to === me.uid) === mine).reduce((t, x) => t + x.s.amount, 0)
    + active.filter((d) => (d.dir === 'lent') === mine).reduce((t, d) => t + d.left, 0)
  const Row = ({ d }) => <li><button onClick={() => open({ kind: 'debt', id: d.id })}>
    <span className="what"><b>{d.dir === 'lent' ? `${d.person}欠我` : `我欠${d.person}`}</b>
      <small>{[dateText(d.date), d.note, d.left < d.amount && d.left > 0 && `已還 ${money(d.amount - d.left)}`].filter(Boolean).join('・')}</small></span>
    <Money n={d.left > 0 ? d.left : d.amount} className={d.left <= 0 ? 'off' : d.dir === 'lent' ? 'pos' : 'neg'} /></button></li>
  return <>
    <div className="head"><h1>欠款</h1><button className="btn" onClick={() => open({ kind: 'debtForm' })}>新增欠款</button></div>
    <section className="trio two-up"><div><span>別人欠我</span><Money n={total(true)} className="pos" /></div><div><span>我欠別人</span><Money n={total(false)} className="neg" /></div></section>
    {shared.length > 0 && <section><h2>共同帳本</h2><ul className="rows">{shared.map(({ l, s }) => <li key={l.id}><div>
      <span className="what"><b>{s.to === me.uid ? `${who(app, l, s.from)}欠我` : `我欠${who(app, l, s.to)}`}</b><small><button className="link" onClick={() => go('ledger', l.id)}>{l.name}</button></small></span>
      <Money n={s.amount} className={s.to === me.uid ? 'pos' : 'neg'} />
      <button className="btn" onClick={() => open({ kind: 'entry', ledger: l, preset: { type: 'repay', paidBy: s.from, to: s.to, amount: s.amount } })}>還款</button></div></li>)}</ul></section>}
    <section><h2>朋友</h2>{active.length ? <ul className="rows">{active.map((d) => <Row key={d.id} d={d} />)}</ul> : <Empty>和朋友吃飯誰先付、借錢給誰，都記在這裡。</Empty>}</section>
    {done.length > 0 && <section><h2>已還清</h2><ul className="rows">{done.map((d) => <Row key={d.id} d={d} />)}</ul></section>}
  </>
}
