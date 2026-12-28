import { WEEK, dateText, isWeekend, money, monthDays, today } from '../lib/format.js'
import { summarize } from '../lib/calc.js'

/** 月曆：有支出的日子一個橘點、有收入一個藍點，點日期看那天 */
export default function Calendar({ month, day, records, onPick }) {
  const byDay = Object.groupBy ? Object.groupBy(records, (r) => r.e.date) : records.reduce((o, r) => ({ ...o, [r.e.date]: [...(o[r.e.date] || []), r] }), {})
  return <div className="cal">
    <div className="week" aria-hidden="true">{WEEK.map((w, i) => <span key={w} className={i % 6 ? '' : 'we'}>週{w}</span>)}</div>
    <div>{monthDays(month).map((d, i) => {
      if (!d) return <span key={i} />
      const s = summarize(byDay[d] || [])
      const label = [dateText(d), s.paid && `付出 ${money(s.paid)}`, (s.income || s.refund) && `收到 ${money(s.income + s.refund)}`].filter(Boolean).join('，')
      return <button key={d} className={`${isWeekend(d) ? 'we' : ''} ${d === today() ? 'now' : ''}`} aria-pressed={d === day} aria-label={label} onClick={() => onPick(d)}>
        <b>{Number(d.slice(8))}</b><i>{s.paid > 0 && <u />}{(s.income > 0 || s.refund > 0) && <u className="in" />}</i></button>
    })}</div>
  </div>
}
