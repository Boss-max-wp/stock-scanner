import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'

const at = (p) => fileURLToPath(new URL(p, import.meta.url))
const BACKEND = { demo: './src/data/demo.js', sim: './tests/sim/client.js' }
// 試玩版是單一檔案：拿掉外部圖示連結，換上試玩版標題
const demoHtml = { name: 'demo-html', transformIndexHtml: { order: 'pre', handler: (html) => html
  .split('\n').filter((x) => !/rel="(icon|apple-touch-icon|manifest)"/.test(x)).join('\n')
  .replace('<title>記帳本</title>', '<title>記帳本試玩版</title>\n<meta name="claude:search" content="記帳本的試玩版，用假資料示範個人帳本、共同帳本、存款、帳戶、欠款和分帳。首頁有本月支出、兩人各付多少、支出分類圓餅圖和近六個月長條圖，按右上角圓圈可以換成另一個人的手機。">') } }
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'demo' && [demoHtml, viteSingleFile()]],
  resolve: { alias: { '#backend': at(BACKEND[mode] || './src/data/firebase.js') } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
}))
