import { useState } from 'react'
import { CATEGORIES, TYPES_OF, TYPE, money, today } from '../lib/format.js'
import { savingsBalance, settle, splitByWeight, suggestions } from '../lib/calc.js'
import { Amount, Chips, Confirm, DateField, Field, Icon, NoteField, Seg, Sheet, useSaving } from '../ui.jsx'
import { canEdit, who } from '../names.js'
import AccountSelect from './AccountSelect.jsx'

const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch { /* 無痕模式 */ } return null }

export default function EntrySheet({ app, ledger, entry, preset = {}, onClose }) {
  const { me, db, accounts, profile, flat, entries } = app
  const uid = me.uid
  const writable = app.ledgers.filter((l) => canEdit(l, uid))
  const init = entry || preset
  const [id] = useState(() => entry?.id || db.newId())
  const [lid, setLid] = useState(() => ledger?.id || writable.find((l) => l.id === remember('last-ledger'))?.id || writable[0].id)
  const l = writable.find((x) => x.id === lid)
  const [type, setType] = useState(init.type || TYPES_OF[l?.type || 'personal'][0])
  const [amount, setAmount] = useState(init.amount ? String(init.amount) : '')
  const [item, setItem] = useState(init.item || '')
  const [category, setCategory] = useState(init.category || '')
  const [date, setDate] = useState(init.date || today())
  const [note, setNote] = useState(init.note || '')
  const [paidBy, setPaidBy] = useState(init.paidBy || uid)
  const usable = (a) => accounts.some((x) => x.id === a && !x.archived)
  const [account, setAccount] = useState(() => {
    const old = entry && (entry.to === uid ? entry.toAccountId : entry.paidBy === uid ? entry.accountId : null)
    if (typeof old === 'string') return old
    const last = remember('last-account')
    return usable(last) ? last : accounts.find((a) => !a.archived)?.id || ''
  })
  const [mode, setMode] = useState(entry?.splitMode || 'equal')
  const other = l?.members.find((u) => u !== uid)
  // 自訂比例／金額只記「我的」那份，對方自動是剩下的，所以加總一定對
  const [pct, setPct] = useState(() => String(entry?.splitMode === 'ratio' ? entry.weights?.[uid] ?? 0 : l?.ratio?.[uid] ?? 50))
  const [mineAmt, setMineAmt] = useState(() => (entry?.splitMode === 'amount' ? String(entry.split?.[uid] || 0) : ''))
  const [busy, save] = useSaving(app, onClose)
  if (!l) return <Sheet title="記一筆" onClose={onClose}><p className="hint">這本帳本已經不能修改了。</p></Sheet>

  const n = Number(amount) || 0
  const two = !!other
  const flow = type === 'expense' || type === 'income'
  const splitting = l.type === 'shared' && flow
  const to = type === 'repay' ? l.members.find((u) => u !== paidBy) : null
  const oldRatio = entry?.splitMode === 'equal' && entry.weights
  const equal = oldRatio || (l.ratio && other in l.ratio ? l.ratio : { [uid]: 1, [other]: 1 })
  const weights = !splitting ? null : !two ? { [uid]: 1 } : mode === 'equal' ? equal
    : mode === 'ratio' ? { [uid]: Number(pct) || 0, [other]: 100 - (Number(pct) || 0) }
      : mode === 'advance' ? { [paidBy === uid ? other : uid]: 1 } : null
  const split = !splitting ? null : weights ? splitByWeight(n, weights, paidBy) : { [uid]: Number(mineAmt) || 0, [other]: n - (Number(mineAmt) || 0) }
  const usesAccount = type !== 'interest' && (paidBy === uid || to === uid)

  // 檢查：還款不能超過目前欠款、取出不能超過存款（修改時先扣掉原本這筆）
  const rest = (entries[lid] || []).filter((e) => e.id !== id)
  let problem = ''
  if (type === 'repay') {
    const s = settle(rest)
    const owed = s?.from === paidBy ? s.amount : 0
    if (n > owed) problem = owed ? `${who(app, l, paidBy)}目前只欠 ${money(owed)}。` : `${who(app, l, paidBy)}目前沒有欠款，可能對方已經記過這筆還款。`
  } else if (type === 'withdraw' && n > savingsBalance(rest)) problem = `這本存款目前只有 ${money(savingsBalance(rest))}。`
  else if (splitting && two && mode === 'amount' && split[other] < 0) problem = '我的部分不能超過總額。'

  const pickLedger = (v) => {
    const next = writable.find((x) => x.id === v)
    setLid(v); setPaidBy(uid); setMode('equal'); setPct(String(next.ratio?.[uid] ?? 50))
    if (!TYPES_OF[next.type].includes(type)) { setType(TYPES_OF[next.type][0]); setCategory('') }
  }
  const pickType = (v) => {
    setType(v); setCategory('')
    if (v === 'repay') { const s = settle(rest); if (s) { setPaidBy(s.from); if (!n) setAmount(String(s.amount)) } }
  }
  const submit = (ev) => {
    ev.preventDefault()
    // 對方的帳戶只有對方能選：沒換人就保留原本的，換人就清空讓對方自己補
    const accountOf = (person, key, was) => person === uid ? account : was === person ? entry[key] : null
    const data = {
      type, amount: n, date, item: type === 'repay' ? '' : item.trim(), category: flow ? category || '其他' : '', note: note.trim(), paidBy,
      accountId: type === 'interest' ? null : accountOf(paidBy, 'accountId', entry?.paidBy),
      to, toAccountId: to ? accountOf(to, 'toAccountId', entry?.to) : null,
      split, splitMode: splitting ? (two ? mode : 'equal') : null, weights,
    }
    save(async () => {
      await db.saveEntry(l.id, id, entry, data, uid)
      remember('last-ledger', l.id)
      if (usesAccount && account) remember('last-account', account)
    }, entry ? '已更新' : '已記下')
  }

  const favs = profile.favorites || []
  const isFav = (f) => f.type === type && f.item === item.trim()
  const pinned = favs.some(isFav)
  const togglePin = () => app.run(() => db.saveFavorites(uid, pinned ? favs.filter((f) => !isFav(f)) : [...favs, { type, item: item.trim(), category: category || '其他' }].slice(-60)))
  const quick = flow && !item ? suggestions(type, uid, flat, favs) : []
  const label = { equal: l.ratio && l.ratio[uid] !== 50 ? '照預設比例' : '一人一半', ratio: '自訂比例', amount: '自訂金額', advance: '全算另一人' }

  return (
    <Sheet title={entry ? '修改紀錄' : '記一筆'} onClose={onClose}>
      <form onSubmit={submit}>
        {!entry && !ledger && writable.length > 1 && <Chips label="帳本" value={lid} onChange={pickLedger} options={writable.map((x) => [x.id, x.name])} />}
        <Seg label="類型" value={type} onChange={pickType} options={TYPES_OF[l.type].filter((t) => t !== 'repay' || two).map((t) => [t, TYPE[t]])} />
        <Amount big autoFocus={!entry} value={amount} onChange={setAmount} aria-label="金額" />
        {flow && <>
          <div className="with">
            <Field label="項目"><input value={item} maxLength={40} onChange={(e) => setItem(e.target.value)} placeholder="例如：午餐" /></Field>
            {item.trim() && <button type="button" className="iconbtn" aria-pressed={pinned} onClick={togglePin} aria-label={pinned ? '取消常用' : '設為常用'}><Icon name="pin" fill={pinned} /></button>}
          </div>
          {quick.length > 0 && <div className="chips" role="group" aria-label="常用項目">{quick.map((f) => (
            <button key={f.item} type="button" className="chip" onClick={() => { setItem(f.item); setCategory(f.category || '') }}>{f.pinned && <Icon name="pin" size={13} fill />}{f.item}</button>))}</div>}
          <div className="field"><span>分類</span><Chips label="分類" value={category} onChange={setCategory} options={CATEGORIES[type].map((c) => [c, c])} /></div>
        </>}
        {l.type === 'savings' && <Field label="項目（可不填）"><input value={item} maxLength={40} onChange={(e) => setItem(e.target.value)} /></Field>}
        {two && <div className="field"><span>{{ income: '誰收到錢', expense: '誰先付錢', repay: '誰還錢' }[type] || '誰的錢'}</span>
          <Chips label="付款人" value={paidBy} onChange={setPaidBy} options={[uid, other].map((u) => [u, type === 'repay' ? `${who(app, l, u)}還給${who(app, l, l.members.find((x) => x !== u))}` : who(app, l, u)])} /></div>}
        {splitting && two && <div className="field"><span>怎麼分</span><div className="split">
          <Chips label="分帳方式" value={mode} onChange={setMode} options={Object.entries(label)} />
          <ul>{[uid, other].map((u) => <li key={u}><span>{who(app, l, u)}</span>
            {mode === 'ratio' && <span className="pct"><input inputMode="numeric" aria-label={`${who(app, l, u)}的比例`} value={u === uid ? pct : 100 - (Number(pct) || 0)}
              onChange={(e) => { const v = Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0); setPct(String(u === uid ? v : 100 - v)) }} />%</span>}
            {mode === 'amount' && u === uid ? <Amount value={mineAmt} onChange={setMineAmt} aria-label="我的金額" /> : <span className="num">{money(split[u] || 0)}</span>}</li>)}</ul>
          {n > 0 && !problem && split[paidBy === uid ? other : uid] > 0 && <p className="hint">
            {type === 'expense' ? `${who(app, l, paidBy === uid ? other : uid)}要給${who(app, l, paidBy)}` : `${who(app, l, paidBy)}要給${who(app, l, paidBy === uid ? other : uid)}`} {money(split[paidBy === uid ? other : uid])}</p>}
        </div></div>}
        <div className="two">
          <DateField value={date} onChange={setDate} />
          {usesAccount && <AccountSelect app={app} keep={account} value={account} onChange={setAccount} label={to === uid || type === 'income' || type === 'withdraw' ? '存進哪個帳戶' : '從哪個帳戶'} />}
        </div>
        <NoteField value={note} onChange={setNote} />
        {problem && <p className="err" role="alert">{problem}</p>}
        <button className="btn primary wide" disabled={busy || !n || !date || !!problem}>{busy ? '儲存中…' : entry ? '儲存修改' : '儲存'}</button>
        {entry && <Confirm ask="再按一次刪除" onConfirm={() => save(() => db.deleteEntry(l.id, id), '已刪除，相關餘額和欠款都回復了')}>刪除這筆</Confirm>}
      </form>
    </Sheet>
  )
}
