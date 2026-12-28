import { useState } from 'react'
import { CATEGORIES, TYPE, toCsv, today } from '../lib/format.js'
import { Chips, Confirm, Empty, Field, Icon, Seg, Sheet } from '../ui.jsx'
import { LOOKS } from '../looks.js'
import HeroArt from '../pages/HeroArt.jsx'
import { MoneySwitch, SpendingSwitches } from '../pages/ShareMoney.jsx'
import { ledgerName, who } from '../names.js'

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function Pairing({ app }) {
  const { me, db, partner, invites, run, toast } = app
  const [url, setUrl] = useState('')
  const pending = invites.filter((i) => i.status === 'pending')
  const invite = async () => {
    const code = await run(() => db.createInvite(me, invites))
    if (code) setUrl(`${location.origin}/?join=${code}&openExternalBrowser=1`)
  }
  const send = async () => {
    try {
      if (navigator.share) await navigator.share({ title: '記帳本', text: `${me.name} 邀請你一起記帳`, url })
      else { await navigator.clipboard.writeText(url); toast('連結已複製') }
    } catch { /* 使用者取消分享 */ }
  }
  if (partner) return <section><h3>一起記帳的人</h3><p className="status"><b>{partner.name}</b>已配對</p>
    <Confirm ask="再按一次解除配對" onConfirm={async () => { if (await run(() => db.unlink(me.uid, partner.uid))) toast('已解除配對') }}>解除配對</Confirm>
    <p className="hint">解除後，彼此馬上看不到對方的個人帳本；共同帳本的紀錄兩個人都還留著。</p></section>
  return <section><h3>一起記帳的人</h3>
    {url ? <div className="invite"><p>把連結傳給對方，7 天內有效，只能用一次。</p>
      <input readOnly value={url} aria-label="邀請連結" onFocus={(e) => e.target.select()} /><button className="btn primary wide" onClick={send}>傳送連結</button></div>
      : <button className="btn primary wide" onClick={invite}>{pending.length ? '重新產生邀請連結' : '邀請對方'}</button>}
    {pending.length > 0 && <button className="btn wide" onClick={async () => { if (await run(() => db.cancelInvites(invites))) { setUrl(''); toast('邀請已取消') } }}>取消邀請</button>}
  </section>
}

function Favorites({ app }) {
  const { me, db, profile, run } = app
  const list = profile.favorites || []
  const [edit, setEdit] = useState(null) // { i, type, item, category }，i = -1 是新增
  const save = async (next) => { if (await run(() => db.saveFavorites(me.uid, next))) setEdit(null) }
  const submit = (e) => {
    e.preventDefault()
    const f = { type: edit.type, item: edit.item.trim(), category: edit.category }
    const rest = list.filter((x, i) => i !== edit.i && !(x.type === f.type && x.item === f.item))
    save(edit.i < 0 ? [...rest, f] : [...rest.slice(0, edit.i), f, ...rest.slice(edit.i)])
  }
  return <section><h3>常用項目</h3>
    {edit ? <form onSubmit={submit}>
      <Seg label="類型" value={edit.type} onChange={(type) => setEdit({ ...edit, type, category: CATEGORIES[type][0] })} options={[['expense', '支出'], ['income', '收入']]} />
      <Field label="名稱"><input autoFocus value={edit.item} maxLength={40} required onChange={(e) => setEdit({ ...edit, item: e.target.value })} /></Field>
      <Chips label="分類" value={edit.category} onChange={(category) => setEdit({ ...edit, category })} options={CATEGORIES[edit.type].map((c) => [c, c])} />
      <div className="two"><button type="button" className="btn" onClick={() => setEdit(null)}>取消</button><button className="btn primary" disabled={!edit.item.trim()}>儲存</button></div>
      {edit.i >= 0 && <Confirm ask="再按一次刪除" onConfirm={() => save(list.filter((_, i) => i !== edit.i))}>刪除這個常用項目</Confirm>}
    </form> : <>
      {list.length ? <ul className="rows">{list.map((f, i) => <li key={f.type + f.item}><button onClick={() => setEdit({ i, ...f })}>
        <span className="what"><b>{f.item}</b><small>{TYPE[f.type]}・{f.category}</small></span><Icon name="next" size={18} /></button></li>)}</ul>
        : <Empty>記帳時按項目旁邊的星星，或在這裡新增。沒釘選的也會依使用次數自動出現。</Empty>}
      <button className="btn wide" disabled={list.length >= 60} onClick={() => setEdit({ i: -1, type: 'expense', item: '', category: '餐飲' })}>新增常用項目</button></>}
  </section>
}

export default function SettingsSheet({ app, onClose }) {
  const { me, db, profile, ledgers, entries, accounts, moves, debts, partner, run, toast } = app
  const csv = () => {
    const acc = (id) => accounts.find((a) => a.id === id)?.name || ''
    const rows = [['帳本', '日期', '類型', '項目', '分類', '金額', '付款人', '收款人', '帳戶', '我的份', '備註']]
    for (const l of ledgers) for (const e of [...(entries[l.id] || [])].sort((a, b) => a.date.localeCompare(b.date)))
      rows.push([ledgerName(app, l), e.date, TYPE[e.type], e.item, e.category, e.amount, who(app, l, e.paidBy), e.to ? who(app, l, e.to) : '', acc(e.to === me.uid ? e.toAccountId : e.accountId), e.split ? e.split[me.uid] || 0 : '', e.note])
    for (const m of moves) rows.push(['帳戶互轉', m.date, '轉帳', `${acc(m.from)} → ${acc(m.to)}`, '', m.amount, '我', '', '', '', m.note])
    for (const d of debts) {
      rows.push(['朋友欠款', d.date, d.dir === 'lent' ? '別人欠我' : '我欠別人', d.note, d.category, d.amount, d.dir === 'lent' ? '我' : d.person, '', acc(d.accountId), d.myShare ?? '', d.person])
      for (const r of d.repayments) rows.push(['朋友欠款', r.date, '還款', d.note, '', r.amount, d.dir === 'lent' ? d.person : '我', d.dir === 'lent' ? '我' : d.person, acc(r.accountId), '', ''])
    }
    download(`記帳本 ${today()}.csv`, toCsv(rows), 'text/csv;charset=utf-8')
  }
  const json = () => download(`記帳本備份 ${today()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), profile, ledgers: ledgers.map((l) => ({ ...l, entries: entries[l.id] || [] })), accounts, moves, debts }, null, 2), 'application/json')
  return <Sheet title="設定" onClose={onClose}>
    <section className="profile">{me.photo && <img src={me.photo} alt="" referrerPolicy="no-referrer" width="44" height="44" />}<div><b>{me.name}</b><small>{me.email}</small></div></section>
    <Pairing app={app} />
    <section><h3>要給{partner?.name || '對方'}看什麼</h3><ul className="rows"><SpendingSwitches app={app} /><MoneySwitch app={app} /></ul></section>
    <section><h3>外觀風格</h3><div className="looks" role="group" aria-label="外觀風格">{LOOKS.map((k) => <button key={k.id} aria-pressed={app.look === k.id} aria-label={k.name} onClick={() => app.setLook(k.id)}>
      <span className="mini" data-look={k.id}><span className="hero"><HeroArt look={k.id} /><span>$520</span></span><em><u /><u /><u /></em></span>
      <span><b>{k.name}</b><small>{k.hint}</small></span></button>)}</div><p className="hint">只改這支手機，對方可以選自己喜歡的。</p></section>
    <Favorites app={app} />
    {!db.demo && <section><h3>備份</h3><p className="hint">免費方案沒有自動備份，建議每個月下載一次。CSV 可以用 Excel 打開。</p>
      <div className="two"><button className="btn" onClick={csv}>下載 CSV</button><button className="btn" onClick={json}>下載完整備份</button></div></section>}
    {!db.demo && <button className="btn wide" onClick={() => run(() => db.logout())}>登出</button>}
  </Sheet>
}
