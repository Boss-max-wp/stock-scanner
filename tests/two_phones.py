"""兩支手機實測：兩個獨立瀏覽器、兩個帳號，所有讀寫都經過 firestore.rules。
執行：npm run test:phones（需要 pip install playwright && playwright install chromium）"""
import re, subprocess, sys, os
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:5180'
SHOTS = os.environ.get('SHOTS')
server = subprocess.Popen(['node', 'tests/sim/run.js'], stdout=subprocess.PIPE, text=True)
server.stdout.readline()
expect.set_options(timeout=4000)
done = []

def ok(name):
    done.append(name); print('✔', name, flush=True)

class Phone:
    def __init__(self, browser, uid):
        self.ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale='zh-TW', timezone_id='Asia/Taipei')
        self.p = self.ctx.new_page(); self.uid = uid; self.errors = []
        self.p.on('pageerror', lambda e: self.errors.append(str(e)))
        self.p.goto(f'{BASE}/?as={uid}')
        expect(self.p.get_by_role('navigation')).to_be_visible()
    def tab(self, name): self.p.get_by_role('navigation').get_by_role('button', name=name, exact=True).click()
    def btn(self, name, root=None, exact=True): (root or self.p).get_by_role('button', name=name, exact=exact).first.click()
    @property
    def sheet(self): return self.p.locator('dialog[open]')
    def closed(self): expect(self.sheet).to_have_count(0)
    def see(self, text): expect(self.p.get_by_text(text).first).to_be_visible()
    def row(self, text): return self.p.locator('main li', has_text=text).first
    def hero(self, value): expect(self.p.locator('.hero .huge').first).to_have_text(value)
    def go(self, h): self.p.evaluate(f"location.hash='{h}'")
    def entry(self, amount, item=None, ledger=None, type=None, payer=None, mode=None, pct=None, mine=None, account=None):
        self.btn('記一筆', self.p.get_by_role('navigation'))
        s = self.sheet
        if ledger: s.get_by_role('group', name='帳本').get_by_role('button', name=ledger).click()
        if type: s.get_by_role('group', name='類型').get_by_role('button', name=type, exact=True).click()
        s.get_by_label('金額', exact=True).fill(str(amount))
        if item: s.get_by_label('項目').first.fill(item)
        if payer: s.get_by_role('group', name='付款人').get_by_role('button', name=payer, exact=True).click()
        if mode: s.get_by_role('group', name='分帳方式').get_by_role('button', name=mode).click()
        if pct is not None: s.get_by_label('我的比例').fill(str(pct))
        if mine is not None: s.get_by_label('我的金額').fill(str(mine))
        if account: s.locator('select').select_option(label=account)
        s.get_by_role('button', name='儲存', exact=True).click(); self.closed()
    def debt_line(self, text, amount):
        self.go('/debts'); r = self.row('共同帳本') if False else self.p.locator('main section', has_text='共同帳本').locator('li').first
        expect(r).to_contain_text(text); expect(r).to_contain_text(amount)
    def account(self, name, value):
        self.go('/accounts'); expect(self.p.locator('main li button', has_text=name).first).to_contain_text(value)
    def shot(self, name):
        if SHOTS: self.p.wait_for_timeout(250); self.p.screenshot(path=f'{SHOTS}/{name}.png')

def add_account(ph, name, bal):
    ph.go('/accounts'); ph.btn('新增帳戶'); ph.sheet.get_by_label('名稱').fill(name)
    ph.sheet.locator('.amount input').fill(str(bal)); ph.btn('儲存', ph.sheet); ph.closed()

fail = None
with sync_playwright() as pw:
    b = pw.chromium.launch()
    try:
        amy, bob = Phone(b, 'amy'), Phone(b, 'bob')
        ok('兩個帳號各自登入，自動建立個人帳本')
        add_account(amy, '郵局', 10000); add_account(bob, '台銀', 20000)
        amy.entry(100, '早餐', account='郵局')
        amy.account('郵局', '$9,900')
        ok('個人帳本記一筆，帳戶餘額跟著扣')

        # 配對
        amy.btn('設定'); amy.btn('邀請對方', amy.sheet)
        url = amy.sheet.get_by_label('邀請連結').input_value()
        code = re.search(r'join=(\w+)', url).group(1)
        amy.btn('關閉', amy.sheet)
        bob.p.goto(f'{BASE}/?join={code}')
        bob.see('邀請你一起記帳'); bob.shot('join'); bob.btn('加入', bob.sheet)
        bob.see('誰欠誰')
        amy.go('/ledgers'); amy.see('我們的帳本'); amy.see('小彰的個人帳本')
        ok('雙人邀請：開連結就配對，兩邊同時出現共同帳本')
        eve = Phone(b, 'eve'); eve.p.goto(f'{BASE}/?join={code}'); eve.see('已經用過或過期')
        eve.go('/ledgers'); expect(eve.p.locator('main .rows li')).to_have_count(1)
        ok('外人拿到用過的連結也進不來，看不到任何帳本')

        # 分享
        bob.go('/ledgers'); bob.row('小雨的帳本').click(); bob.see('早餐'); bob.see('這本帳本只能看')
        expect(bob.p.get_by_role('button', name='早餐')).to_have_count(0)
        amy.btn('設定'); amy.sheet.get_by_role('switch', name='分享我的帳本').click(); expect(amy.sheet.get_by_role('switch', name='分享我的帳本')).to_have_attribute('aria-checked', 'false'); amy.btn('關閉', amy.sheet)
        bob.see('對方關閉了分享'); expect(bob.p.get_by_text('早餐')).to_have_count(0)
        r = bob.p.evaluate("fetch('/api?as=bob',{method:'POST',body:JSON.stringify({op:'list',p:'ledgers/p-amy/entries'})}).then(r=>r.json())")
        assert r['err'] == 'permission-denied', r
        ok('關閉分享：對方畫面立刻清掉，直接跟資料庫要也被拒絕')
        amy.btn('設定'); amy.sheet.get_by_role('switch', name='分享我的帳本').click(); expect(amy.sheet.get_by_role('switch', name='分享我的帳本')).to_have_attribute('aria-checked', 'true'); amy.btn('關閉', amy.sheet)
        bob.go('/ledgers'); expect(bob.row('小雨的帳本')).to_be_visible()
        ok('重新開啟分享，不用重新邀請')

        # 50/50
        amy.entry(1000, '晚餐', ledger='我們的帳本', account='郵局')
        amy.debt_line('小彰欠我', '$500'); bob.debt_line('我欠小雨', '$500')
        amy.account('郵局', '$8,900'); bob.account('台銀', '$20,000')
        ok('50/50 分帳：付款帳戶扣整筆，另一支手機馬上看到欠 500')
        bob.go('/home'); bob.hero('$0'); tg = bob.p.locator('.together'); expect(tg).to_contain_text('$1,000'); expect(tg).to_contain_text('我付 $0'); expect(tg).to_contain_text('小雨付 $1,000')
        expect(bob.row('我要還小雨')).to_contain_text('$500')
        amy.go('/home'); amy.hero('$1,100')
        ok('首頁：誰先付就整筆算誰的，對方的個人支出不會混進來')
        # 自訂比例 70/30（bob 付）
        bob.entry(1000, '電費', ledger='我們的帳本', mode='自訂比例', pct=70, account='台銀')
        bob.debt_line('我欠小雨', '$200')
        ok('自訂比例 70/30：與前一筆互抵後正確（500−300＝200）')
        # 自訂金額：amy 付 900，我 250
        amy.entry(900, '禮物', ledger='我們的帳本', mode='自訂金額', mine=250, account='郵局')
        amy.debt_line('小彰欠我', '$850')
        ok('自訂金額：200＋650＝850')

        # 分次還款
        bob.go('/debts'); bob.btn('還款'); bob.sheet.get_by_label('金額', exact=True).fill('300')
        bob.sheet.locator('select').select_option(label='台銀'); bob.shot('repay'); bob.btn('儲存', bob.sheet); bob.closed()
        bob.debt_line('我欠小雨', '$550'); amy.debt_line('小彰欠我', '$550')
        bob.account('台銀', '$18,700')
        amy.go('/home'); amy.see('是對方幫你記的'); amy.btn('選帳戶'); amy.sheet.locator('select').select_option(label='郵局'); amy.btn('儲存修改', amy.sheet); amy.closed()
        amy.account('郵局', '$8,300')
        ok('第一次還款 300：欠款剩 550，兩邊帳戶一減一增')
        amy.go('/debts'); amy.btn('還款'); amy.sheet.get_by_label('金額', exact=True).fill('600')
        amy.see('目前只欠 $550'); expect(amy.sheet.get_by_role('button', name='儲存', exact=True)).to_be_disabled()
        # 兩支手機同時打開「還 550」
        bob.go('/debts'); bob.btn('還款')
        amy.sheet.get_by_label('金額', exact=True).fill('550'); amy.btn('儲存', amy.sheet); amy.closed()
        bob.see('可能對方已經記過這筆還款'); expect(bob.sheet.get_by_role('button', name='儲存', exact=True)).to_be_disabled(); bob.btn('關閉', bob.sheet)
        bob.go('/debts'); expect(bob.p.get_by_text('我欠小雨')).to_have_count(0)
        ok('第二次還清；超額或對方已記過的還款會被擋下，不會重複')

        # 修改與刪除
        amy.go('/records'); amy.row('晚餐').get_by_role('button').click(); amy.sheet.get_by_label('金額', exact=True).fill('1200'); amy.btn('儲存修改', amy.sheet); amy.closed()
        amy.debt_line('小彰欠我', '$100'); amy.account('郵局', '$8,650')  # 8,300＋收到還款 550－多付 200
        ok('修改 1000→1200：欠款和帳戶都重新計算')
        amy.go('/records'); amy.row('晚餐').get_by_role('button').click(); amy.btn('刪除這筆', amy.sheet); amy.btn('再按一次刪除', amy.sheet); amy.closed()
        amy.debt_line('我欠小彰', '$500'); amy.account('郵局', '$9,850')
        ok('刪除交易：帳戶加回 1200，欠款回復')

        # 同時改同一筆
        amy.go('/records'); amy.row('電費').get_by_role('button').click()
        bob.go('/records'); bob.row('電費').get_by_role('button').click()
        amy.sheet.get_by_label('備註').fill('A'); amy.btn('儲存修改', amy.sheet); amy.closed()
        bob.sheet.get_by_label('備註').fill('B'); bob.btn('儲存修改', bob.sheet); bob.see('在另一支手機改過'); bob.btn('關閉', bob.sheet)
        ok('兩人同時改同一筆：後存的人會收到提醒，不會蓋掉')

        # 轉帳
        bob.go('/accounts'); bob.btn('帳戶互轉'); s = bob.sheet
        s.get_by_label('金額', exact=True).fill('1000'); s.get_by_label('從').select_option(label='台銀'); s.get_by_label('到').select_option(label='現金'); bob.btn('儲存', s); bob.closed()
        bob.account('台銀', '$17,700'); bob.account('現金', '$1,000')
        bob.go('/home'); bob.hero('$1,850')  # 電費 1000＋還款 300＋550
        expect(bob.p.locator('.hero dl div', has_text='收入')).to_contain_text('$0')
        ok('轉帳：一減一增，收入和支出都沒變')

        # 存款
        bob.go('/accounts/savings'); bob.btn('新增存款帳本'); bob.sheet.get_by_label('名稱').fill('旅遊基金'); bob.sheet.locator('.amount input').fill('5000'); bob.btn('建立', bob.sheet)
        bob.see('目前存款'); bob.btn('存入或取出'); bob.sheet.get_by_label('金額', exact=True).fill('2000'); bob.sheet.locator('select').select_option(label='台銀'); bob.btn('儲存', bob.sheet); bob.closed()
        bob.hero('$2,000'); bob.shot('savings')
        bob.btn('存入或取出'); bob.btn('取出', bob.sheet); bob.sheet.get_by_label('金額', exact=True).fill('9999'); bob.see('這本存款目前只有 $2,000'); bob.sheet.get_by_label('金額', exact=True).fill('500'); bob.sheet.locator('select').select_option(label='台銀'); bob.btn('儲存', bob.sheet); bob.closed()
        bob.hero('$1,500'); bob.account('台銀', '$16,200')
        bob.go('/home'); bob.hero('$1,850')
        ok('存款：存入取出正確、不算支出、不能取超過')

        # 朋友先付 1000
        bob.go('/debts'); bob.btn('新增欠款'); bob.sheet.get_by_label('總金額').fill('1000'); bob.sheet.get_by_label('對方是誰').fill('阿凱'); bob.see('我欠阿凱'); bob.shot('friend'); bob.btn('儲存', bob.sheet); bob.closed()
        for pay, left in ((200, '$300'), (300, '$0')):
            bob.go('/debts'); bob.row('我欠阿凱').get_by_role('button').click(); bob.sheet.get_by_label('還款金額').fill(str(pay)); bob.sheet.locator('select').select_option(label='台銀'); bob.btn('記下還款', bob.sheet)
            expect(bob.sheet.locator('.hero .huge')).to_have_text(left); bob.btn('關閉', bob.sheet)
        bob.account('台銀', '$15,700'); bob.go('/home'); bob.hero('$2,350')
        ok('朋友先付 1000：欠 500，分兩次還清，支出只算一次')

        # 帳戶歷史、搜尋、常用項目
        bob.go('/accounts'); bob.row('台銀').get_by_role('button').click(); bob.hero('$15,700'); expect(bob.p.locator('main .rows li')).to_have_count(7); bob.shot('history')
        ok('帳戶歷史：7 筆進出都在，最上面的餘額一致')
        bob.go('/records'); bob.p.get_by_label('搜尋', exact=True).fill('電費'); expect(bob.p.locator('main .rows li')).to_have_count(1)
        ok('搜尋')
        bob.btn('設定'); bob.btn('新增常用項目', bob.sheet); bob.sheet.get_by_label('名稱').fill('捷運'); bob.btn('交通', bob.sheet); bob.btn('儲存', bob.sheet)
        bob.sheet.get_by_role('button', name=re.compile('捷運')).click(); bob.sheet.get_by_label('名稱').fill('公車'); bob.btn('儲存', bob.sheet); expect(bob.sheet.get_by_text('公車')).to_be_visible(); bob.btn('關閉', bob.sheet)
        bob.btn('記一筆', bob.p.get_by_role('navigation')); bob.sheet.get_by_role('group', name='帳本').get_by_role('button', name='我的帳本').click(); bob.btn('支出', bob.sheet); bob.btn('公車', bob.sheet)
        expect(bob.sheet.get_by_label('項目').first).to_have_value('公車'); expect(bob.sheet.get_by_role('button', name='交通', exact=True)).to_have_attribute('aria-pressed', 'true'); bob.shot('entry'); bob.btn('關閉', bob.sheet)
        ok('常用項目：新增、修改、快速帶入名稱和分類')

        # 我有多少錢的開關
        amy.btn('看小彰'); expect(amy.sheet.locator('section', has_text='小彰有多少錢')).to_contain_text('沒有打開')
        bob.go('/accounts'); sw = bob.p.get_by_role('switch'); expect(sw).to_have_attribute('aria-checked', 'false'); sw.click(); bob.see('小雨看得到')
        card = amy.sheet.locator('section', has_text='小彰有多少錢'); expect(card).to_contain_text('$15,700')
        expect(card).to_contain_text('$1,500')
        bob.entry(700, '鞋子', ledger='我的帳本', type='支出', account='台銀'); expect(card).to_contain_text('$15,000')
        ok('給對方看我有多少錢：預設關，打開後對方看到合計，餘額變了會跟著更新')
        bob.go('/accounts'); sw.click(); expect(card).to_contain_text('沒有打開'); amy.btn('關閉', amy.sheet)
        ok('關掉開關，對方畫面立刻消失')
        bob.go('/home'); expect(bob.p.locator('.donut .num')).to_have_text('$3,050'); bob.p.locator('.legend button', has_text='餐飲').click(); expect(bob.p.locator('.donut .num')).to_have_text('$500')
        ok('圓餅圖總額和支出一致，點分類會篩選')

        # 月曆和風格
        bob.go('/home'); bob.p.locator('.cal [aria-pressed=true]').wait_for(); expect(bob.p.locator('.cal .now')).to_have_attribute('aria-label', re.compile('付出 \\$3,050')); expect(bob.p.locator('main .rows').first).to_contain_text('鞋子')
        first = bob.p.locator('.cal button').first; first.click(); bob.btn('這天記一筆'); assert bob.sheet.locator('input[type=date]').input_value().endswith('-01'); bob.btn('關閉', bob.sheet)
        ok('月曆：點日期看那天的紀錄，也能直接補記那天')
        bob.btn('設定')
        for k in ('暗灰', '夜景', 'Q 版', '手繪'): bob.btn(k, bob.sheet); expect(bob.sheet.get_by_role('button', name=k, exact=True)).to_have_attribute('aria-pressed', 'true')
        bob.p.reload(); expect(bob.p.locator('html')).to_have_attribute('data-look', 'sketch'); assert amy.p.locator('html').get_attribute('data-look') == 'green'
        ok('五種風格可切換，重開還記得，不影響對方')

        # 解除配對
        bob.btn('設定'); bob.btn('解除配對', bob.sheet); bob.btn('再按一次解除配對', bob.sheet); bob.see('已解除配對'); bob.btn('關閉', bob.sheet)
        amy.go('/ledgers'); amy.see('我們的帳本'); expect(amy.p.get_by_text('小彰的個人帳本')).to_have_count(0)
        ok('解除配對：個人帳本互相看不到，共同帳本保留')
        assert not amy.errors and not bob.errors, (amy.errors, bob.errors)
        ok('兩支手機全程沒有程式錯誤')
    except Exception as e:
        fail = e; print('✖', str(e)[:1800])
        for n, ph in (('amy', amy), ('bob', bob)): ph.p.screenshot(path=f'/tmp/fail-{n}.png'); print(n, ph.errors, ph.p.locator('.toast').inner_text())
    b.close()
server.kill()
print(f'{len(done)} 項通過'); sys.exit(1 if fail else 0)
