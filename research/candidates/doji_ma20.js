// 候選型態：月線上量縮十字星，隔天長紅（只做多）
// 白話：多頭排列（月線在季線之上、月線往上），股價拉回月線附近；昨天收一根量縮的十字星
// （開收盤幾乎一樣、成交量比 20 日均量少三成以上）＝賣壓減輕、多空在月線打平；
// 今天收紅K、收盤站上十字星最高點——「量縮止跌，隔天表態」。
// 停損：十字星與今天的最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'doji_ma20',
  names: ['月線量縮十字星轉強', '月線量縮十字星轉弱'],
  status: 'candidate',
  dirs: ['long'],
  desc: '多頭拉回月線、量縮十字星後，隔天紅K站上十字星高點',
  detect(bars, P, H) {
    const { n, O, C, L, V, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 80) break;
      const d = s - 1;
      const m20 = sma(C, d, 20), m60 = sma(C, d, 60);
      if (!(m20 > m60 && m20 > sma(C, d - 5, 20))) continue;                 // 多頭排列、月線上彎
      const rng = H.H[d] - L[d];
      if (!(Math.abs(C[d] - O[d]) / C[d - 1] <= 0.006 && rng > 0 && Math.abs(C[d] - O[d]) <= rng * 0.25)) continue; // 十字星
      if (!(rng / C[d - 1] >= 0.01 && rng / C[d - 1] <= 0.06)) continue;     // 有上下影線、不是極端震盪
      if (!(V[d] <= sma(V, d - 1, 20) * 0.7)) continue;                       // 量縮
      if (!(L[d] <= m20 * 1.03 && L[d] >= m20 * 0.97 && C[d] >= m20 * 0.99)) continue; // 在月線附近
      if (!(H.maxH(d - 15, d - 1) >= C[d] * 1.03)) continue;                  // 是拉回，不是在高點
      if (!(C[s] > O[s] && C[s] > H.H[d])) continue;                          // 紅K站上十字星高點
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;               // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const fails = [];
      if (body < P.minBody) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${P.minBody}%）`);
      if (!(V[s] > V[d] * 1.5)) fails.push('量沒有比十字星那天大 1.5 倍');
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const lo = Math.min(L[d], L[s]);
      const stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '長紅K', ok: body >= P.minBody, pts: body >= P.minBody ? 12 : 0 },
        { k: '量比十字星大', ok: V[s] > V[d] * 1.5, pts: V[s] > V[d] * 1.5 ? 12 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: m20, levelLabel: '月線', low: lo, volRatio, body, depth: (H.maxH(d - 15, d - 1) / lo - 1) * 100,
        desc: `月線量縮十字星後紅K轉強（實體 ${body.toFixed(1)}%）`, descShort: `月線量縮十字星後黑K轉弱（實體 ${body.toFixed(1)}%）` }];
    }
    return [];
  }
};
