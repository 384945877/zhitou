/* ===========================================================
   backtest.js —— 周频回测引擎（V1.2，演示数据）
   1) 定权 + 阈值再平衡 + 可选定期投入
   2) 各腿按尾部对齐取同一时间窗口（短历史品种自动缩短窗口）
   3) 指标全部由净值序列现算，不缓存假数字
   4) 输出标准报告模型：status = READY / PARTIAL / UNAVAILABLE + gaps 缺失说明
   本文件输出的历史结果来自本地合成序列，不是真实行情。
   =========================================================== */
window.BACKTEST = (function () {

  const WEEKS_PER_YEAR = 52;

  /* 标准报告口径：近 10 年 / 10 万元本金 / 沪深300 为基准 */
  const STD = {
    years: 10,
    principal: 10000000,      // 单位：分，= 10 万元
    benchmark: '510300',
    benchmarkName: '沪深300ETF',
    rebalanceBp: 500
  };

  const STATUS = { READY: 'READY', PARTIAL: 'PARTIAL', UNAVAILABLE: 'UNAVAILABLE' };

  function navArr(code) {
    return (window.MARKET.series(code) || { nav: [] }).nav;
  }

  /* 权重 -> 待回测的腿 */
  function legsOf(rows) {
    return rows.map(r => ({
      code: r.fundCode,
      name: r.name || r.code || r.fundCode,
      cls: r.cls,
      bp: r.bp,
      w: r.bp / 10000,
      nav: navArr(r.fundCode),
      years: (window.MARKET.series(r.fundCode) || { weeks: 0 }).weeks / WEEKS_PER_YEAR
    })).filter(l => l.nav.length > 1);
  }

  function std(arr) {
    if (!arr.length) return 0;
    const m = arr.reduce((a, b) => a + b, 0) / arr.length;
    const v = arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length;
    return Math.sqrt(v);
  }

  /* ---------------- 序列诊断：累计 / 最大回撤 / 修复 ---------------- */
  // values[0] 为起点基准；返回 cum、mdd、峰值低点位置、是否已修复
  function analyze(values) {
    const n = values.length;
    if (n < 2) return { cum: 0, mdd: 0, peakAt: 0, troughAt: 0, recovered: false, recoveryAt: -1, maxUnder: 0 };
    let peak = values[0], peakAt = 0, mdd = 0, troughAt = 0, mddPeakAt = 0;
    let under = 0, maxUnder = 0;
    for (let i = 1; i < n; i++) {
      if (values[i] >= peak) {
        peak = values[i]; peakAt = i; under = 0;
      } else {
        under++;
        if (under > maxUnder) maxUnder = under;
        const dd = values[i] / peak - 1;
        if (dd < mdd) { mdd = dd; troughAt = i; mddPeakAt = peakAt; }
      }
    }
    let recovered = false, recoveryAt = -1;
    for (let i = troughAt + 1; i < n; i++) {
      if (values[i] >= values[mddPeakAt]) { recovered = true; recoveryAt = i; break; }
    }
    return {
      cum: values[n - 1] / values[0] - 1,
      mdd, peakAt: mddPeakAt, troughAt, recovered, recoveryAt, maxUnder
    };
  }

  /* ---------------- 主回测 ---------------- */
  function run(opts) {
    const o = opts || {};
    const legs = legsOf(o.rows || []);
    if (legs.length < 1) return { ok: false, reason: '没有可用的净值序列' };

    const total = legs.reduce((a, l) => a + l.w, 0) || 1;
    legs.forEach(l => { l.w = l.w / total; });

    // 各腿尾部对齐：共同窗口以最短腿为准
    const N = Math.min.apply(null, legs.map(l => l.nav.length));
    const avail = N - 1;
    const want = Math.round((o.years || 5) * WEEKS_PER_YEAR);
    const weeks = Math.max(8, Math.min(want, avail));
    const idx = (l, k) => l.nav.length - 1 - weeks + k;   // k = 0..weeks

    const thr = (o.rebalanceBp || 500) / 10000;
    const monthly = o.monthly || 0;   // 分，每 4 周投入一次
    const addEvery = 4;

    const value = legs.map(l => l.nav[idx(l, 0)].v * 10000 * l.w);
    const curve = [];
    const rets = [];
    let rebalances = 0;
    let invested = 10000;             // 期初 1 万元（分）

    curve.push({ t: legs[0].nav[idx(legs[0], 0)].t, v: 1 });

    for (let k = 1; k <= weeks; k++) {
      let tot = 0;
      legs.forEach((l, i) => { tot += value[i]; });

      let portRet = 0;
      legs.forEach((l, i) => {
        const prev = l.nav[idx(l, k - 1)].v;
        const now = l.nav[idx(l, k)].v;
        const r = prev > 0 ? now / prev - 1 : 0;
        const w = tot > 0 ? value[i] / tot : l.w;
        portRet += w * r;
        value[i] = value[i] * (1 + r);
      });
      rets.push(portRet);

      // 定期投入：按目标权重买入，计入本金
      if (monthly > 0 && k % addEvery === 0) {
        invested += monthly;
        legs.forEach((l, i) => { value[i] += monthly * l.w; });
      }

      // 阈值再平衡：偏离超过阈值即全部调回目标
      tot = value.reduce((a, b) => a + b, 0);
      let devMax = 0;
      legs.forEach((l, i) => { devMax = Math.max(devMax, Math.abs((tot > 0 ? value[i] / tot : 0) - l.w)); });
      if (devMax > thr) {
        legs.forEach((l, i) => { value[i] = tot * l.w; });
        rebalances++;
      }

      curve.push({ t: legs[0].nav[idx(legs[0], k)].t, v: value.reduce((a, b) => a + b, 0) / 10000 });
    }

    /* ---------- 指标 ---------- */
    const vals = curve.map(p => p.v);
    const diag = analyze(vals);

    const years = weeks / WEEKS_PER_YEAR;
    const cagr = Math.pow(Math.max(1e-9, 1 + diag.cum), 1 / Math.max(0.5, years)) - 1;
    const vol = std(rets) * Math.sqrt(WEEKS_PER_YEAR);
    const sharpe = vol > 0 ? (cagr - 0.02) / vol : 0;

    /* ---------- 分年度收益：去年末 -> 今年末 ---------- */
    const byYear = {};
    curve.forEach((p, i) => {
      const y = new Date(p.t).getFullYear();
      if (!byYear[y]) byYear[y] = { last: p.v, firstIdx: i, lastIdx: i };
      byYear[y].last = p.v;
      byYear[y].lastIdx = i;
    });
    const yKeys = Object.keys(byYear).map(Number).sort((a, b) => a - b);
    const lastDate = curve[curve.length - 1].t;
    const lastYear = new Date(lastDate).getFullYear();
    const annual = yKeys.map((y, i) => {
      const base = i === 0 ? curve[0].v : byYear[yKeys[i - 1]].last;
      const partial = i === 0 || (y === lastYear && new Date(lastDate).getMonth() < 11);
      return {
        year: y,
        ret: base > 0 ? byYear[y].last / base - 1 : 0,
        partial
      };
    });
    const fullYears = annual.filter(a => !a.partial);

    return {
      ok: true,
      meta: {
        weeks, years: Math.round(years * 10) / 10,
        requestedWeeks: want,
        from: curve[0].t,
        to: curve[curve.length - 1].t,
        coverage: 1,
        demo: true,
        rebalanceBp: o.rebalanceBp || STD.rebalanceBp,
        monthly: monthly,
        invested
      },
      legs: legs.map(l => ({
        code: l.code, name: l.name, cls: l.cls, w: l.w,
        years: Math.round(l.years * 10) / 10,
        short: l.nav.length < want
      })),
      curve,
      twr: vals,
      metrics: {
        cagr, cum: diag.cum, vol, mdd: diag.mdd, sharpe,
        maxUnderWeeks: diag.maxUnder,
        recoveryWeeks: diag.recovered ? diag.recoveryAt - diag.troughAt : null,
        recovered: diag.recovered,
        recoveryDate: diag.recovered ? curve[diag.recoveryAt].t : null,
        mddDate: curve[diag.troughAt] ? curve[diag.troughAt].t : null,
        rebalances,
        bestYear: fullYears.length ? fullYears.reduce((a, b) => (b.ret > a.ret ? b : a)).ret : 0,
        worstYear: fullYears.length ? fullYears.reduce((a, b) => (b.ret < a.ret ? b : a)).ret : 0
      },
      annual,
      diag
    };
  }

  /* ---------------- 基准：同期沪深300 单持 ---------------- */
  function benchCurve(weeks) {
    const nav = navArr(STD.benchmark);
    const w = Math.max(8, Math.min(Math.round(weeks), nav.length - 1));
    const start = nav.length - 1 - w;
    const curve = [];
    for (let i = start; i < nav.length; i++) curve.push({ t: nav[i].t, v: nav[i].v / nav[start].v });
    return curve;
  }

  function bench(years) {
    const curve = benchCurve((years || 5) * WEEKS_PER_YEAR);
    const vals = curve.map(p => p.v);
    const diag = analyze(vals);
    const rets = [];
    for (let i = 1; i < vals.length; i++) rets.push(vals[i] / vals[i - 1] - 1);
    const y = (curve.length - 1) / WEEKS_PER_YEAR;
    return {
      curve,
      cagr: Math.pow(Math.max(1e-9, 1 + diag.cum), 1 / Math.max(0.5, y)) - 1,
      cum: diag.cum,
      mdd: diag.mdd,
      vol: std(rets) * Math.sqrt(WEEKS_PER_YEAR),
      recovered: diag.recovered,
      recoveryWeeks: diag.recovered ? diag.recoveryAt - diag.troughAt : null
    };
  }

  /* ---------------- 标准报告（详情页唯一入口） ---------------- */
  function report(rows, opts) {
    const o = opts || {};
    const purpose = o.purpose || 'DETAIL_BASELINE';
    const principal = o.principal || STD.principal;
    const years = o.years || (purpose === 'DETAIL_BASELINE' ? STD.years : 5);
    const list = rows || [];
    const gaps = [];

    /* 1) 结构校验：权重、基金是否存在 */
    const bad = list.filter(r => !r.fundCode || !window.DATA.fundByCode(r.fundCode));
    bad.forEach(r => gaps.push({
      type: 'LEG_MISSING',
      label: (r.name || r.cls || '未知仓位'),
      detail: '该仓位的基金代码在演示行情库里找不到，已从回测中剔除'
    }));
    const keep = list.filter(r => r.fundCode && window.DATA.fundByCode(r.fundCode) && r.bp > 0);
    const keptBp = keep.reduce((a, r) => a + r.bp, 0);
    const coverage = list.length ? keptBp / Math.max(1, list.reduce((a, r) => a + r.bp, 0)) : 0;

    if (!keep.length || coverage < 0.8) {
      return {
        ok: false, status: STATUS.UNAVAILABLE, demo: true, purpose,
        reason: keep.length ? '可用仓位不足八成，回测结果没有参考价值' : '没有可回测的仓位',
        gaps, requested: { years, principal },
        actual: { years: 0, weeks: 0, from: null, to: null, coverage }
      };
    }

    /* 2) 实际能跑多长 */
    const bt = run({ rows: keep, years, rebalanceBp: o.rebalanceBp || STD.rebalanceBp, monthly: o.monthly || 0 });
    if (!bt.ok) {
      return {
        ok: false, status: STATUS.UNAVAILABLE, demo: true, purpose,
        reason: bt.reason, gaps, requested: { years, principal },
        actual: { years: 0, weeks: 0, from: null, to: null, coverage }
      };
    }

    const actualYears = bt.meta.weeks / WEEKS_PER_YEAR;
    const shortLegs = bt.legs.filter(l => l.years + 0.05 < years);
    shortLegs.forEach(l => gaps.push({
      type: 'SHORT_HISTORY',
      label: l.name,
      detail: '该品种只有约 ' + l.years.toFixed(1) + ' 年演示历史，短于要求回测的 ' + years + ' 年'
    }));
    if (coverage < 0.999) gaps.push({
      type: 'PARTIAL_WEIGHT',
      label: '仓位覆盖',
      detail: '有 ' + Math.round((1 - coverage) * 100) + '% 的权重不可回测，已按剩余仓位归一化'
    });

    let status = STATUS.READY;
    if (shortLegs.length || coverage < 0.999) status = STATUS.PARTIAL;
    if (actualYears + 0.3 < years) status = STATUS.PARTIAL;
    if (actualYears < years * 0.5) {
      return {
        ok: false, status: STATUS.UNAVAILABLE, demo: true, purpose,
        reason: '最长可回测区间只有 ' + actualYears.toFixed(1) + ' 年，不到所需 ' + years + ' 年的一半',
        gaps, requested: { years, principal },
        actual: { years: +actualYears.toFixed(1), weeks: bt.meta.weeks, from: bt.meta.from, to: bt.meta.to, coverage }
      };
    }

    /* 3) 基准 + 对比（同区间） */
    const bm = bench(actualYears);
    const compare = {
      weeks: bt.meta.weeks,
      strat: { cum: bt.metrics.cum, cagr: bt.metrics.cagr, mdd: bt.metrics.mdd, vol: bt.metrics.vol },
      bench: { cum: bm.cum, cagr: bm.cagr, mdd: bm.mdd, vol: bm.vol },
      diff: {
        cum: bt.metrics.cum - bm.cum,
        cagr: bt.metrics.cagr - bm.cagr,
        mdd: bt.metrics.mdd - bm.mdd
      },
      win: bt.metrics.cum > bm.cum
    };

    /* 4) 压力测试（静态参数估算，与区间长度无关） */
    const alloc = {};
    keep.forEach(r => { alloc[r.cls] = (alloc[r.cls] || 0) + r.bp; });
    const stress = window.MATCH.stressOf(alloc);
    const worst = stress.reduce((a, b) => (b.ret < a.ret ? b : a), stress[0]);
    const volEst = window.MATCH.volOf(alloc);

    return {
      ok: true,
      status, demo: true, purpose,
      code: o.code || null,
      name: o.name || null,
      requested: { years, principal, rebalanceBp: o.rebalanceBp || STD.rebalanceBp, benchmark: STD.benchmark },
      actual: {
        years: +actualYears.toFixed(1), weeks: bt.meta.weeks,
        from: bt.meta.from, to: bt.meta.to, coverage
      },
      gaps,
      message: status === STATUS.READY
        ? '按近 ' + actualYears.toFixed(1) + ' 年演示序列回测，' + STD.benchmarkName + ' 为同期基准'
        : '部分数据缺失，已按实际可用区间（约 ' + actualYears.toFixed(1) + ' 年）回测',
      principal,
      finalAmount: Math.round(principal * (1 + bt.metrics.cum)),
      backtest: bt,
      benchmark: bm,
      compare, stress, worst,
      alloc, volEst, ddEst: window.MATCH.ddOf(alloc, volEst),
      metrics: bt.metrics,
      annual: bt.annual,
      curve: bt.curve,
      benchCurve: bm.curve
    };
  }

  /* 模板/变体 -> rows */
  function rowsOf(slots) {
    return (slots || []).map((s, i) => {
      const f = s.fundCode ? window.DATA.fundByCode(s.fundCode)
                           : (window.DATA.fundsOf(s.cls)[0] || null);
      return {
        key: s.key || (s.cls + '_' + i),
        name: s.name || (f && f.name) || s.cls,
        cls: s.cls,
        bp: s.bp,
        fundCode: f && f.code
      };
    }).filter(r => r.fundCode && r.bp > 0);
  }

  /* ---------------- 自检：指标算法必须与手算一致 ---------------- */
  function selfTest() {
    const cases = [];
    const a = analyze([1, 1.2, 0.9, 1.1]);
    cases.push({ name: 'cum', got: a.cum, want: 0.1 });
    cases.push({ name: 'mdd', got: a.mdd, want: -0.25 });
    cases.push({ name: 'recovered', got: a.recovered, want: false });
    cases.push({ name: 'maxUnder', got: a.maxUnder, want: 2 });

    const b = analyze([1, 0.8, 0.7, 1.05, 1.1]);
    cases.push({ name: 'troughAt', got: b.troughAt, want: 2 });
    cases.push({ name: 'recoverAt', got: b.recoveryAt, want: 3 });
    cases.push({ name: 'recoveryWeeks', got: b.recoveryAt - b.troughAt, want: 1 });

    const failed = cases.filter(c => Math.abs((typeof c.got === 'number' ? c.got : 0) - c.want) > 1e-9);
    return { ok: failed.length === 0, failed, cases };
  }

  return { run, bench, benchCurve, report, rowsOf, analyze, selfTest, STD, STATUS, WEEKS_PER_YEAR };
})();