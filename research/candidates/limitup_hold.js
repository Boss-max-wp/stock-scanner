// 候選型態：漲停後強勢整理再攻（只做多）
// 白話：股價在季線之上，2～4 天前拉出一根漲停（漲幅 ≥9.5%）；之後 1～3 天整理，
// 最低點都沒有跌破「漲停那天漲幅的一半」，收盤也沒有再創高太多；
// 今天收紅K、收盤突破漲停那天以來的最高點——「漲停後守住一半，主力沒有出貨，再攻一波」。
// 第 2 輪：漲停前 20 天漲幅不超過 15%（剛起漲，不是已經噴很久），而且季線上彎。
// 停損：整理那幾天的最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'limitup_hold',
  names: ['漲停強勢整理再攻', '跌停弱勢整理再殺'],
  status: 'candidate',
  dirs: ['long'],
  desc: '漲停後 1～3 天守住一半，紅K突破再攻',
  detect(bars, P, H) {
    const { n, O, C, L, V, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 70) break;
      if (!(C[s] > O[s] && C[s] > sma(C, s, 60))) continue;              // 今天紅K、季線之上
      let hit = null;
      for (let hold = 1; hold <= 3 && !hit; hold++) {
        const a = s - hold - 1;                                          // 漲停那天
        if (!(C[a] >= C[a - 1] * 1.095)) continue;
        if (!(C[a - 1] <= H.minC(a - 21, a - 1) * 1.15)) continue;       // 第 2 輪：漲停前 20 天漲幅 ≤15%（不追已噴出的）
        if (!(sma(C, a, 60) > sma(C, a - 10, 60))) continue;              // 第 2 輪：季線上彎
        const half = C[a - 1] + (C[a] - C[a - 1]) / 2;
        const topA = H.maxH(a, s - 1);
        let ok = true;
        for (let j = a + 1; j <= s - 1; j++) {
          if (L[j] < half) ok = false;                                   // 守住漲停一半
          if (C[j] >= C[j - 1] * 1.095) ok = false;                      // 整理期間不是連續漲停
        }
        if (!ok) continue;
        if (!(C[s] > topA)) continue;                                    // 今天收盤突破漲停以來最高點
        hit = { a, hold, half, top: topA, lo: H.minL(a + 1, s) };
      }
      if (!hit) continue;
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;          // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const fails = [];
      if (!(V[s] >= H.avgV(s - 1, 20))) fails.push('量沒有大於 20 日均量');
      if (body < P.minBody * 0.5) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${(P.minBody * 0.5).toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const stop = hit.lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量大於均量', ok: V[s] >= H.avgV(s - 1, 20), pts: V[s] >= H.avgV(s - 1, 20) ? Math.min(16, 8 + Math.max(0, volRatio - 1) * 6) : 0 },
        { k: '紅K實體', ok: body >= P.minBody * 0.5, pts: body >= P.minBody * 0.5 ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: hit.top, levelLabel: '漲停後高點', low: hit.lo, volRatio, body, depth: (hit.top / hit.lo - 1) * 100,
        desc: `漲停後整理 ${hit.hold} 天守住一半，紅K再攻`, descShort: `跌停後整理 ${hit.hold} 天壓在一半下，黑K再殺` }];
    }
    return [];
  }
};
