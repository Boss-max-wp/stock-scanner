import { useEffect, useRef, useState } from 'react'
import { WEEK, isWeekend, money, shiftMonth, weekday } from './lib/format.js'

const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', book: 'M6 4h12v16H6zM9 4v16M12 9h3M12 13h3', plus: 'M12 5v14M5 12h14',
  wallet: 'M4 7h15v12H4zM4 7l11-3v3M15 13h4', swap: 'M5 9h13l-4-4M19 15H6l4 4', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4',
  pin: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.7 9.6 9z',
}
export const Icon = ({ name, size = 22, fill }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
export const Money = ({ n, sign, className = '' }) => <span className={`num ${className}`}>{sign && n > 0 ? '+' : ''}{money(n)}</span>

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button type="button" className="iconbtn" onClick={onClose} aria-label="關閉"><Icon name="close" /></button></header>
        {children}
      </div>
    </dialog>
  )
}
const Options = (cls, item) => ({ label, options, value, onChange }) => (
  <div className={cls} role="group" aria-label={label}>
    {options.map(([v, text]) => <button key={v} type="button" className={item} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
  </div>
)
export const Seg = Options('seg')
export const Chips = Options('chips', 'chip')
export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
export const Select = ({ label, value, onChange, options }) => (
  <Field label={label}><select value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select></Field>
)
export const DateField = ({ value, onChange }) => <Field label={value ? `日期（週${WEEK[weekday(value)]}）` : '日期'}><input type="date" required value={value} onChange={(e) => onChange(e.target.value)} /></Field>
export const NoteField = ({ value, onChange }) => <Field label="備註（可不填）"><input value={value} maxLength={200} onChange={(e) => onChange(e.target.value)} /></Field>

export function Amount({ value, onChange, big, negative, ...rest }) {
  const clean = (s) => {
    const t = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    return (negative && /^\s*[-−]/.test(t) ? '-' : '') + t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9)
  }
  return (
    <div className={`amount ${big ? 'big' : ''}`}><span aria-hidden="true">$</span>
      <input inputMode={negative ? 'text' : 'numeric'} autoComplete="off" placeholder="0" value={value} onChange={(e) => onChange(clean(e.target.value))} {...rest} />
    </div>
  )
}
export function Confirm({ children, ask, onConfirm, className = 'btn danger' }) {
  const [armed, arm] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => arm(false), 4000); return () => clearTimeout(t) }, [armed])
  return <button type="button" className={`${className} ${armed ? 'armed' : ''}`} onClick={() => { armed ? onConfirm() : arm(true) ; if (armed) arm(false) }}>{armed ? ask : children}</button>
}
export const Switch = ({ on, onChange, label }) => <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><i /></button>
export const Empty = ({ children, action }) => <div className="empty"><p>{children}</p>{action}</div>
export function MonthNav({ value, onChange }) {
  const [y, m] = value.split('-')
  return (
    <div className="month">
      <button className="iconbtn" onClick={() => onChange(shiftMonth(value, -1))} aria-label="上個月"><Icon name="back" /></button>
      <h1>{y} 年 {Number(m)} 月</h1>
      <button className="iconbtn" onClick={() => onChange(shiftMonth(value, 1))} aria-label="下個月"><Icon name="next" /></button>
    </div>
  )
}
/** 儲存時表單先不關，成功才關；失敗會留著剛剛填的內容。 */
export function useSaving(app, onClose) {
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const save = async (fn, done) => {
    if (lock.current) return
    lock.current = true; setBusy(true)
    const r = await app.run(fn)
    lock.current = false; setBusy(false)
    if (r !== null) { onClose(); if (done) app.toast(done) }
    return r
  }
  return [busy, save]
}
/** 清單左邊的日期：幾號、幾月、週幾 */
export function Day({ date }) {
  const [, m, d] = date.split('-')
  return <time dateTime={date}><b>{Number(d)}</b><span>{Number(m)}月</span><span className={isWeekend(date) ? 'we' : ''}>週{WEEK[weekday(date)]}</span></time>
}
