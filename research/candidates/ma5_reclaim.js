// 候選型態：多頭短回檔後第一次站回 5 日線（只做多）
// 白話：月線往上、月線在季線之上（多頭），股價從 10 天內高點小幅拉回 3%～12%，
// 連續 2～3 天收在 5 日線下（之前原本站在 5 日線上），回檔低點沒有跌破月線太多；
// 今天收紅K、收盤重新站回 5 日線並且高過昨天最高點——「短線回檔結束，重新上攻」。
// 第 2 輪：回檔那幾天的平均量要小於之前 20 日均量（量縮回檔）。
// 停損：回檔這幾天（含今天）的最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'ma5_reclaim',
  names: ['多頭短回站回5日線', '空頭短彈跌回5日線'],
  status: 'candidate',
  dirs: ['long'],
  desc: '多頭拉回 2～3 天後紅K站回 5 日線',
  detect(bars, P, H) {
    const { n, O, C, L, V, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 80) break;
      const m20 = sma(C, s, 20), m60 = sma(C, s, 60), m5 = sma(C, s, 5);
      if (!(m20 > m60 && m20 > sma(C, s - 10, 20))) continue;            // 多頭：月線 > 季線、月線上彎
      if (!(C[s] > O[s] && C[s] > m5 && C[s] > H.H[s - 1])) continue;    // 今天紅K站回 5 日線、過昨高
      let k = s - 1, below = 0;
      while (k > s - 5 && C[k] < sma(C, k, 5)) { below++; k--; }
      if (below < 2 || below > 3) continue;                              // 連 2～3 天收在 5 日線下
      if (!(C[k] > sma(C, k, 5))) continue;                              // 之前原本站在 5 日線上
      const hi = H.maxH(s - 10, s - 1), lo = H.minL(s - below, s);
      const pull = (hi / lo - 1) * 100;
      if (pull < 3 || pull > 12) continue;                               // 小幅回檔
      if (!(lo >= m20 * 0.97)) continue;                                 // 沒有明顯跌破月線
      if (!(H.avgV(s - 1, below) < H.avgV(s - below - 1, 20))) continue; // 第 2 輪：回檔那幾天量縮
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;          // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const fails = [];
      if (!(V[s] > V[s - 1])) fails.push('量沒有比前一天大');
      if (body < P.minBody * 0.67) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${(P.minBody * 0.67).toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量增', ok: V[s] > V[s - 1], pts: V[s] > V[s - 1] ? Math.min(16, 8 + Math.max(0, volRatio - 1) * 6) : 0 },
        { k: '紅K夠長', ok: body >= P.minBody * 0.67, pts: body >= P.minBody * 0.67 ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: m5, levelLabel: '5日線', low: lo, volRatio, body, depth: pull,
        desc: `回檔 ${below} 天後紅K站回 5 日線`, descShort: `反彈 ${below} 天後黑K跌回 5 日線` }];
    }
    return [];
  }
};
