import { createRoot } from 'react-dom/client'
import './styles.css'
import './looks.css'
import { applyLook } from './looks.js'

applyLook()
// 動態載入：Firebase 設定讀取失敗時也要有看得懂的畫面，而不是一片空白
import('./App.jsx').then(({ default: App }) => createRoot(document.getElementById('root')).render(<App />))
  .catch((e) => {
    console.error(e)
    document.getElementById('root').innerHTML = '<div class="splash"><p>連不上記帳本，請檢查網路後重新整理。</p></div>'
  })
