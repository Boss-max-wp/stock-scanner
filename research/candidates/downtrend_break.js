// 候選型態：拉回後突破下降趨勢線（只做多）
// 白話：季線還往上，股價從高點拉回 8%～30%，一路走出「一個比一個低的高點」；
// 把拉回起點的高點和後來較低的反彈高點連成下降趨勢線，今天紅K收盤突破這條線、也高過昨天最高——「突破下降壓力線，拉回結束」。
// 找法：先列出「轉折高點」（比前後各 2 天都高，至少過 2 天才確認，沒有偷看未來），再配對畫線。
// 停損（第 2 輪改近）：今天低點和趨勢線下 3% 取較低者（跌回線下＝突破失敗），但不低於最後一段拉回的低點。目標：2 倍停損距離。
module.exports = {
  key: 'downtrend_break',
  names: ['突破下降趨勢線', '跌破上升趨勢線'],
  status: 'candidate',
  dirs: ['long'],
  desc: '季線上彎，拉回後紅K突破下降趨勢線',
  detect(bars, P, H) {
    const { n, O, C, L, sma } = H;
    const Hh = H.H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 100) break;
      if (!(sma(C, s, 60) > sma(C, s - 10, 60))) continue;                    // 季線上彎
      if (!(C[s] > O[s] && C[s] > Hh[s - 1])) continue;                       // 紅K、收盤過昨高
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= Hh[s]) continue;                // 鎖漲停買不到
      const piv = [];
      for (let k = s - 60; k <= s - 3; k++)
        if (Hh[k] >= Hh[k - 1] && Hh[k] >= Hh[k - 2] && Hh[k] > Hh[k + 1] && Hh[k] > Hh[k + 2]) piv.push(k);
      let f = null;
      for (let c = piv.length - 1; c >= 1 && !f; c--) {
        const p2 = piv[c];
        if (s - p2 > 20) break;                                               // 最近的反彈高點在 20 天內
        if (s - p2 < 3) continue;
        for (let d = c - 1; d >= 0 && !f; d--) {
          const p1 = piv[d];
          if (p2 - p1 < 5) continue;
          if (p2 - p1 > 45) break;
          if (!(Hh[p1] >= Hh[p2] * 1.03)) continue;                           // 高點一個比一個低
          if (H.maxH(p1, s) > Hh[p1]) continue;                               // p1 是拉回起點（之後沒更高）
          const slope = (Hh[p2] - Hh[p1]) / (p2 - p1), line = t => Hh[p1] + slope * (t - p1);
          let ok = true;
          for (let t = p1 + 1; t < p2 && ok; t++) if (Hh[t] > line(t) * 1.01) ok = false;   // 中間沒穿過線
          for (let t = p2 + 1; t < s && ok; t++) if (C[t] > line(t)) ok = false;           // 突破前都收在線下
          if (!ok) continue;
          const lv = line(s);
          if (!(C[s] > lv)) continue;                                         // 今天收盤突破趨勢線
          const swingLo = H.minL(p2, s), drop = Hh[p1] / H.minL(p1, s) - 1;
          if (drop < 0.08 || drop > 0.30) continue;                           // 拉回 8%～30%
          f = { p1, p2, lv, swingLo, drop };
        }
      }
      if (!f) continue;
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s), mb = P.minBody * 0.67;
      const fails = [];
      if (volRatio < 1.2) fails.push(`量比只有 ${volRatio.toFixed(1)}（要 1.2）`);
      if (body < mb) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${mb.toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const lo = Math.max(f.swingLo, Math.min(L[s], f.lv * 0.97)), stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量比≥1.2', ok: volRatio >= 1.2, pts: volRatio >= 1.2 ? Math.min(16, 8 + (volRatio - 1) * 6) : 0 },
        { k: '紅K夠長', ok: body >= mb, pts: body >= mb ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤7%', ok: pl.risk <= 7, pts: pl.risk <= 7 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: f.lv, levelLabel: '下降趨勢線', low: lo, volRatio, body, depth: f.drop * 100,
        desc: `拉回 ${(f.drop * 100).toFixed(0)}% 後突破下降趨勢線`, descShort: `反彈 ${(f.drop * 100).toFixed(0)}% 後跌破上升趨勢線` }];
    }
    return [];
  }
};
