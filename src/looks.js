// 外觀風格。顏色在 looks.css；選擇存在這支手機，兩個人可以各用各的。
export const LOOKS = [
  { id: 'green', name: '清爽綠', hint: '原本的，跟著手機深淺色', bar: null },
  { id: 'ash', name: '暗灰', hint: '深夜書桌、檯燈光', bar: '#171615' },
  { id: 'dusk', name: '夜景', hint: '晚霞和城市燈光', bar: '#10131f' },
  { id: 'cute', name: 'Q 版', hint: '圓滾滾的小錢錢', bar: '#f7f6f3', font: 'Huninn' },
  { id: 'sketch', name: '手繪', hint: '筆記本塗鴉', bar: '#faf6ec', font: 'LXGW+WenKai+TC:wght@400;700' },
]
let current = 'green'
try { current = localStorage.getItem('look') || current } catch { /* 無痕模式 */ }
if (!LOOKS.some((l) => l.id === current)) current = 'green'
export const getLook = () => current

export function applyLook(id = current) {
  current = id
  try { localStorage.setItem('look', id) } catch { /* 無痕模式 */ }
  const look = LOOKS.find((l) => l.id === id)
  document.documentElement.dataset.look = id
  // 字型只在用到時才下載；載不到就用手機內建字型
  if (look.font && !document.getElementById(`font-${id}`))
    document.head.append(Object.assign(document.createElement('link'), { id: `font-${id}`, rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${look.font}&display=swap` }))
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.dataset.auto ??= m.content; m.content = look.bar || m.dataset.auto })
}
