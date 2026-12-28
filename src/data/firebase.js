import { initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged, signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth'
import {
  getFirestore, doc, collection, query, where, onSnapshot, getDoc, getDocs,
  writeBatch, runTransaction, serverTimestamp, Timestamp,
} from 'firebase/firestore'

const PROJECT = 'project-09790f25-9460-48d8-8f7'
const base = {
  projectId: PROJECT,
  authDomain: `${PROJECT}.firebaseapp.com`,
  storageBucket: `${PROJECT}.firebasestorage.app`,
  messagingSenderId: '895313991308',
  appId: '1:895313991308:web:3a91bc12e133d53c76cda9',
}
// apiKey 沒寫在程式裡：Firebase Hosting 會自動在這個網址提供網站自己的設定。
// 本機開發沒有這個網址，請在 .env.local 填 VITE_FIREBASE_API_KEY。
async function loadConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY
  if (apiKey) return { ...base, apiKey }
  const res = await fetch('/__/firebase/init.json')
  const cfg = await res.json()
  if (cfg.projectId !== PROJECT) throw new Error(`Firebase 專案不對：${cfg.projectId}`)
  return { ...base, apiKey: cfg.apiKey }
}

const app = initializeApp(await loadConfig())
const auth = getAuth(app)
const fs = getFirestore(app)

export const demo = null
export const NOW = Symbol('serverTimestamp')
const at = (path) => doc(fs, path)
const col = (path) => collection(fs, path)
const out = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === NOW ? serverTimestamp() : v]))
const plain = (snap) => {
  const data = snap.data({ serverTimestamps: 'estimate' })
  for (const k in data) if (data[k] instanceof Timestamp) data[k] = data[k].toMillis()
  return { ...data, id: snap.id }
}

export const watchAuth = (cb) => onAuthStateChanged(auth, (x) =>
  cb(x && { uid: x.uid, name: (x.displayName || x.email || '我').slice(0, 60), email: x.email, photo: x.photoURL }))
export const login = () => {
  const p = new GoogleAuthProvider()
  p.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth, p)
}
export const logout = () => signOut(auth)

export const newId = () => doc(collection(fs, 'ledgers')).id
export const get = async (path) => { const s = await getDoc(at(path)); return s.exists() ? plain(s) : null }
export const list = async (path) => (await getDocs(col(path))).docs.map(plain)
export const watchDoc = (path, cb, err) => onSnapshot(at(path), (s) => cb(s.exists() ? plain(s) : null), err)
export const watchQuery = (path, wheres, cb, err) =>
  onSnapshot(query(col(path), ...wheres.map((w) => where(...w))), (s) => cb(s.docs.map(plain)), err)

export async function write(ops) {
  const b = writeBatch(fs)
  for (const [op, path, data] of ops) data ? b[op](at(path), out(data)) : b.delete(at(path))
  await b.commit()
}
export const transact = (fn) => runTransaction(fs, (t) => fn({
  get: async (path) => { const s = await t.get(at(path)); return s.exists() ? plain(s) : null },
  set: (path, data) => t.set(at(path), out(data)),
  update: (path, data) => t.update(at(path), out(data)),
}))
