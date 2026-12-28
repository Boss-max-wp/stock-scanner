import { settle } from '../lib/calc.js'
import { Icon, Money, Sheet } from '../ui.jsx'
import { ledgerName } from '../names.js'

/** 右上角圓圈：跟對方有關的都在這裡 */
export default function PartnerSheet({ app, onClose }) {
  const { me, db, partner, theirMoney, ledgers, entries, go, open } = app
  if (!partner) return null
  const theirs = ledgers.filter((l) => l.type === 'personal' && l.ownerUid === partner.uid)
  const owe = ledgers.filter((l) => l.type === 'shared').reduce((t, l) => { const s = settle(entries[l.id] || []); return s ? t + (s.to === me.uid ? s.amount : -s.amount) : t }, 0)
  const visit = (...to) => { onClose(); go(...to) }
  return <Sheet title={partner.name} onClose={onClose}>
    <p className="status">{owe === 0 ? '目前互不相欠' : <>{owe > 0 ? `${partner.name}還要給我` : `我還要給${partner.name}`} <Money n={Math.abs(owe)} /></>}</p>
    <section><h3>{partner.name}有多少錢</h3>{theirMoney
      ? <div className="trio"><div><span>銀行</span><Money n={theirMoney.bank} /></div><div><span>現金</span><Money n={theirMoney.cash} /></div><div><span>存款</span><Money n={theirMoney.savings} /></div></div>
      : <p className="hint">對方沒有打開。</p>}</section>
    <section><h3>{partner.name}花了什麼</h3>{theirs.length
      ? <ul className="rows">{theirs.map((l) => <li key={l.id}><button onClick={() => visit('ledger', l.id)}><span className="what"><b>{ledgerName(app, l)}</b><small>只能看</small></span><Icon name="next" size={18} /></button></li>)}</ul>
      : <p className="hint">對方沒有打開。</p>}</section>
    <button className="btn wide" onClick={() => open({ kind: 'settings' })}>設定我要給對方看什麼</button>
    {db.demo && <button className="btn primary wide" onClick={() => db.demo.switchTo(partner.uid)}>試玩：換成{partner.name}的手機</button>}
  </Sheet>
}
