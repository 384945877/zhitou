/* ===========================================================
   market.js —— 演示用行情引擎（V1.2）
   净值与估值分位全部由「代码 + 固定种子」生成，结果稳定可复现。
   全部序列共享同一条末端对齐的周时间轴（今天为最后一根），
   长历史品种 560 周（约 10.8 年），短历史品种按 SHORT_WEEKS 从尾部截断，
   因此「标准报告 10 年」对短历史品种会自动降级为 PARTIAL。
   真实产品中这里应替换为后端行情接口。
   =========================================================== */
window.MARKET = (function () {

  const WEEK = 7 * 24 * 3600 * 1000;
  const WEEKS = 560;                   // 全局时间轴：560 周 ≈ 10.8 年
  const cache = {};

  // 部分品种上市晚，历史更短（单位：周，从全局时间轴尾部对齐截断）
  const SHORT_WEEKS = {
    '508000': 320,   // 华安张江REIT
    '180101': 300,   // 蛇口产园REIT
    '161226': 360    // 国投白银LOF
  };

  const CLASS_DRIFT = { STOCK: 0.075, BOND: 0.032, CASH: 0.016, GOLD: 0.052, REIT: 0.048 };
  const CLASS_VOL   = { STOCK: 0.19,  BOND: 0.045, CASH: 0.003, GOLD: 0.14,  REIT: 0.14 };

  /* ---------- 确定性随机 ---------- */
  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ---------- 末端对齐的全局周时间轴 ---------- */
  function dates() {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const arr = [];
    for (let i = WEEKS - 1; i >= 0; i--) arr.push(end.getTime() - i * WEEK);
    return arr;
  }

  /* ---------- 品种可用周数 ---------- */
  function weeksOf(code) {
    return SHORT_WEEKS[code] || WEEKS;
  }

  function fullDates(n) {
    return dates().slice(WEEKS - n);
  }

  /* ---------- 净值序列 ---------- */
  function series(code) {
    if (cache[code]) return cache[code];
    const f = (window.DATA && DATA.fundByCode(code)) || { cls: 'STOCK', vol: CLASS_VOL.STOCK };
    const cls = f.cls || 'STOCK';
    const seed = hash(code);
    const r = rng(seed);

    const annualVol = (f.vol || CLASS_VOL[cls] || 0.15) * (0.9 + r() * 0.25);
    const wVol = annualVol / Math.sqrt(52);
    const drift = (CLASS_DRIFT[cls] || 0.05) * (0.85 + r() * 0.35);
    const wDrift = drift / 52;

    // 慢周期，让曲线有牛熊段落而不是一条斜线
    const cycLen = 95 + Math.floor(r() * 45);
    const cycAmp = 0.055 * (annualVol / 0.19);
    const phase = r() * Math.PI * 2;

    const n = weeksOf(code);
    const ts = fullDates(n);
    let nav = 1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const shock = gauss(r) * wVol;
      const cyc = Math.sin((i / cycLen) * Math.PI * 2 + phase) * (cycAmp / 26);
      nav = nav * (1 + wDrift + shock + cyc);
      if (nav < 0.05) nav = 0.05;
      out.push({ t: ts[i], v: +nav.toFixed(4) });
    }

    // 估值指数：均值回复的 OU 过程，用于算分位
    let z = 0;
    const val = [];
    for (let i = 0; i < n; i++) {
      z = z * 0.985 + gauss(r) * 0.055 + Math.sin((i / (cycLen * 1.4)) + phase) * 0.012;
      val.push(z);
    }

    const res = { code, cls, ts, nav: out, val, weeks: n };
    cache[code] = res;
    return res;
  }

  function nav(code) {
    const s = series(code);
    return s.nav[s.nav.length - 1].v;
  }

  function navAt(code, idx) {
    const s = series(code);
    const i = Math.max(0, Math.min(s.nav.length - 1, idx));
    return s.nav[i].v;
  }

  /* ---------- 估值分位 0~100 ---------- */
  function percentile(code) {
    const s = series(code);
    const cur = s.val[s.val.length - 1];
    let below = 0;
    for (let i = 0; i < s.val.length; i++) if (s.val[i] <= cur) below++;
    return Math.round((below / s.val.length) * 100);
  }

  function percentileHistory(code) {
    const s = series(code);
    const out = [];
    const from = Math.max(0, s.val.length - 8);
    for (let k = s.val.length - 1; k >= from; k--) {
      const cur = s.val[k];
      let below = 0;
      for (let i = 0; i < s.val.length; i++) if (s.val[i] <= cur) below++;
      out.push(Math.round((below / s.val.length) * 100));
    }
    while (out.length < 8) out.push(out[out.length - 1] || 50);
    return out.reverse();
  }

  /* ---------- 回撤 ---------- */
  // 返回当前相对历史高点的回撤（正数，单位 %）
  function drawdownOfSeries(values) {
    let peak = -Infinity;
    for (let i = 0; i < values.length; i++) {
      if (values[i] > peak) peak = values[i];
    }
    if (!isFinite(peak) || peak <= 0) return 0;
    const cur = values[values.length - 1];
    return Math.max(0, (1 - cur / peak) * 100);
  }

  /* ---------- 市场温度 ---------- */
  function temperature() {
    const stockFunds = DATA.FUNDS.STOCK.slice(0, 6).map(f => f.code);
    let sum = 0;
    stockFunds.forEach(c => { sum += percentile(c); });
    const valAvg = sum / stockFunds.length;

    // 近 12 周股票指数平均涨跌
    let m = 0;
    stockFunds.forEach(c => {
      const s = series(c);
      const back = Math.min(12, s.nav.length - 1);
      const a = s.nav[s.nav.length - 1 - back].v;
      const b = s.nav[s.nav.length - 1].v;
      m += (b / a - 1) * 100;
    });
    m = m / stockFunds.length;

    // 综合分：估值权重 0.65，趋势权重 0.35
    let score = valAvg * 0.65 + (50 + m * 6) * 0.35;
    score = Math.max(2, Math.min(98, score));

    let level, label, tone;
    if (score < 20)      { level = 'cold';   label = '偏冷';   tone = '#4E8A96'; }
    else if (score < 40) { level = 'cool';   label = '微凉';   tone = '#5C7A58'; }
    else if (score < 60) { level = 'warm';   label = '中性';   tone = '#9C6B36'; }
    else if (score < 80) { level = 'hot';    label = '偏热';   tone = '#C07A55'; }
    else                 { level = 'fever';  label = '过热';   tone = '#B4655B'; }

    return {
      score: Math.round(score), level, label, tone,
      valAvg: Math.round(valAvg),
      trend: +m.toFixed(2),
      date: new Date().toISOString().slice(0, 10)
    };
  }

  /* ---------- 组合净值序列（按权重合成，用于回测曲线） ---------- */
  // weights: [{code, bp}]；各腿长度不一致时以最短腿为准，从尾部对齐
  function composite(weights) {
    if (!weights || !weights.length) return [];
    const legs = weights.map(w => ({ s: series(w.code), bp: w.bp })).filter(l => l.s.nav.length > 1);
    if (!legs.length) return [];
    const len = legs.reduce((m, l) => Math.min(m, l.s.nav.length), Infinity);
    const first = legs[0].s;
    const out = [];
    for (let i = 0; i < len; i++) {
      let sum = 0;
      const off0 = first.nav.length - len;
      legs.forEach(l => {
        const off = l.s.nav.length - len;
        const a = l.s.nav[off].v;
        const b = l.s.nav[off + i].v;
        sum += (b / a) * (l.bp / 10000);
      });
      out.push({ t: first.ts[off0 + i], v: sum });
    }
    return out;
  }

  /* ---------- 单腿净值比值序列（用于对比基准） ---------- */
  function curveOf(code) {
    const s = series(code);
    return s.nav.map(p => ({ t: p.t, v: p.v / s.nav[0].v }));
  }

  return {
    WEEKS, WEEK, SHORT_WEEKS,
    dates, weeksOf, series, nav, navAt,
    percentile, percentileHistory, drawdownOfSeries,
    temperature, composite, curveOf
  };
})();