import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as db from './data/db.js'
import { accountBalance, allRecords, debtLeft, savingsBalance } from './lib/calc.js'
import { applyLook, getLook } from './looks.js'
import { Icon, Sheet } from './ui.jsx'
import icon from './icon.svg?inline'
import Home from './pages/Home.jsx'
import Records from './pages/Records.jsx'
import { Ledgers, Ledger } from './pages/Ledgers.jsx'
import { Accounts, Account } from './pages/Accounts.jsx'
import Debts from './pages/Debts.jsx'
import EntrySheet from './sheets/EntrySheet.jsx'
import { AccountSheet, MoveSheet } from './sheets/AccountSheets.jsx'
import { DebtForm, DebtDetail } from './sheets/DebtSheets.jsx'
import { NewLedgerSheet, LedgerSheet } from './sheets/LedgerSheets.jsx'
import PartnerSheet from './sheets/PartnerSheet.jsx'
import SettingsSheet from './sheets/SettingsSheet.jsx'

// 邀請連結 ?join=代碼：登入前先記著，登入後再處理
const joinCode = {
  get: () => { try { return sessionStorage.getItem('join-code') } catch { return null } },
  set: (v) => { try { v ? sessionStorage.setItem('join-code', v) : sessionStorage.removeItem('join-code') } catch { /* 無痕模式 */ } },
}
let pendingJoin = new URLSearchParams(location.search).get('join') || joinCode.get()
if (pendingJoin) {
  joinCode.set(pendingJoin)
  if (location.search.includes('join=')) history.replaceState(null, '', '/')
}

const ERRORS = {
  'permission-denied': '沒有權限，或資料剛剛被改過。', unavailable: '連不上網路，恢復連線後再試一次。',
  'resource-exhausted': '今天的免費用量用完了，明天就會恢復。', 'auth/network-request-failed': '連不上網路，請再試一次。',
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許彈出視窗後再試。', 'auth/unauthorized-domain': '這個網址還沒加進 Firebase 的授權網域。',
}
const explain = (e) => (e?.code === 'conflict' ? e.message : ERRORS[e?.code] || '發生問題，請再試一次。')
const route = () => { const [tab, sub] = location.hash.replace(/^#\/?/, '').split('/'); return { tab: tab || 'home', sub: sub && decodeURIComponent(sub) } }
const byCreated = (list) => [...list].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))

export default function App() {
  const [me, setMe] = useState()
  useEffect(() => db.watchAuth(setMe), [])
  const body = me === undefined ? <div className="splash">讀取中…</div> : me ? <Book key={me.uid} me={me} /> : <Login />
  return <>{db.demo && me && <DemoBar me={me} />}{body}</>
}

const DemoBar = ({ me }) => <p className="demo">試玩版，都是假資料。現在是{me.name}的手機，按右上角圓圈可以換人。</p>

function Login() {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const inApp = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent)
  const go = async () => {
    setBusy(true); setErr('')
    try { await db.login() } catch (e) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) setErr(explain(e))
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <img src={icon} alt="" width="84" height="84" />
      <h1>記帳本</h1>
      <p>{pendingJoin ? '登入後就能和對方一起記帳。' : '自己的帳自己記，兩個人的帳一起算。'}</p>
      {inApp ? <p className="err">Google 不允許在這個 App 裡面登入。請按右上角選單，選「用預設瀏覽器開啟」。</p>
        : <button className="btn primary wide" onClick={go} disabled={busy}>{busy ? '等待登入…' : '使用 Google 登入'}</button>}
      {err && <p className="err" role="alert">{err}</p>}
    </main>
  )
}

function Book({ me }) {
  const [look, setLookState] = useState(getLook)
  const setLook = useCallback((id) => { applyLook(id); setLookState(id) }, [])
  const [profile, setProfile] = useState(null)
  const [link, setLink] = useState(undefined)
  const [mine, setMine] = useState({ accounts: null, moves: null, debts: null })
  const [invites, setInvites] = useState([])
  const [shown, setShown] = useState(undefined) // 我給對方看的合計；null＝沒有開
  const [theirMoney, setTheirMoney] = useState(null)
  const [own, setOwn] = useState(null)
  const [theirs, setTheirs] = useState([])
  const [entries, setEntries] = useState({})
  const [fatal, setFatal] = useState('')
  const [sheet, open] = useState(null)
  const [message, setMessage] = useState('')
  const [{ tab, sub }, setRoute] = useState(route)
  const [joining, setJoining] = useState(null)
  const timer = useRef()
  const toast = useCallback((m) => { setMessage(m); clearTimeout(timer.current); timer.current = setTimeout(() => setMessage(''), 3200) }, [])
  const run = useCallback(async (fn) => {
    try { return (await fn()) ?? true } catch (e) { console.error(e); toast(explain(e)); return null }
  }, [toast])

  useEffect(() => {
    const f = () => { setRoute(route()); scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  useEffect(() => {
    let stops = [], dead = false
    const err = (e) => { console.error(e); setFatal(explain(e)) }
    db.ensureUser(me).then(() => {
      if (dead) return
      stops = [
        db.watchUser(me.uid, setProfile, err), db.watchLink(me.uid, setLink, err), db.watchInvites(me.uid, setInvites, err),
        db.watchSummary(me.uid, setShown, err), db.watchMyLedgers(me.uid, setOwn, err),
        ...['accounts', 'moves', 'debts'].map((k) => db.watchMine(me.uid, k, (v) => setMine((m) => ({ ...m, [k]: v })), err)),
      ]
    }).catch((e) => (e?.code === 'permission-denied' ? setFatal(`${me.email} 不能使用這本記帳本，請換一個 Google 帳號。`) : err(e)))
    return () => { dead = true; stops.forEach((f) => f()) }
  }, [me])

  // 對方分享出來的個人帳本。對方一關閉分享，這個查詢就會少一本，畫面上的資料也會馬上清掉。
  const partnerUid = link?.partner
  useEffect(() => {
    setTheirs([])
    if (partnerUid) return db.watchPartnerLedgers(partnerUid, setTheirs, () => setTheirs([]))
  }, [partnerUid])
  useEffect(() => {
    setTheirMoney(null)
    if (partnerUid) return db.watchSummary(partnerUid, setTheirMoney, () => setTheirMoney(null))
  }, [partnerUid])

  const ledgers = useMemo(() => own && [...byCreated(own), ...byCreated(theirs)], [own, theirs])
  const ids = (ledgers || []).map((l) => l.id).sort().join()
  const watching = useRef(new Map())
  useEffect(() => {
    const want = new Set(ids ? ids.split(',') : [])
    const drop = (id) => { watching.current.get(id)?.(); watching.current.delete(id); setEntries(({ [id]: _, ...rest }) => rest) }
    for (const id of [...watching.current.keys()]) if (!want.has(id)) drop(id)
    for (const id of want) if (!watching.current.has(id))
      watching.current.set(id, db.watchEntries(id, (list) => watching.current.has(id) && setEntries((e) => ({ ...e, [id]: list })), () => drop(id)))
  }, [ids])
  useEffect(() => () => { watching.current.forEach((f) => f()); watching.current.clear() }, [])

  const ready = profile && ledgers && link !== undefined && mine.accounts && mine.moves && mine.debts
  useEffect(() => {
    if (!pendingJoin || !ready) return
    const code = pendingJoin
    pendingJoin = null; joinCode.set(null)
    db.getInvite(code).then((inv) => {
      if (!inv || inv.status !== 'pending' || inv.expiresAt < Date.now()) toast('這個邀請連結已經用過或過期了，請對方再傳一次。')
      else if (inv.from === me.uid) toast('這是你自己的邀請連結，要傳給對方打開。')
      else if (link) toast(`你已經和 ${link.partnerName} 配對了，要先解除才能換人。`)
      else setJoining({ code, inv })
    }).catch((e) => toast(explain(e)))
  }, [ready, link, me, toast])

  const go = (t, s) => { location.hash = `/${t}${s ? `/${encodeURIComponent(s)}` : ''}` }
  const app = useMemo(() => {
    if (!ready) return null
    const flat = own.flatMap((l) => entries[l.id] || [])
    const debts = mine.debts.map((d) => ({ ...d, left: debtLeft(d) })).sort((a, b) => b.date.localeCompare(a.date))
    const accounts = byCreated(mine.accounts)
    const balances = Object.fromEntries(accounts.map((a) => [a.id, accountBalance(a, me.uid, flat, mine.moves, debts)]))
    const savingsTotal = savingsBalance(own.filter((l) => l.type === 'savings').flatMap((l) => entries[l.id] || []).filter((e) => e.paidBy === me.uid))
    const kind = (k) => accounts.filter((a) => a.kind === k && !a.archived).reduce((t, a) => t + balances[a.id], 0)
    return {
      balances, savingsTotal, totals: { bank: kind('bank'), cash: kind('cash'), savings: savingsTotal },
      loaded: own.every((l) => entries[l.id]), sharing: !!(shown && link && shown.partner === link.partner), theirMoney,
      look, setLook, me, db, profile, invites, ledgers, entries, accounts, debts, moves: mine.moves, flat,
      partner: link ? { uid: link.partner, name: link.partnerName } : null,
      records: allRecords(ledgers, entries, debts, me.uid),
      run, toast, go, open,
    }
  }, [ready, me, profile, invites, ledgers, own, entries, mine, link, shown, theirMoney, look, setLook, run, toast])

  // 開關打開時，餘額一變就更新給對方看的數字。資料還沒載完不送，免得送出錯的金額。
  const { bank, cash, savings } = app?.totals || {}
  const stale = !!app?.loaded && app.sharing && (shown.bank !== bank || shown.cash !== cash || shown.savings !== savings)
  useEffect(() => { if (stale) run(() => db.shareSummary(me.uid, partnerUid, { bank, cash, savings })) }, [stale, bank, cash, savings, me, partnerUid, run])

  if (fatal) return <div className="splash"><p>{fatal}</p><button className="btn primary" onClick={() => location.reload()}>重新整理</button><button className="btn" onClick={() => db.logout()}>換帳號</button></div>
  if (!app) return <div className="splash">讀取帳本中…</div>

  const close = () => open(null)
  const accept = async () => {
    const { code, inv } = joining
    setJoining(null)
    const lid = await run(() => db.acceptInvite(me, code, inv))
    if (lid) { toast('配對完成，共同帳本已經建好'); go('ledger', lid) }
  }
  const Page = { records: Records, ledgers: Ledgers, ledger: Ledger, accounts: Accounts, account: Account, debts: Debts }[tab] || Home
  const Form = { entry: EntrySheet, account: AccountSheet, move: MoveSheet, debtForm: DebtForm, debt: DebtDetail, newLedger: NewLedgerSheet, ledger: LedgerSheet, settings: SettingsSheet, partner: PartnerSheet }[sheet?.kind]
  const current = { ledger: 'ledgers', account: 'accounts', records: 'home' }[tab] || tab
  const add = () => open({ kind: 'entry', ledger: tab === 'ledger' ? ledgers.find((l) => l.id === sub && l.members.includes(me.uid)) : undefined })
  return (
    <div className="shell">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><filter id="rough"><feTurbulence baseFrequency=".035" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="4" /></filter></svg>
      <header className="top">
        <a href="#/home"><img src={icon} alt="" width="26" height="26" />記帳本</a>
        <button className="iconbtn" onClick={() => go('records')} aria-label="搜尋收支紀錄"><Icon name="search" /></button>
        <button className="iconbtn" onClick={() => open({ kind: 'settings' })} aria-label="設定"><Icon name="gear" /></button>
        <button className={`avatar ${app.partner ? '' : 'none'}`} onClick={() => open({ kind: app.partner ? 'partner' : 'settings' })} aria-label={app.partner ? `看${app.partner.name}` : '邀請對方'}>
          <span>{app.partner ? [...app.partner.name.trim()].at(/^[\x00-\x7f]/.test(app.partner.name.trim()) ? 0 : -1).toUpperCase() : '+'}</span></button>
      </header>
      <main><Page key={sub} app={app} sub={sub} /></main>
      <nav className="tabs" aria-label="主選單">
        {[['home', '總覽', 'home'], ['ledgers', '帳本', 'book'], null, ['accounts', '帳戶', 'wallet'], ['debts', '欠款', 'swap']].map((t) => t
          ? <button key={t[0]} aria-current={current === t[0] ? 'page' : undefined} onClick={() => go(t[0])}><Icon name={t[2]} />{t[1]}</button>
          : <button key="add" className="add" onClick={add}><span><Icon name="plus" size={26} /></span>記一筆</button>)}
      </nav>
      {Form && <Form app={app} {...sheet} onClose={close} />}
      {joining && (
        <Sheet title="一起記帳" onClose={() => setJoining(null)}>
          <p><b>{joining.inv.fromName}</b> 邀請你一起記帳。</p>
          <p className="hint">加入後會建立一本兩人共同帳本。彼此的個人帳本預設互相看得到（只能看、不能改），隨時可以在設定裡關閉。你有多少錢預設不給對方看，想給看再自己打開。</p>
          <button className="btn primary wide" onClick={accept}>加入</button>
        </Sheet>
      )}
      <div className={`toast ${message ? 'show' : ''}`} role="status">{message}</div>
    </div>
  )
}
