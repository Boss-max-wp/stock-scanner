// 產生真正要部署的安全規則：只允許指定的 Google 帳號。
// Email 從環境變數來，不寫進程式碼：ALLOWED_EMAILS="a@gmail.com,b@gmail.com" node scripts/lock-rules.mjs
import fs from 'node:fs'
const emails = (process.env.ALLOWED_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
if (!emails.length || emails.some((e) => !/^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(e))) { console.error('請設定 ALLOWED_EMAILS'); process.exit(1) }
const src = fs.readFileSync('firestore.rules', 'utf8')
const open = 'function signedIn() { return request.auth != null; }'
if (src.split(open).length !== 2) { console.error('找不到 signedIn()，規則沒有產生'); process.exit(1) }
fs.writeFileSync('firestore.deploy.rules', src.replace(open, `function signedIn() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email in [${emails.map((e) => `'${e}'`).join(', ')}];
    }`))
console.log(`已產生 firestore.deploy.rules，允許 ${emails.length} 個帳號`)
