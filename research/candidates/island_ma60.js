// 候選型態：季線上彎的島狀反轉（只做多）
// 白話：季線還在往上，股價某天跳空往下（整根K棒都在前一天最低點之下），在下面待 1～8 天形成「孤島」，
// 今天再跳空往上（今天最低點高於孤島期間最高點），把孤島甩在下面——台股說「島狀反轉，空頭被套」。
// 停損：孤島最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'island_ma60',
  names: ['季線上島狀反轉向上', '季線下島狀反轉向下'],
  status: 'candidate',
  dirs: ['long'],
  desc: '跳空下跌形成孤島 1～8 天後，今天跳空上漲甩開孤島',
  detect(bars, P, H) {
    const { n, O, C, L, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 80) break;
      if (!(sma(C, s, 60) > sma(C, s - 10, 60))) continue;                // 季線上彎
      let g = -1, islHi = 0, islLo = 0;
      for (let k = 1; k <= 8; k++) {
        const a = s - k;                                                  // 孤島第一天
        const hi = H.maxH(a, s - 1), lo = H.minL(a, s - 1);
        if (hi < L[a - 1] && L[s] > hi) { g = a; islHi = hi; islLo = lo; break; }
      }
      if (g < 0) continue;
      if (!(C[s] > O[s] || C[s] > C[s - 1] * 1.02)) continue;             // 今天收紅或大漲
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;           // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const gapPct = (L[s] / islHi - 1) * 100;
      const fails = [];
      if (!(volRatio >= 1.2)) fails.push(`量比只有 ${volRatio.toFixed(1)}（要 1.2）`);
      if (cs < 0.5) fails.push('收盤沒有收在當天上半部');
      if (!(C[s] >= L[g - 1])) fails.push('收盤沒回到跳空下跌前的低點之上');
      if (fails.length > 1) continue;
      const stop = islLo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量增', ok: volRatio >= 1.2, pts: volRatio >= 1.2 ? Math.min(16, 8 + (volRatio - 1) * 6) : 0 },
        { k: '收在上半', ok: cs >= 0.5, pts: cs >= 0.5 ? 8 : 0 },
        { k: '收復缺口', ok: C[s] >= L[g - 1], pts: C[s] >= L[g - 1] ? 12 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: islHi, levelLabel: '孤島高點', low: islLo, volRatio, body, depth: gapPct,
        desc: `島狀反轉向上（孤島 ${s - g} 天、跳空 ${gapPct.toFixed(1)}%）`, descShort: `島狀反轉向下（孤島 ${s - g} 天、跳空 ${gapPct.toFixed(1)}%）` }];
    }
    return [];
  }
};
