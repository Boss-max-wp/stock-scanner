import { useDeferredValue, useState } from 'react'
import { TYPE, monthOf, today } from '../lib/format.js'
import { byNewest, filterRecords, summarize } from '../lib/calc.js'
import { Empty, Field, Money, MonthNav, Seg, Select } from '../ui.jsx'
import { searchLabel } from '../names.js'
import { categoryOptions, ledgerOptions } from './Home.jsx'
import EntryRow from './EntryRow.jsx'

export default function Records({ app }) {
  const [text, setText] = useState('')
  const [range, setRange] = useState('all')
  const [month, setMonth] = useState(monthOf(today()))
  const [ledger, setLedger] = useState('all')
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('all')
  const [limit, setLimit] = useState(60)
  const q = useDeferredValue(text)
  const list = filterRecords(app.records, app.me.uid, { month: range === 'month' ? month : null, ledger, type, category, text: q }, searchLabel(app)).sort(byNewest)
  const sum = summarize(list)
  return <>
    <h1>收支紀錄</h1>
    <Field label="搜尋"><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="項目、備註、金額、付款人" /></Field>
    <Seg label="期間" value={range} onChange={setRange} options={[['all', '全部時間'], ['month', '單一月份']]} />
    {range === 'month' && <MonthNav value={month} onChange={setMonth} />}
    <div className="two">
      <Select label="帳本" value={ledger} onChange={setLedger} options={ledgerOptions(app)} />
      <Select label="類型" value={type} onChange={setType} options={[['all', '全部'], ...Object.entries(TYPE)]} />
      <Select label="分類" value={category} onChange={setCategory} options={categoryOptions} />
    </div>
    <p className="hint">共 {list.length} 筆，收入 <Money n={sum.income} />，支出 <Money n={sum.expense} /></p>
    {list.length ? <ul className="rows">{list.slice(0, limit).map((r) => <EntryRow key={r.l.id + r.e.id} app={app} rec={r} showLedger />)}</ul> : <Empty>找不到符合的紀錄。</Empty>}
    {list.length > limit && <button className="btn wide" onClick={() => setLimit(limit + 60)}>再顯示 60 筆</button>}
  </>
}
