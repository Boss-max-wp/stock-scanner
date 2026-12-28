// 小型 Firestore 規則直譯器：直接讀 firestore.rules 逐條執行。
// 用途是在下載不到官方模擬器時先驗證邏輯；它不是 Google 的正式引擎，
// 上線前仍要跑一次 npm run test:rules（官方模擬器）。
const TOK = /\s+|\/\/[^\n]*|('(?:[^'\\]|\\.)*')|(\d+)|([A-Za-z_]\w*)|(==|!=|<=|>=|&&|\|\||[-+<>!?:.,()[\]{};=*$/])/y
function lex(src) {
  const out = []
  TOK.lastIndex = 0
  while (TOK.lastIndex < src.length) {
    const at = TOK.lastIndex
    const m = TOK.exec(src)
    if (!m) throw new Error(`規則語法看不懂：${src.slice(at, at + 40)}`)
    if (m[1]) out.push({ t: 'str', v: m[1].slice(1, -1).replace(/\\(.)/g, '$1') })
    else if (m[2]) out.push({ t: 'num', v: +m[2] })
    else if (m[3]) out.push({ t: 'id', v: m[3] })
    else if (m[4]) out.push({ t: 'op', v: m[4] })
  }
  return out
}
export function parse(src) {
  const T = lex(src)
  let i = 0
  const is = (v) => T[i]?.v === v && T[i].t !== 'str'
  const eat = (v) => { if (!is(v)) throw new Error(`預期 ${v}，看到 ${T[i]?.v}（第 ${i} 個）`); return T[i++] }
  const opt = (v) => is(v) && (i++, true)
  const bin = (next, ops) => () => {
    let a = next()
    while (T[i] && T[i].t !== 'str' && ops.includes(T[i].v)) { const o = T[i++].v; a = [o, a, next()] }
    return a
  }
  const primary = () => {
    const k = T[i++]
    if (k.t === 'str' || k.t === 'num') return ['lit', k.v]
    if (k.v === '(') { const e = expr(); eat(')'); return e }
    if (k.v === '[') { const l = []; while (!is(']')) { l.push(expr()); opt(',') } eat(']'); return ['list', l] }
    if (k.v === '/') { // 路徑
      const parts = []
      do {
        if (opt('$')) { eat('('); parts.push(expr()); eat(')') } else parts.push(['lit', T[i++].v])
      } while (opt('/'))
      return ['path', parts]
    }
    if (k.v === 'true' || k.v === 'false') return ['lit', k.v === 'true']
    if (k.v === 'null') return ['lit', null]
    if (k.t === 'id') return ['var', k.v]
    throw new Error(`看不懂 ${k.v}`)
  }
  const args = () => { const l = []; while (!is(')')) { l.push(expr()); opt(',') } eat(')'); return l }
  const postfix = () => {
    let e = primary()
    for (;;) {
      if (opt('.')) { const f = T[i++].v; e = opt('(') ? ['method', e, f, args()] : ['field', e, f] }
      else if (opt('[')) { e = ['index', e, expr()]; eat(']') }
      else if (is('(') && e[0] === 'var') { i++; e = ['call', e[1], args()] }
      else return e
    }
  }
  const unary = () => (opt('!') ? ['!', unary()] : opt('-') ? ['neg', unary()] : postfix())
  const add = bin(unary, ['+', '-'])
  const rel = () => {
    const a = add()
    if (opt('is')) return ['is', a, T[i++].v]
    if (T[i]?.t !== 'str' && ['<', '>', '<=', '>=', 'in'].includes(T[i]?.v)) return [T[i++].v, a, add()]
    return a
  }
  const eq = bin(rel, ['==', '!='])
  const and = bin(eq, ['&&'])
  const or = bin(and, ['||'])
  function expr() {
    const c = or()
    if (!opt('?')) return c
    const a = expr(); eat(':')
    return ['?', c, a, expr()]
  }
  function block(node) {
    eat('{')
    while (!opt('}')) {
      if (opt('function')) {
        const name = T[i++].v, params = [], lets = []
        eat('('); while (!is(')')) { params.push(T[i++].v); opt(',') } eat(')'); eat('{')
        while (opt('let')) { const n = T[i++].v; eat('='); lets.push([n, expr()]); opt(';') }
        eat('return'); const body = expr(); opt(';'); eat('}')
        node.fns[name] = { params, lets, body }
      } else if (opt('match')) {
        const segs = []
        while (opt('/')) {
          if (opt('{')) { segs.push({ bind: T[i++].v }); eat('}') } else segs.push(T[i++].v)
        }
        node.matches.push(block({ segs, fns: {}, allows: [], matches: [], up: node }))
      } else if (opt('allow')) {
        const ops = []
        do ops.push(T[i++].v); while (opt(','))
        eat(':'); eat('if')
        node.allows.push({ ops, cond: expr() }); opt(';')
      } else throw new Error(`區塊裡看不懂 ${T[i]?.v}`)
    }
    return node
  }
  while (!is('service')) i++
  i += 4 // service cloud . firestore
  return block({ segs: [], fns: {}, allows: [], matches: [], up: null })
}

class Fail extends Error {}
const need = (ok, why) => { if (!ok) throw new Fail(why) }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Set) && !v.diff
const TYPES = {
  string: (v) => typeof v === 'string', int: Number.isInteger, bool: (v) => typeof v === 'boolean',
  list: Array.isArray, map: isMap, timestamp: Number.isInteger,
}
const COVER = { read: ['get', 'list'], write: ['create', 'update', 'delete'] }

export function makeAuthorize(src) {
  const root = parse(src)
  function find(node, segs, vars) {
    const hits = []
    for (const m of node.matches) {
      const v = { ...vars }
      if (m.segs.length > segs.length) continue
      if (!m.segs.every((s, k) => (s.bind ? ((v[s.bind] = segs[k]), true) : s === segs[k]))) continue
      const rest = segs.slice(m.segs.length)
      if (rest.length) hits.push(...find(m, rest, v))
      else hits.push({ node: m, vars: v })
    }
    return hits
  }
  function evaluate(expr, env) {
    const { vars, node, ctx } = env
    const ev = (e) => evaluate(e, env)
    const bool = (e) => { const v = ev(e); need(typeof v === 'boolean', '不是布林值'); return v }
    const [op, a, b, c] = expr
    // Firestore 的 && 和 ||：一邊出錯時，另一邊若已能決定結果就用另一邊
    const logic = (stop) => {
      let l, bad
      try { l = bool(a) } catch (e) { if (!(e instanceof Fail)) throw e; bad = e }
      if (l === stop) return stop
      const r = bool(b)
      if (r === stop) return stop
      if (bad) throw bad
      return !stop
    }
    const doc = (map, args) => {
      const p = ev(args[0]).replace(/^databases\/[^/]+\/documents\//, '')
      ctx.reads.add((map === ctx.after ? 'after:' : '') + p)
      return map.get(p)
    }
    switch (op) {
      case 'lit': return a
      case 'list': return a.map(ev)
      case 'path': return a.map((p) => { const v = ev(p); need(typeof v === 'string' && v, '路徑無效'); return v }).join('/')
      case 'var': need(a in vars, `沒有變數 ${a}`); return vars[a]
      case '&&': return logic(false)
      case '||': return logic(true)
      case '!': return !bool(a)
      case 'neg': return -ev(a)
      case '?': return bool(a) ? ev(b) : ev(c)
      case '==': return same(ev(a), ev(b))
      case '!=': return !same(ev(a), ev(b))
      case '+': case '-': { const x = ev(a), y = ev(b); need(typeof x === 'number' && typeof y === 'number', '不能相加'); return op === '+' ? x + y : x - y }
      case '<': case '>': case '<=': case '>=': {
        const x = ev(a), y = ev(b)
        need(typeof x === typeof y && ['number', 'string'].includes(typeof x), '不能比較')
        return op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y
      }
      case 'in': { const x = ev(a), y = ev(b); need(Array.isArray(y) || isMap(y), 'in 的右邊不對'); return Array.isArray(y) ? y.some((z) => same(x, z)) : Object.hasOwn(y, x) }
      case 'is': need(TYPES[b], `沒有型別 ${b}`); return TYPES[b](ev(a))
      case 'field': { const o = ev(a); need(isMap(o) && Object.hasOwn(o, b), `沒有欄位 ${b}`); return o[b] }
      case 'index': { const o = ev(a), k = ev(b); need(o && Object.hasOwn(o, k), `沒有第 ${k} 項`); return o[k] }
      case 'call': {
        if (a === 'exists') return !!doc(ctx.before, b)
        if (a === 'existsAfter') return !!doc(ctx.after, b)
        if (a === 'get' || a === 'getAfter') { const d = doc(a === 'get' ? ctx.before : ctx.after, b); need(d, '文件不存在'); return { data: d } }
        let n = node
        while (n && !n.fns[a]) n = n.up
        need(n, `沒有函式 ${a}`)
        const f = n.fns[a]
        const inner = { ctx, node: n, vars: { ...(env.scope || vars), ...Object.fromEntries(f.params.map((p, k) => [p, ev(b[k])])) }, scope: env.scope || vars }
        for (const [k, e] of f.lets) inner.vars[k] = evaluate(e, inner)
        return evaluate(f.body, inner)
      }
      case 'method': {
        if (a[0] === 'var' && a[1] === 'duration') return ev(c[0]) * { d: 864e5, h: 36e5, m: 6e4, s: 1e3 }[ev(c[1])]
        const o = ev(a), x = c.map(ev)
        need(o !== null && o !== undefined, `${b}：對象是空的`)
        if (b === 'size') return typeof o === 'string' || Array.isArray(o) ? o.length : o instanceof Set ? o.size : Object.keys(o).length
        if (b === 'matches') { need(typeof o === 'string', '不是文字'); return new RegExp(`^(?:${x[0]})$`).test(o) }
        if (b === 'keys') { need(isMap(o), '不是 map'); return new Set(Object.keys(o)) }
        if (b === 'get') { need(isMap(o), '不是 map'); return Object.hasOwn(o, x[0]) ? o[x[0]] : x[1] }
        if (b === 'hasOnly') return [...o].every((k) => x[0].includes(k))
        if (b === 'diff') return { diff: [...new Set([...Object.keys(o), ...Object.keys(x[0])])].filter((k) => !same(o[k], x[0][k])) }
        if (b === 'affectedKeys') return new Set(o.diff)
        throw new Error(`直譯器不支援 .${b}()`)
      }
      default: throw new Error(`直譯器不支援 ${op}`)
    }
  }
  const allowed = (op, path, view, resource, next) => {
    const reads = new Set()
    const time = view.time
    for (const { node, vars } of find(root, ['databases', '(default)', 'documents', ...path.split('/')], {})) {
      const v = { ...vars, resource: resource ? { data: resource } : null,
        request: { auth: !view.uid ? null : view.uid.uid ? view.uid : { uid: view.uid }, time, resource: next ? { data: next } : null } }
      for (const { ops, cond } of node.allows) {
        if (!ops.some((o) => o === op || COVER[o]?.includes(op))) continue
        try { if (evaluate(cond, { vars: v, node, ctx: { ...view, reads } }) === true) return reads } catch (e) { if (!(e instanceof Fail)) throw e }
      }
    }
    return null
  }
  return function authorize(op, path, view) {
    const deny = () => { throw Object.assign(new Error(`permission-denied ${op} ${path}`), { code: 'permission-denied' }) }
    let reads
    if (op === 'list') {
      // 規則不是篩選器：光憑查詢條件就必須能證明每一筆都可讀，否則整個查詢被拒絕
      const known = {}
      for (const [f, o, v] of view.wheres) known[f] = o === '==' ? v : [v]
      reads = allowed('list', `${path}/x`, view, known, null)
    } else reads = allowed(op, path, view, view.before.get(path), op === 'create' || op === 'update' ? view.after.get(path) : null)
    if (!reads) deny()
    if (reads.size > 10) throw new Error(`規則讀取文件 ${reads.size} 次，超過 Firestore 上限 10 次：${op} ${path}`)
  }
}
