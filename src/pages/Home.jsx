import { useState } from 'react'
import { CATEGORIES, dateText, money, monthOf, today } from '../lib/format.js'
import { REPAY, byNewest, filterRecords, settle, summarize } from '../lib/calc.js'
import { Empty, Icon, Money, MonthNav, Select } from '../ui.jsx'
import { ledgerName } from '../names.js'
import { SpendingPie, Trend } from './Charts.jsx'
import Calendar from './Calendar.jsx'
import HeroArt from './HeroArt.jsx'
import EntryRow from './EntryRow.jsx'

export const ledgerOptions = (app) => [['all', '全部'], ...app.ledgers.map((l) => [l.id, ledgerName(app, l)]), ...(app.debts.some((d) => d.kind === 'bill') ? [['debts', '朋友分帳']] : [])]
export const categoryOptions = [['all', '全部'], ...[...new Set([...CATEGORIES.expense, REPAY, ...CATEGORIES.income])].map((c) => [c, c])]

/** 一行一件事：左邊名稱、右邊金額，數字全部對齊右邊 */
const Line = ({ label, n, tone = '', onClick }) => <li><button onClick={onClick}><span className="what">{label}</span><Money n={n} className={tone} /><Icon name="next" size={18} /></button></li>

export default function Home({ app }) {
  const { me, records, ledgers, entries, totals, debts, flat, partner, go } = app
  const [month, setMonth] = useState(monthOf(today()))
  const [ledger, setLedger] = useState('all')
  const [category, setCategory] = useState('all')
  const [picked, setPicked] = useState(today())
  const [filtering, setFiltering] = useState(false)
  const uid = me.uid
  const her = partner?.name || '對方'
  const chosen = ledger === 'all' || ledger === 'debts' || ledgers.some((l) => l.id === ledger) ? ledger : 'all'
  const filtered = chosen !== 'all' || category !== 'all'
  const sum = summarize(filterRecords(records, uid, { month }))
  const list = filterRecords(records, uid, { month, ledger: chosen, category })
  const cats = summarize(filterRecords(records, uid, { month, ledger: chosen })).categories
  const shared = ledgers.filter((l) => l.type === 'shared')
  const bills = shared.flatMap((l) => entries[l.id] || []).filter((e) => e.type === 'expense' && monthOf(e.date) === month)
  const all = bills.reduce((t, e) => t + e.amount, 0)
  const mine = bills.filter((e) => e.paidBy === uid).reduce((t, e) => t + e.amount, 0)
  const owe = shared.reduce((t, l) => { const s = settle(entries[l.id] || []); return s ? t + (s.to === uid ? s.amount : -s.amount) : t }, 0)
  const friends = (dir) => debts.filter((d) => d.dir === dir).reduce((t, d) => t + d.left, 0)
  const unpaid = [owe > 0 && [`${her}要還我`, owe, 'pos'], owe < 0 && [`我要還${her}`, -owe, 'neg'],
    friends('lent') > 0 && ['朋友要還我', friends('lent'), 'pos'], friends('owed') > 0 && ['我要還朋友', friends('owed'), 'neg']].filter(Boolean)
  // 對方幫我記的、但錢是從我這裡付的：要我自己選帳戶，餘額才會對
  const todo = flat.filter((e) => e.createdBy !== uid && ((e.paidBy === uid && e.accountId === null) || (e.to === uid && e.toAccountId === null)))
  // 切到別的月份時，預設看那個月最後有紀錄的一天
  const inMonth = filterRecords(records, uid, { month }).sort(byNewest)
  const day = monthOf(picked) === month ? picked : inMonth[0]?.e.date || `${month}-01`
  const ofDay = inMonth.filter((r) => r.e.date === day)
  const daySum = summarize(ofDay)
  const recent = [...list].sort(byNewest).slice(0, 5)
  const clear = () => { setLedger('all'); setCategory('all') }
  return <>
    <MonthNav value={month} onChange={setMonth} />
    <section className="hero">
      <HeroArt look={app.look} />
      <p>這個月支出</p>
      <Money n={sum.expense} className="huge" />
      <dl><div><dt>收入</dt><dd><Money n={sum.income} /></dd></div><div><dt>結餘</dt><dd><Money n={sum.balance} /></dd></div></dl>
    </section>
    <section>
      <Calendar month={month} day={day} records={inMonth} onPick={setPicked} />
      <div className="head"><h2>{day === today() ? '今天 ' : ''}{dateText(day)}</h2>{daySum.expense !== 0 && <span className="hint">支出 <Money n={daySum.expense} /></span>}</div>
      {ofDay.length > 0 && <ul className="rows">{ofDay.map((r) => <EntryRow key={r.l.id + r.e.id} app={app} rec={r} showLedger hideDate />)}</ul>}
      <div className="two"><button className="btn" onClick={() => app.open({ kind: 'entry', preset: { date: day } })}>{ofDay.length ? '這天再記一筆' : '這天記一筆'}</button>
        <button className="btn" onClick={() => go('records')}>全部紀錄</button></div>
    </section>
    {todo.length > 0 && <section className="todo">
      <p>有 {todo.length} 筆是對方幫你記的，選一下用哪個帳戶，餘額才會正確。</p>
      <button className="btn" onClick={() => app.open({ kind: 'entry', entry: todo[0], ledger: ledgers.find((l) => (entries[l.id] || []).includes(todo[0])) })}>選帳戶</button>
    </section>}
    {all > 0 && <section>
      <h2>一起花的</h2>
      <button className="together" onClick={() => go(shared.length === 1 ? 'ledger' : 'ledgers', shared.length === 1 ? shared[0].id : undefined)}>
        <Money n={all} className="mid" />
        <span className="versus" aria-hidden="true">{mine > 0 && <i style={{ flex: mine }} />}{all > mine && <i className="b" style={{ flex: all - mine }} />}</span>
        <span className="line"><span><i className="dot" />我付 <Money n={mine} /></span><span><i className="dot b" />{her}付 <Money n={all - mine} /></span></span>
      </button>
    </section>}
    {unpaid.length > 0 && <section><h2>還沒還清</h2>
      <ul className="rows">{unpaid.map(([label, n, tone]) => <Line key={label} label={label} n={n} tone={tone} onClick={() => go('debts')} />)}</ul></section>}
    <section><h2>我的錢</h2><ul className="rows">
      <Line label="銀行" n={totals.bank} onClick={() => go('accounts')} />
      <Line label="現金" n={totals.cash} onClick={() => go('accounts')} />
      <Line label="存款" n={totals.savings} onClick={() => go('accounts', 'savings')} />
    </ul></section>
    <section>
      <div className="head"><h2>錢花在哪</h2><button className="link" aria-expanded={filtering} onClick={() => { if (filtering) clear(); setFiltering(!filtering) }}>{filtering ? '清除篩選' : '篩選'}</button></div>
      {filtering && <div className="two">
        <Select label="帳本" value={chosen} onChange={setLedger} options={ledgerOptions(app)} />
        <Select label="分類" value={category} onChange={setCategory} options={categoryOptions} />
      </div>}
      {cats.length > 0 ? <SpendingPie cats={cats} selected={category} onSelect={(c) => setCategory(category === c ? 'all' : c)} /> : <Empty>這個月還沒有支出。</Empty>}
      {chosen === 'all' && sum.refund > 0 && <p className="hint">付出去 {money(sum.paid)}，扣掉還給我的 {money(sum.refund)}，所以支出是 {money(sum.expense)}。</p>}
    </section>
    <Trend records={filterRecords(records, uid, { ledger: chosen, category })} month={month} onMonth={setMonth} />
    {filtered && <section><h2>符合篩選的紀錄</h2>
      {recent.length ? <ul className="rows">{recent.map((r) => <EntryRow key={r.l.id + r.e.id} app={app} rec={r} showLedger />)}</ul> : <Empty>這個範圍還沒有紀錄。</Empty>}
    </section>}
  </>
}
