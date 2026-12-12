// 候選型態：月線上三天量縮小K後長紅（只做多）
// 白話：多頭排列（月線在季線之上、月線往上），股價站在月線上；最近 3 天都是小紅小黑（實體 ≤1.5%、
// 振幅 ≤4%）、量都縮到 20 日均量 8 成以下、3 天高低差 ≤5%——「量縮價穩」；今天出長紅收盤突破這 3 天最高點。
// 停損：3 天最低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'tight3_ma20',
  names: ['月線上量縮三小K後長紅', '月線下量縮三小K後長黑'],
  status: 'candidate',
  dirs: ['long'],
  desc: '月線上連 3 天量縮小K，今天長紅突破 3 天高點',
  detect(bars, P, H) {
    const { n, O, C, L, V, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 80) break;
      const m20 = sma(C, s, 20), m60 = sma(C, s, 60);
      if (!(m20 > m60 && m20 > sma(C, s - 5, 20))) continue;              // 多頭排列、月線上彎
      const av = sma(V, s - 4, 20);                                       // 3 天之前的 20 日均量
      let ok = true;
      for (let k = s - 3; k <= s - 1 && ok; k++) {
        const bd = Math.abs(C[k] - O[k]) / C[k - 1], rg = (H.H[k] - L[k]) / C[k - 1];
        if (!(bd <= 0.015 && rg <= 0.04 && V[k] < av * 0.8 && C[k] >= sma(C, k, 20) * 0.99)) ok = false;
      }
      if (!ok) continue;
      const hi3 = H.maxH(s - 3, s - 1), lo3 = H.minL(s - 3, s - 1);
      if (!(hi3 / lo3 - 1 <= 0.05)) continue;                             // 3 天窄幅
      if (!(C[s] > O[s] && C[s] > hi3)) continue;                         // 紅K收盤突破 3 天最高
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;           // 鎖漲停買不到
      const v3 = (V[s - 1] + V[s - 2] + V[s - 3]) / 3;
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const fails = [];
      if (body < P.minBody) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${P.minBody}%）`);
      if (!(V[s] >= v3 * 1.8)) fails.push('量沒有比前 3 天均量放大 1.8 倍');
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const stop = lo3 * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '長紅K', ok: body >= P.minBody, pts: body >= P.minBody ? 12 : 0 },
        { k: '量放大', ok: V[s] >= v3 * 1.8, pts: V[s] >= v3 * 1.8 ? Math.min(16, 8 + Math.max(0, volRatio - 1) * 6) : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤6%', ok: pl.risk <= 6, pts: pl.risk <= 6 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: hi3, levelLabel: '3天高點', low: lo3, volRatio, body, depth: (hi3 / lo3 - 1) * 100,
        desc: `量縮 3 天小K後長紅突破（實體 ${body.toFixed(1)}%）`, descShort: `量縮 3 天小K後長黑跌破（實體 ${body.toFixed(1)}%）` }];
    }
    return [];
  }
};
