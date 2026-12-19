// 候選型態：月線上連兩天下影線後紅K（只做多）
// 白話：多頭排列（月線在季線之上、月線往上），股價從高點拉回到月線；前兩天都留下明顯下影線
// （下影線 ≥ 當天振幅 4 成）、低點都碰到月線附近、收盤都守住月線——「連兩天殺下去都有人接」；
// 今天紅K收盤高過昨天最高點，確認轉強。停損：這三天最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'twin_shadow_ma20',
  names: ['月線雙下影線轉強', '月線雙上影線轉弱'],
  status: 'candidate',
  dirs: ['long'],
  desc: '拉回月線連兩天留下影線，今天紅K過昨高',
  detect(bars, P, H) {
    const { n, O, C, L, V, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 80) break;
      const m20 = sma(C, s, 20), m60 = sma(C, s, 60);
      if (!(m20 > m60 && m20 > sma(C, s - 5, 20))) continue;               // 多頭排列、月線上彎
      if (!(C[s] > O[s] && C[s] > H.H[s - 1] && C[s] > m20)) continue;     // 紅K收盤過昨高
      let ok = true;
      for (let k = s - 2; k <= s - 1 && ok; k++) {
        const rg = H.H[k] - L[k], m = sma(C, k, 20);
        if (!(rg / C[k - 1] >= 0.015)) ok = false;                         // 振幅太小不算
        else if (!((Math.min(O[k], C[k]) - L[k]) / rg >= 0.4)) ok = false; // 明顯下影線
        else if (!(L[k] <= m * 1.02 && L[k] >= m * 0.96 && C[k] >= m * 0.99)) ok = false; // 碰月線、守住
      }
      if (!ok) continue;
      const hi = H.maxH(s - 15, s - 1), lo = H.minL(s - 2, s);
      if (!(hi / lo - 1 >= 0.04)) continue;                                // 是拉回，不是在高點
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;            // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s), mb = P.minBody * 0.5;
      const fails = [];
      if (!(V[s] > V[s - 1])) fails.push('量沒有比前一天大');
      if (body < mb) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${mb.toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量增', ok: V[s] > V[s - 1], pts: V[s] > V[s - 1] ? Math.min(16, 8 + Math.max(0, volRatio - 1) * 6) : 0 },
        { k: '紅K夠長', ok: body >= mb, pts: body >= mb ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: m20, levelLabel: '月線', low: lo, volRatio, body, depth: (hi / lo - 1) * 100,
        desc: '月線連兩天下影線後紅K過昨高', descShort: '月線連兩天上影線後黑K破昨低' }];
    }
    return [];
  }
};
