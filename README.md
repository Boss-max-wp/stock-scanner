# 記帳本（雙人雲端記帳）

React + Vite + Firebase（Authentication、Firestore、Hosting），只用 Spark 免費方案支援的功能。

- Firebase 專案：`project-09790f25-9460-48d8-8f7`
- Hosting site：`jizhang-book` → https://jizhang-book.web.app
- 程式啟動時會檢查專案 ID，不是這個專案就不執行，不會連到 friola-handmade。

## 指令

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝 |
| `npm run dev:demo` | 本機試玩（假資料，不用 Firebase） |
| `npm run dev` | 本機連正式 Firebase，要先在 `.env.local` 填 `VITE_FIREBASE_API_KEY` |
| `npm test` | 金額計算＋權限測試（本機規則直譯器） |
| `npm run test:phones` | 兩個瀏覽器模擬兩支手機的完整操作 |
| `npm run test:rules` | 權限測試（Google 官方模擬器，需要 Java） |
| `ALLOWED_EMAILS="a@gmail.com,b@gmail.com" npm run deploy:rules` | 部署安全規則，只允許這兩個帳號 |
| `npm run preview:deploy` | 部署預覽網址，7 天後失效 |
| `npm run deploy` | 正式部署 |

部署指令需要先 `npx firebase login`。順序：test:rules → deploy:rules → preview:deploy → 確認 → deploy。

## 第一次部署前，在 Firebase 主控台確認

1. Authentication → 登入方式：啟用 Google。
2. Firestore Database：已建立（正式模式，不要選測試模式）。位置建立後不能改，台灣建議 `asia-east1`。
3. Hosting 的 `jizhang-book` 要連結到「記帳本」這個 Web App，網站才讀得到 API key。
4. Authentication → 設定 → 授權網域：要有 `jizhang-book.web.app`；預覽網址也要另外加入才能登入。

## 資料怎麼放

- `users/{uid}`：常用項目；底下 `accounts`、`moves`、`debts` 只有本人能讀。
- `links/{uid}`：配對，兩邊同時建立、同時刪除。
- `invites/{code}`：邀請，7 天有效、只能用一次。
- `summaries/{uid}`：給對方看的「我有多少錢」合計，開關打開才存在，關掉就刪除。
- `ledgers/{id}`：帳本，底下 `entries` 是交易。`share` 是整本個人帳本的分享開關。

餘額和欠款都從原始紀錄即時計算（`src/lib/calc.js`），不另外儲存，所以改或刪一筆就會一起更新。
新增和修改走 Firestore transaction 並檢查版本號 `rev`，配對等多筆寫入走 batch。

## 已知限制

- 每次開啟會讀取全部交易。免費額度是每天 50,000 次讀取，紀錄累積到數千筆後要改成分段讀取。
- 沒有離線記帳，沒網路時會提示儲存失敗，表單內容會留著。
- 金額只支援整數新台幣，每本帳本最多兩個人。
- 對方已經看過或下載過的內容，關閉分享後收不回來。
