// 候選型態：季線上頭肩底突破頸線（只做多）
// 白話：季線往上，股價整理時走出三個低點：左肩、頭（最低）、右肩，兩個肩膀差不多高、頭比兩肩低；
// 中間兩個反彈高點裡較高的那個當「頸線」，今天紅K第一次收盤突破頸線。
// 停損：今天低點和頸線下 2% 取較低者（跌回頸線下＝突破失敗），但不低於右肩低點。目標：2 倍停損距離。
// 找法：先列出「轉折低點」（比前後各 2 天都低，所以至少要過 2 天才算確認，沒有偷看未來），再配對。
module.exports = {
  key: 'ihs_ma60',
  names: ['季線上頭肩底突破', '季線下頭肩頂跌破'],
  status: 'candidate',
  dirs: ['long'],
  desc: '季線上彎，頭肩底紅K突破頸線',
  detect(bars, P, H) {
    const { n, O, C, L, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 90) break;
      const m60 = sma(C, s, 60);
      if (!(m60 > sma(C, s - 10, 60) && C[s] > m60 && C[s] > O[s])) continue; // 季線上彎、紅K在季線上
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;               // 鎖漲停買不到
      const piv = [];
      for (let k = s - 50; k <= s - 3; k++)
        if (L[k] <= L[k - 1] && L[k] <= L[k - 2] && L[k] < L[k + 1] && L[k] < L[k + 2]) piv.push(k);
      let f = null;
      for (let c = piv.length - 1; c >= 2 && !f; c--) {
        const r = piv[c];
        if (s - r > 15) break;                                                // 右肩要在最近 15 天內
        for (let b = c - 1; b >= 1 && !f; b--) {
          const h = piv[b];
          if (r - h < 4) continue;
          if (L[h] > L[r] * 0.985 || L[h] < sma(C, h, 60) * 0.92) continue;   // 頭比右肩低、沒跌離季線太遠
          if (H.minL(h, s) < L[h]) continue;
          for (let a = b - 1; a >= 0 && !f; a--) {
            const l = piv[a];
            if (h - l < 4) continue;
            if (H.minL(l, h) < L[h] || L[h] > L[l] * 0.985) continue;         // 頭是整段最低
            if (Math.abs(L[l] / L[r] - 1) > 0.05) continue;                   // 兩肩差不多高
            const p1 = H.maxH(l, h), p2 = H.maxH(h, r);
            if (Math.abs(p1 / p2 - 1) > 0.06) continue;                       // 頸線大致水平
            const neck = Math.max(p1, p2), dep = neck / L[h] - 1;
            if (dep < 0.05 || dep > 0.22) continue;
            if (!(C[s] > neck && H.maxC(h, s - 1) <= neck)) continue;         // 第一次收盤突破
            f = { l, h, r, neck, dep };
          }
        }
      }
      if (!f) continue;
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s), mb = P.minBody * 0.67;
      const fails = [];
      if (volRatio < 1.2) fails.push(`量比只有 ${volRatio.toFixed(1)}（要 1.2）`);
      if (body < mb) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 ${mb.toFixed(1)}%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const lo = Math.max(H.minL(f.r, s), Math.min(L[s], f.neck * 0.98)), stop = lo * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.015) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '量比≥1.2', ok: volRatio >= 1.2, pts: volRatio >= 1.2 ? Math.min(16, 8 + (volRatio - 1) * 6) : 0 },
        { k: '紅K夠長', ok: body >= mb, pts: body >= mb ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤7%', ok: pl.risk <= 7, pts: pl.risk <= 7 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: f.neck, levelLabel: '頸線', low: lo, volRatio, body, depth: f.dep * 100,
        desc: `頭肩底突破頸線（頭在 ${s - f.h} 天前）`, descShort: `頭肩頂跌破頸線（頭在 ${s - f.h} 天前）` }];
    }
    return [];
  }
};
