// 候選型態：季線上 W 底突破頸線（轉折低點配對版，只做多）
// 白話：季線往上，股價拉回時走出兩個差不多高的低點（W 的兩隻腳），中間反彈的最高點是「頸線」；
// 今天紅K第一次收盤突破頸線——台股說「雙底成形，突破頸線」。
// 找法：先列出「轉折低點」（比前後各 2 天都低，至少過 2 天才確認，沒有偷看未來），再兩兩配對。
// 第 2 輪加上「右腳量縮」：第二隻腳附近的量比第一隻腳小（賣壓變輕）。
// 停損：今天低點和頸線下 2% 取較低者（跌回頸線下＝突破失敗），但不低於第二隻腳以來的最低點。目標：2 倍停損距離。
module.exports = {
  key: 'w_pivot_ma60',
  names: ['季線上W底突破', '季線下M頭跌破'],
  status: 'candidate',
  dirs: ['long'],
  desc: '季線上彎，W 底（雙底）紅K突破頸線',
  detect(bars, P, H) {
    const { n, O, C, L, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 100) break;
      const m60 = sma(C, s, 60);
      if (!(m60 > sma(C, s - 10, 60) && C[s] > m60 && C[s] > O[s])) continue; // 季線上彎、紅K在季線上
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;               // 鎖漲停買不到
      const piv = [];
      for (let k = s - 50; k <= s - 3; k++)
        if (L[k] <= L[k - 1] && L[k] <= L[k - 2] && L[k] < L[k + 1] && L[k] < L[k + 2]) piv.push(k);
      let f = null;
      for (let c = piv.length - 1; c >= 1 && !f; c--) {
        const b = piv[c];
        if (s - b > 15) break;                                                // 第二隻腳在最近 15 天內
        if (L[b] < sma(C, b, 60) * 0.95) continue;                            // 沒跌離季線太遠
        for (let d = c - 1; d >= 0 && !f; d--) {
          const a = piv[d];
          if (b - a < 5) continue;
          if (b - a > 40) break;
          if (Math.abs(L[b] / L[a] - 1) > 0.03) continue;                     // 兩隻腳差不多高
          if (L[a] < sma(C, a, 60) * 0.95) continue;
          const bottom = Math.min(L[a], L[b]);
          if (H.minL(a, s) < bottom) continue;                                // 兩隻腳是整段最低
          if (!(H.maxH(a - 20, a - 1) >= L[a] * 1.05)) continue;              // 第一隻腳之前是拉回下來的
          const neck = H.maxH(a, b), dep = neck / bottom - 1;
          if (dep < 0.04 || dep > 0.18) continue;
          if (!(C[s] > neck && H.maxC(a, s - 1) <= neck)) continue;           // 第一次收盤突破頸線
          if (!(H.avgV(b + 1, 3) < H.avgV(a + 1, 3))) continue;               // 第 2 輪：右腳量縮（第二隻腳前後 3 天均量 < 第一隻腳）
          f = { a, b, neck, dep, bottom };
        }
      }
      if (!f) continue;
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s), mb = P.minBody * 0.67;
      const fails = [];
      if (volRatio < 1.2) fails.push(`量比只有 ${volRatio.toFixed(1)}（要 1.2）`);
      if (body < mb) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${mb.toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const lo = Math.max(H.minL(f.b, s), Math.min(L[s], f.neck * 0.98)), stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量比≥1.2', ok: volRatio >= 1.2, pts: volRatio >= 1.2 ? Math.min(16, 8 + (volRatio - 1) * 6) : 0 },
        { k: '紅K夠長', ok: body >= mb, pts: body >= mb ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤7%', ok: pl.risk <= 7, pts: pl.risk <= 7 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: f.neck, levelLabel: '頸線', low: f.bottom, volRatio, body, depth: f.dep * 100,
        desc: `W 底突破頸線（兩腳相隔 ${f.b - f.a} 天）`, descShort: `M 頭跌破頸線（兩頭相隔 ${f.b - f.a} 天）` }];
    }
    return [];
  }
};
