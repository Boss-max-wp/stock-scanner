import { start } from './server.js'
await start(Number(process.argv[2]) || 5180)
console.log('ready')
