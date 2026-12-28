// 同一套權限情境，可以跑在官方模擬器（rules.test.js）或本機直譯器（rules-local.test.js）。
// h.as(uid) → { get, list, write }；h.NOW＝伺服器時間；h.ok / h.no＝應該成功／應該被拒絕
export function scenarios(test, h) {
  const { NOW, ok, no } = h
  const CODE = 'ABCDEFGHJKLMNPQRSTUV'
  const days = (n) => new Date(Date.now() + n * 864e5)
  const ledger = (owner, type = 'personal', x = {}) => ({ type, name: '帳本', ownerUid: owner, members: [owner], names: { [owner]: owner }, share: true, ratio: null, goal: 0, createdAt: NOW, updatedAt: NOW, ...x })
  const entry = (by, x = {}) => ({ type: 'expense', amount: 100, date: '2026-12-01', item: '午餐', category: '餐飲', note: '', paidBy: by, accountId: null, to: null, toAccountId: null,
    split: null, splitMode: null, weights: null, createdBy: by, createdAt: NOW, updatedAt: NOW, rev: 1, ...x })
  const invite = (from, x = {}) => ({ from, fromName: from, status: 'pending', acceptedBy: null, createdAt: NOW, expiresAt: days(7), ...x })
  const link = (partner, code = CODE) => ({ partner, partnerName: partner, code, createdAt: NOW })
  const accept = (who, from, code = CODE) => [
    ['update', `invites/${code}`, { status: 'accepted', acceptedBy: who }],
    ['set', `links/${who}`, link(from, code)], ['set', `links/${from}`, link(who, code)],
    ['set', 'ledgers/S', ledger(who, 'shared', { members: [who, from] })],
  ]
  const [amy, bob, eve] = ['amy', 'bob', 'eve'].map((u) => h.as(u))
  const anon = h.as(null)
  const pair = async () => {
    await ok(amy.write([['set', 'ledgers/p-amy', ledger('amy')]]))
    await ok(bob.write([['set', 'ledgers/p-bob', ledger('bob')]]))
    await ok(amy.write([['set', 'ledgers/p-amy/entries/1', entry('amy')]]))
    await ok(amy.write([['set', `invites/${CODE}`, invite('amy')]]))
    await ok(bob.write(accept('bob', 'amy')))
  }
  const partnerView = (u) => [['ownerUid', '==', u], ['type', '==', 'personal'], ['share', '==', true]]

  test('沒登入什麼都讀不到', async () => {
    await pair()
    for (const p of ['ledgers/p-amy', 'ledgers/S', 'links/amy', `invites/${CODE}`, 'users/amy']) await no(anon.get(p))
    await no(anon.write([['set', 'ledgers/x', ledger('amy')]]))
  })
  test('外人讀不到、也寫不進別人的帳本', async () => {
    await pair()
    await no(eve.get('ledgers/p-amy')); await no(eve.get('ledgers/S'))
    await no(eve.list('ledgers/p-amy/entries')); await no(eve.list('ledgers/S/entries'))
    await no(eve.list('ledgers')); await no(eve.list('invites'))
    await no(eve.list('ledgers', partnerView('amy')))
    await no(eve.write([['set', 'ledgers/S/entries/e', entry('eve', { split: { eve: 100 } })]]))
    await no(eve.write([['update', 'ledgers/S', { members: ['bob', 'eve'] }]]))
    await no(eve.write([['delete', 'ledgers/S']]))
  })
  test('銀行帳戶、轉帳、朋友欠款只有本人看得到，配對對象也不行', async () => {
    await pair()
    const acc = { name: '郵局', kind: 'bank', opening: 5000, archived: false, createdAt: NOW, updatedAt: NOW, rev: 1 }
    await ok(amy.write([['set', 'users/amy/accounts/a', acc]]))
    await ok(amy.list('users/amy/accounts'))
    for (const c of ['accounts', 'moves', 'debts']) await no(bob.list(`users/amy/${c}`))
    await no(bob.write([['set', 'users/amy/accounts/a', { ...acc, opening: 0 }]]))
    await no(bob.get('users/amy'))
  })
  test('個人帳本：配對後對方看得到、但不能改；關閉分享後立刻讀不到；重開又看得到', async () => {
    await pair()
    await ok(bob.get('ledgers/p-amy'))
    await ok(bob.list('ledgers', partnerView('amy')))
    await ok(bob.list('ledgers/p-amy/entries'))
    await no(bob.write([['set', 'ledgers/p-amy/entries/2', entry('bob')]]))
    await no(bob.write([['delete', 'ledgers/p-amy/entries/1']]))
    await no(bob.write([['update', 'ledgers/p-amy', { share: false, updatedAt: NOW }]]))
    await ok(amy.write([['update', 'ledgers/p-amy', { share: false, updatedAt: NOW }]]))
    await no(bob.get('ledgers/p-amy')); await no(bob.list('ledgers/p-amy/entries')); await no(bob.get('ledgers/p-amy/entries/1'))
    await no(bob.write([['update', 'ledgers/p-amy', { share: true, updatedAt: NOW }]]))
    await ok(amy.write([['set', 'ledgers/p-amy/entries/3', entry('amy')]]))
    await ok(amy.write([['delete', 'ledgers/p-amy/entries/1']]))
    await ok(amy.write([['update', 'ledgers/p-amy', { share: true, updatedAt: NOW }]]))
    await ok(bob.list('ledgers/p-amy/entries'))
  })
  test('還沒配對時，就算分享是開的，別人也看不到', async () => {
    await ok(amy.write([['set', 'ledgers/p-amy', ledger('amy')]]))
    await no(bob.get('ledgers/p-amy')); await no(bob.list('ledgers', partnerView('amy')))
  })
  test('我有多少錢：預設看不到；打開才看得到；關掉、解除、換人都看不到', async () => {
    const sum = (partner, x) => ({ partner, bank: 5000, cash: 300, savings: 0, updatedAt: NOW, ...x })
    await no(amy.write([['set', 'summaries/amy', sum('bob')]]))   // 還沒配對不能開
    await pair()
    await ok(bob.get('summaries/amy'))                            // 沒打開時是空的，但允許等待它出現
    await ok(amy.write([['set', 'summaries/amy', sum('bob')]]))
    await ok(bob.get('summaries/amy'))
    await no(eve.get('summaries/amy')); await no(anon.get('summaries/amy')); await no(bob.list('summaries'))
    await no(bob.write([['set', 'summaries/amy', sum('bob', { bank: 1 })]])); await no(bob.write([['delete', 'summaries/amy']]))
    await no(amy.write([['set', 'summaries/amy', sum('eve')]])); await no(amy.write([['set', 'summaries/amy', sum('bob', { accounts: ['郵局'] })]]))
    await no(bob.list('users/amy/accounts'))                      // 打開合計，也看不到帳戶明細
    await ok(amy.write([['delete', 'summaries/amy']]))
    await ok(amy.write([['set', 'summaries/amy', sum('bob')]]))
    await ok(bob.write([['delete', 'links/bob'], ['delete', 'links/amy'], ['delete', 'summaries/bob']]))
    await no(bob.get('summaries/amy'))
    const C3 = CODE.replace('A', 'Y')
    await ok(amy.write([['set', `invites/${C3}`, invite('amy')]]))
    await ok(eve.write(accept('eve', 'amy', C3).slice(0, 3)))
    await no(eve.get('summaries/amy'))                            // 新的配對對象不會自動看到
  })
  test('不能偽造邀請：自建已接受、冒名、過期、超長效期', async () => {
    await no(eve.write([['set', `invites/${CODE}`, invite('eve', { status: 'accepted', acceptedBy: 'amy' })]]))
    await no(eve.write([['set', `invites/${CODE}`, invite('amy')]]))
    await no(eve.write([['set', `invites/${CODE}`, invite('eve', { expiresAt: days(-1) })]]))
    await no(eve.write([['set', `invites/${CODE}`, invite('eve', { expiresAt: days(60) })]]))
    await no(eve.write([['set', 'invites/short', invite('eve')]]))
  })
  test('不能偽造配對：沒有邀請、只寫一半、自己接受自己、塞給第三人', async () => {
    await no(eve.write([['set', 'links/eve', link('amy')]]))
    await no(eve.write([['set', 'links/eve', link('amy')], ['set', 'links/amy', link('eve')]]))
    await ok(amy.write([['set', `invites/${CODE}`, invite('amy')]]))
    const a = accept('eve', 'amy')
    await no(eve.write([a[0]]))                 // 只改邀請狀態
    await no(eve.write([a[1], a[2]]))           // 只寫配對
    await no(eve.write([a[0], a[1]]))           // 少了對方那一半
    await no(amy.write(accept('amy', 'amy')))   // 接受自己的邀請
    await no(amy.write([['update', `invites/${CODE}`, { status: 'accepted', acceptedBy: 'eve' }], a[1], a[2]])) // 邀請人幫別人按接受
    await no(eve.write([a[0], ['set', 'links/eve', link('bob')], ['set', 'links/bob', link('eve')]]))
    await no(eve.write([['update', `invites/${CODE}`, { status: 'accepted', acceptedBy: 'eve', from: 'bob' }], a[1], a[2]]))
    await ok(eve.write(a))
  })
  test('邀請只能用一次；已配對的人不能再配第三人；解除後舊連結不能重用', async () => {
    await pair()
    await no(eve.write(accept('eve', 'amy')))
    const C2 = CODE.replace('A', 'Z')
    await ok(eve.write([['set', `invites/${C2}`, invite('eve')]]))
    await no(bob.write(accept('bob', 'eve', C2)))
    await no(amy.write([['set', `invites/${C2.replace('B', 'Z')}`, invite('amy')]]))
    await no(bob.write([['delete', 'links/bob']]))          // 只刪一邊
    await no(eve.write([['delete', 'links/amy'], ['delete', 'links/bob']]))
    await ok(bob.write([['delete', 'links/bob'], ['delete', 'links/amy']]))
    await no(bob.get('ledgers/p-amy')); await no(bob.list('ledgers/p-amy/entries')) // 解除後看不到個人帳本
    await ok(bob.get('ledgers/S'))                          // 共同帳本的歷史仍保留給雙方
    await no(bob.write([['set', 'links/bob', link('amy')], ['set', 'links/amy', link('bob')]]))
    await no(bob.write([a0(), ['set', 'links/bob', link('amy')], ['set', 'links/amy', link('bob')]]))
    function a0() { return ['update', `invites/${CODE}`, { status: 'accepted', acceptedBy: 'bob' }] }
  })
  test('共同帳本：兩人都能新增、修改、刪除；分帳加總不對會被擋', async () => {
    await pair()
    const s = (by, x) => entry(by, { split: { amy: 50, bob: 50 }, splitMode: 'equal', weights: { amy: 1, bob: 1 }, ...x })
    await ok(amy.write([['set', 'ledgers/S/entries/1', s('amy')]]))
    await ok(bob.write([['set', 'ledgers/S/entries/2', s('bob')]]))
    await ok(bob.write([['update', 'ledgers/S/entries/1', { amount: 80, split: { amy: 40, bob: 40 }, updatedAt: NOW, rev: 2 }]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('bob', { split: { amy: 60, bob: 50 } })]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('bob', { split: { amy: 150, bob: -50 } })]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('bob', { split: { amy: 50, bob: 30, eve: 20 } })]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('bob', { split: null })]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('bob', { paidBy: 'eve' })]]))
    await no(bob.write([['set', 'ledgers/S/entries/3', s('amy')]]))   // 冒用對方名義建立
    await ok(bob.write([['delete', 'ledgers/S/entries/1']]))
  })
  test('同時修改同一筆：舊版本會被擋下', async () => {
    await pair()
    await ok(amy.write([['set', 'ledgers/p-amy/entries/9', entry('amy')]]))
    await ok(amy.write([['update', 'ledgers/p-amy/entries/9', { amount: 200, updatedAt: NOW, rev: 2 }]]))
    await no(amy.write([['update', 'ledgers/p-amy/entries/9', { amount: 300, updatedAt: NOW, rev: 2 }]]))
    await no(amy.write([['update', 'ledgers/p-amy/entries/9', { createdBy: 'bob', rev: 3 }]]))
  })
  test('金額必須是正整數，類型要符合帳本種類', async () => {
    await pair()
    const put = (x, l = 'p-amy') => amy.write([['set', `ledgers/${l}/entries/z`, entry('amy', x)]])
    for (const amount of [0, -5, 1.5, '100', 1e10]) await no(put({ amount }))
    await no(put({ date: '12/01' })); await no(put({ type: 'deposit' })); await no(put({ type: 'repay', to: 'bob' }))
    await no(put({ hack: 1 })); await no(put({ type: 'deposit' }, 'S'))
    await ok(put({ type: 'income' }))
  })
  test('還款要記明誰還誰，不能還給自己；帳戶只能選自己的', async () => {
    await pair()
    const r = (x) => entry('bob', { type: 'repay', paidBy: 'bob', to: 'amy', item: '', category: '', ...x })
    await no(bob.write([['set', 'ledgers/S/entries/r', r({ to: 'bob' })]]))
    await no(bob.write([['set', 'ledgers/S/entries/r', r({ to: 'eve' })]]))
    await no(bob.write([['set', 'ledgers/S/entries/r', r({ toAccountId: 'amyBank' })]]))
    await ok(bob.write([['set', 'ledgers/S/entries/r', r({ accountId: 'bobBank' })]]))
    await no(amy.write([['update', 'ledgers/S/entries/r', { accountId: 'other', updatedAt: NOW, rev: 2 }]]))
    await ok(amy.write([['update', 'ledgers/S/entries/r', { toAccountId: 'amyBank', updatedAt: NOW, rev: 2 }]]))
  })
  test('帳本成員、擁有者、種類不能亂改', async () => {
    await pair()
    await no(eve.write([['set', 'ledgers/T', ledger('eve', 'shared', { members: ['eve', 'amy'] })]])) // 把沒配對的人拉進來
    await no(amy.write([['set', 'ledgers/T', ledger('amy', 'personal', { members: ['amy', 'bob'] })]]))
    await no(amy.write([['set', 'ledgers/T', ledger('amy', 'shared', { members: ['amy', 'bob', 'eve'] })]]))
    await ok(amy.write([['set', 'ledgers/T', ledger('amy', 'shared')]]))
    await no(amy.write([['update', 'ledgers/T', { members: ['amy', 'eve'] }]]))
    await ok(amy.write([['update', 'ledgers/T', { members: ['amy', 'bob'], names: { amy: 'a', bob: 'b' }, updatedAt: NOW }]]))
    await no(amy.write([['update', 'ledgers/T', { members: ['amy'], updatedAt: NOW }]]))
    await no(amy.write([['update', 'ledgers/T', { type: 'personal' }]]))
    await no(bob.write([['update', 'ledgers/T', { ownerUid: 'bob' }]]))
    await no(bob.write([['update', 'ledgers/T', { name: '改名' }]]))
    await ok(bob.write([['update', 'ledgers/T', { ratio: { amy: 60, bob: 40 }, updatedAt: NOW }]]))
    await no(bob.write([['delete', 'ledgers/T']]))
    await ok(amy.write([['delete', 'ledgers/T']]))
  })
}
