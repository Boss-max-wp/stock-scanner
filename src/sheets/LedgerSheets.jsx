import { useState } from 'react'
import { Amount, Confirm, Field, Seg, Sheet, Switch, useSaving } from '../ui.jsx'
import { who } from '../names.js'

export function NewLedgerSheet({ app, type: first = 'personal', onClose }) {
  const { me, db, partner, go } = app
  const [type, setType] = useState(first)
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [both, setBoth] = useState(!!partner)
  const [busy, save] = useSaving(app, onClose)
  const submit = async (e) => {
    e.preventDefault()
    const id = await save(() => db.createLedger(me, type, name.trim(), type === 'shared' || (type === 'savings' && both) ? partner : null, type === 'savings' ? Number(goal) || 0 : 0))
    if (id) go('ledger', id)
  }
  return <Sheet title="新增帳本" onClose={onClose}><form onSubmit={submit}>
    <Seg label="帳本種類" value={type} onChange={setType} options={[['personal', '個人'], ['shared', '共同'], ['savings', '存款']]} />
    <Field label="名稱"><input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} placeholder={{ personal: '例如：兼職', shared: '例如：旅行', savings: '例如：旅遊基金' }[type]} /></Field>
    {type === 'savings' && <Field label="目標金額（可不填）"><Amount value={goal} onChange={setGoal} /></Field>}
    {type === 'savings' && partner && <div className="line"><span>和{partner.name}一起存</span><Switch on={both} onChange={setBoth} label="一起存" /></div>}
    {type === 'shared' && !partner && <p className="hint">還沒有配對。可以先建立，配對後再把對方加進來。</p>}
    <button className="btn primary wide" disabled={busy || !name.trim()}>建立</button>
  </form></Sheet>
}

export function LedgerSheet({ app, id, onClose }) {
  const { me, db, ledgers, partner, run, toast, go } = app
  const l = ledgers.find((x) => x.id === id)
  const [name, setName] = useState(l?.name || '')
  const [goal, setGoal] = useState(l?.goal ? String(l.goal) : '')
  const [pct, setPct] = useState(null)
  if (!l) return null
  const own = l.ownerUid === me.uid, other = l.members.find((u) => u !== me.uid)
  const mine = pct ?? l.ratio?.[me.uid] ?? 50
  const update = async (x, msg) => { if (await run(() => db.updateLedger(id, x))) toast(msg) }
  return <Sheet title={l.name} onClose={onClose}>
    {l.type === 'personal' && <section><div className="line"><b>分享整本帳本</b><Switch on={l.share} label="分享整本帳本" onChange={(v) => update({ share: v }, v ? '已開啟分享' : '已關閉，對方現在看不到了')} /></div>
      <p className="hint">{!l.share ? '只有你看得到。' : partner ? `${partner.name}看得到整本，但不能修改。` : '目前沒有配對，所以只有你看得到。配對後對方可以看。'}</p></section>}
    {l.type !== 'personal' && <section><h3>成員</h3><ul className="rows">{l.members.map((u) => <li key={u}><div><span className="what"><b>{who(app, l, u)}</b><small>{u === l.ownerUid ? '建立的人' : '可以記帳和修改'}</small></span></div></li>)}</ul>
      {own && !other && partner && <button className="btn primary wide" onClick={async () => { if (await run(() => db.addPartnerTo(l, me, partner))) toast('已加入') }}>讓{partner.name}加入這本</button>}</section>}
    {l.type === 'shared' && other && <section><h3>預設分帳比例</h3>
      <div className="ratio"><span>我 <b className="num">{mine}%</b></span><input type="range" min="0" max="100" step="5" value={mine} onChange={(e) => setPct(Number(e.target.value))} aria-label="我負擔的比例" /><span>{who(app, l, other)} <b className="num">{100 - mine}%</b></span></div>
      <button className="btn wide" disabled={pct === null} onClick={() => { update({ ratio: { [me.uid]: mine, [other]: 100 - mine } }, '之後的新紀錄會照這個比例'); setPct(null) }}>儲存比例</button></section>}
    {own && <section><h3>帳本資料</h3>
      <Field label="名稱"><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      {l.type === 'savings' && <Field label="目標金額"><Amount value={goal} onChange={setGoal} /></Field>}
      <button className="btn wide" disabled={!name.trim()} onClick={() => update({ name: name.trim(), ...(l.type === 'savings' && { goal: Number(goal) || 0 }) }, '已儲存')}>儲存</button>
      {l.id !== `p-${me.uid}` && <Confirm ask={other ? '兩個人的紀錄都會刪掉，再按一次' : '再按一次，永久刪除整本'} onConfirm={async () => { onClose(); go(l.type === 'savings' ? 'accounts' : 'ledgers'); if (await run(() => db.deleteLedger(id))) toast('帳本已刪除') }}>刪除帳本</Confirm>}
    </section>}
  </Sheet>
}
