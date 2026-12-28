import { useState } from 'react'
import { money, monthOf, shiftMonth } from '../lib/format.js'
import { summarize } from '../lib/calc.js'
import { Money } from '../ui.jsx'

// 每個分類固定一個顏色，換月份或篩選都不會變。沒有專屬顏色的在圖上合併成灰色，清單仍逐項列出。
const COLORED = ['餐飲', '交通', '購物', '日用品', '娛樂', '帳單', '旅遊', '醫療']
const slot = (c) => { const i = COLORED.indexOf(c); return i < 0 ? 'var(--c0)' : `var(--c${i + 1})` }
const percent = (n, total) => (n / total < 0.01 ? '<1%' : `${Math.round((n / total) * 100)}%`)

export function SpendingPie({ cats, selected, onSelect }) {
  const [all, setAll] = useState(false)
  const total = cats.reduce((t, [, n]) => t + n, 0)
  const amount = Object.fromEntries(cats)
  const other = cats.filter(([c]) => !COLORED.includes(c))
  const slices = [...COLORED.filter((c) => amount[c]).map((c) => ({ key: c, names: [c], n: amount[c] })),
    ...(other.length ? [{ key: '其他類', names: other.map(([c]) => c), n: other.reduce((t, [, n]) => t + n, 0) }] : [])]
  const R = 40, C = 2 * Math.PI * R, gap = slices.length > 1 ? 1.2 : 0
  let at = 0
  const hit = cats.find(([c]) => c === selected)
  return (
    <div className="pie">
      <div className="donut">
        <svg viewBox="0 0 100 100" role="img" aria-label={`支出分類圓餅圖，總共 ${money(total)}`}>
          {slices.map((s) => {
            const len = (s.n / total) * C, start = at
            at += len
            return <circle key={s.key} cx="50" cy="50" r={R} fill="none" stroke={slot(s.names[0])} strokeWidth="17" transform="rotate(-90 50 50)"
              strokeDasharray={`${Math.max(0.6, len - gap)} ${C}`} strokeDashoffset={-start} opacity={!hit || s.names.includes(selected) ? 1 : 0.25}
              onClick={() => s.names.length === 1 && onSelect(s.names[0])}><title>{`${s.key} ${money(s.n)}（${percent(s.n, total)}）`}</title></circle>
          })}
        </svg>
        <div><small>{hit ? selected : '付出去'}</small><Money n={hit ? hit[1] : total} /></div>
      </div>
      <ul className="legend">{cats.slice(0, all || cats.length <= 6 ? undefined : 5).map(([c, n]) => <li key={c}><button aria-pressed={selected === c} onClick={() => onSelect(c)}>
        <i style={{ background: slot(c) }} /><span>{c}</span><small>{percent(n, total)}</small><Money n={n} /></button></li>)}
        {cats.length > 6 && <li><button className="link" onClick={() => setAll(!all)}>{all ? '收起' : `看全部 ${cats.length} 類`}</button></li>}</ul>
    </div>
  )
}

/** 近 6 個月收入和支出。點一個月就切換到那個月。 */
export function Trend({ records, month, onMonth }) {
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5))
  const data = months.map((m) => ({ m, ...summarize(records.filter((r) => monthOf(r.e.date) === m)) }))
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]))
  if (!data.some((d) => d.income || d.expense)) return null
  return (
    <section>
      <h2>近 6 個月</h2>
      <div className="trend">
        <p className="keys"><span><i className="in" />收入</span><span><i className="ex" />支出</span></p>
        <ul>{data.map((d) => <li key={d.m}><button aria-current={d.m === month ? 'true' : undefined} onClick={() => onMonth(d.m)}
          title={`${d.m} 收入 ${money(d.income)}，支出 ${money(d.expense)}`} aria-label={`${d.m} 收入 ${money(d.income)}，支出 ${money(d.expense)}`}>
          <span className="cols"><b className="in" style={{ height: `${(d.income / max) * 100}%` }} /><b className="ex" style={{ height: `${(d.expense / max) * 100}%` }} /></span>
          <small>{Number(d.m.slice(5))}月</small></button></li>)}</ul>
        <details><summary>看數字</summary><table><thead><tr><th>月份</th><th>收入</th><th>支出</th><th>結餘</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.m}><td>{d.m}</td><td>{money(d.income)}</td><td>{money(d.expense)}</td><td>{money(d.balance)}</td></tr>)}</tbody></table></details>
      </div>
    </section>
  )
}
