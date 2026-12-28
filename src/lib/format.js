const pad = (n) => String(n).padStart(2, '0')
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const monthOf = (date) => date.slice(0, 7)
export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const parts = (date) => date.split('-').map(Number)
/** 週幾，0＝週日 */
export const weekday = (date) => { const [y, m, d] = parts(date); return new Date(y, m - 1, d).getDay() }
export const WEEK = ['日', '一', '二', '三', '四', '五', '六']
export const isWeekend = (date) => weekday(date) % 6 === 0
/** 2026-12-28 → 12月28日 週一（不是今年才加年份） */
export const dateText = (date) => {
  const [y, m, d] = parts(date)
  return `${y === new Date().getFullYear() ? '' : `${y}年`}${m}月${d}日 週${WEEK[weekday(date)]}`
}
/** 月曆格子：從週日開始，前面補空格 */
export function monthDays(month) {
  const [y, m] = parts(month)
  const blanks = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate()
  return [...Array(blanks).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${pad(i + 1)}`)]
}
export const money = (n) => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`

export const TYPE = { expense: '支出', income: '收入', repay: '還款', deposit: '存入', withdraw: '取出', interest: '利息' }
export const CATEGORIES = {
  expense: ['餐飲', '交通', '購物', '日用品', '娛樂', '住宿', '帳單', '醫療', '學習', '禮物', '旅遊', '其他'],
  income: ['薪水', '兼職', '生活費', '獎金', '投資', '退款', '其他'],
}
export const TYPES_OF = {
  personal: ['expense', 'income'],
  shared: ['expense', 'income', 'repay'],
  savings: ['deposit', 'withdraw', 'interest'],
}

export function toCsv(rows) {
  const cell = (v) => {
    let s = String(v ?? '')
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}` // 避免被 Excel 當成公式
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
}
