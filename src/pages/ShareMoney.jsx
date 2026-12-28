import { Switch } from '../ui.jsx'
const Row = ({ title, on, children, onChange, label }) => <li><div>
  <span className="what"><b>{title}</b><small>{children}</small></span>
  {onChange && <Switch on={on} onChange={onChange} label={label} />}
</div></li>

/** 開關：我有多少錢（只有合計） */
export function MoneySwitch({ app }) {
  const { me, db, partner, sharing, loaded, totals, run, toast } = app
  const change = async (on) => {
    if (await run(() => (on ? db.shareSummary(me.uid, partner.uid, totals) : db.hideSummary(me.uid)))) toast(on ? `${partner.name}現在看得到你有多少錢` : '已關閉，對方看不到了')
  }
  return <Row title="我有多少錢" on={sharing} label="給對方看我有多少錢" onChange={partner && loaded ? change : null}>
    銀行、現金、存款各剩多少{partner ? (sharing ? `。${partner.name}看得到` : '。只有我看得到') : '。配對後才能打開'}</Row>
}
/** 開關：我花了什麼（整本個人帳本） */
export function SpendingSwitches({ app }) {
  const { me, db, ledgers, partner, run, toast } = app
  const mine = ledgers.filter((l) => l.type === 'personal' && l.ownerUid === me.uid)
  return mine.map((l) => <Row key={l.id} title={mine.length > 1 ? `我花了什麼：${l.name}` : '我花了什麼'} on={l.share} label={`分享${l.name}`}
    onChange={async (v) => { if (await run(() => db.updateLedger(l.id, { share: v }))) toast(v ? '已開啟分享' : '已關閉，對方看不到了') }}>
    個人帳本的每一筆收入和支出{l.share ? (partner ? `。${partner.name}看得到，不能改` : '。配對後對方看得到') : '。只有我看得到'}</Row>)
}
