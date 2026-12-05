// 候選型態：季線之上的 W 底頸線突破（只做多）
// 白話：季線往上的股票，拉回時先打出第一個低點，反彈後再拉回打出第二個低點，
// 兩個低點差不多高（差 4% 以內）而且都守在季線附近之上＝W 底（雙底）；
// 今天紅K收盤第一次突破兩個低點中間的反彈高點（頸線）——「W 底成形，頸線突破」。
// 停損：第二個低點下方。目標：2 倍停損距離。
module.exports = {
  key: 'w_bottom60',
  names: ['季線上W底突破', '季線下M頭跌破'],
  status: 'candidate',
  dirs: ['long'],
  desc: '季線上彎時拉回打出 W 底，紅K收盤突破頸線',
  detect(bars, P, H) {
    const { n, O, C, L, sma } = H;
    for (let s = n - 1; s >= n - P.recent; s--) {
      if (s < 130) break;
      if (!(sma(C, s, 60) > sma(C, s - 10, 60))) continue;                    // 季線上彎
      // 第二個低點 B：最近 2～15 天內的最低點
      let B = s - 2; for (let i = s - 15; i <= s - 2; i++) if (L[i] < L[B]) B = i;
      if (!(L[B] <= H.minL(B - 3, B + 1))) continue;                          // B 是轉折低點
      // 第一個低點 A：B 之前 5～40 天的最低點
      let A = B - 5; for (let i = B - 40; i <= B - 5; i++) if (L[i] < L[A]) A = i;
      if (A <= B - 40) continue;                                              // A 不在區間邊緣（真的有轉折）
      if (!(Math.abs(L[B] / L[A] - 1) <= 0.04)) continue;                     // 兩個低點差不多高（差 4% 內）
      // 頸線 N：A、B 之間的最高點
      let N = A + 1; for (let i = A + 1; i < B; i++) if (H.H[i] > H.H[N]) N = i;
      const neck = H.H[N], bot = Math.min(L[A], L[B]);
      const ht = neck / bot - 1;
      if (!(ht >= 0.04 && ht <= 0.18)) continue;                              // W 的高度 4%～18%
      if (!(L[A] >= sma(C, A, 60) * 0.95 && L[B] >= sma(C, B, 60) * 0.95)) continue; // 兩個低點都守住季線附近
      if (!(H.maxH(A - 20, A - 1) >= neck)) continue;                         // A 之前有更高的高點＝是拉回整理
      if (!(C[s] > neck && C[s] > O[s])) continue;                            // 紅K收盤突破頸線
      if (!(H.maxC(B + 1, s - 1) <= neck)) continue;                          // 第一次收在頸線上
      if (C[s] >= C[s - 1] * 1.095 && C[s] >= H.H[s]) continue;               // 鎖漲停買不到
      const volRatio = H.volRatio(s), cs = H.closeStr(s), body = H.body(s);
      const fails = [];
      if (volRatio < 1.2) fails.push(`量比只有 ${volRatio.toFixed(2)} 倍（要 1.2 倍）`);
      if (body < 2) fails.push(`紅K實體只有 ${body.toFixed(1)}%（要 2%）`);
      if (cs < 0.6) fails.push('收盤沒有收在當天高檔');
      if (fails.length > 1) continue;
      const stop = L[B] * 0.995, risk0 = C[s] - stop;
      if (!(risk0 > 0) || risk0 / C[s] > 0.10 || risk0 / C[s] < 0.02) continue;
      const pl = H.plan(s, stop, C[s] + 2 * risk0);
      const checks = [
        { k: '帶量突破', ok: volRatio >= 1.2, pts: volRatio >= 1.2 ? Math.min(18, 10 + (volRatio - 1.2) * 6) : 0 },
        { k: '紅K實體≥2%', ok: body >= 2, pts: body >= 2 ? 10 : 0 },
        { k: '收在高檔', ok: cs >= 0.6, pts: cs >= 0.6 ? 8 : 0 },
        { k: '風險≤7%', ok: pl.risk <= 7, pts: pl.risk <= 7 ? 6 : 0 },
      ];
      return [{ sigIdx: s, ...pl, checks, score: H.score(checks), miss: fails[0] || null,
        level: neck, levelLabel: '頸線', low: L[B], volRatio, body, depth: ht * 100,
        desc: `季線上 W 底突破頸線（W 高 ${(ht * 100).toFixed(1)}%）`, descShort: `季線下 M 頭跌破頸線（M 高 ${(ht * 100).toFixed(1)}%）` }];
    }
    return [];
  }
};
