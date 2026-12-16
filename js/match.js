/* ===========================================================
   match.js —— 需求引导问卷 + 结构化匹配引擎
   1) 问卷定义（6 步，答案全部落库到 profile）
   2) 风险预算：由回撤承受 / 期限 / 经验 / 下跌动作 推出目标波动
   3) 11+ 策略变体：权重固定，只有参数可调
   4) 硬约束先筛，软目标再打分；没有可行解就明确说没有
   本文件不含任何历史收益承诺，波动与回撤均为结构化估算。
   =========================================================== */
window.MATCH = (function () {

  /* ---------------- 风险参数（长期结构化假设，非历史回测） ---------------- */
  const CLASS_VOL = { STOCK: 0.165, BOND: 0.048, CASH: 0.004, GOLD: 0.155, REIT: 0.145 };
  const CORR = {
    'STOCK|BOND': -0.05, 'STOCK|CASH': 0.00, 'STOCK|GOLD': 0.05, 'STOCK|REIT': 0.62,
    'BOND|CASH': 0.20, 'BOND|GOLD': 0.15, 'BOND|REIT': 0.18,
    'CASH|GOLD': 0.02, 'CASH|REIT': 0.05, 'GOLD|REIT': 0.22
  };
  function corr(a, b) {
    if (a === b) return 1;
    const k = a < b ? a + '|' + b : b + '|' + a;
    return k in CORR ? CORR[k] : 0.1;
  }

  /* ---------------- 问卷 ---------------- */
  const QUESTIONS = [
    {
      key: 'safety', no: 1, title: '先看安全垫', sub: '这一步决定你有没有资格开始投资，而不是决定买什么。',
      items: [
        {
          key: 'bufferMonths', type: 'single', label: '手上随时能动的钱，够几个月开支',
          options: [
            { v: 6, label: '6 个月以上', hint: '安全垫充足' },
            { v: 3, label: '3 到 6 个月', hint: '基本够用' },
            { v: 1, label: '不到 3 个月', hint: '先补安全垫' }
          ]
        },
        {
          key: 'highDebt', type: 'single', label: '有没有年化 8% 以上的负债（信用卡分期、消费贷）',
          options: [
            { v: 'none', label: '没有' },
            { v: 'some', label: '有一点，正在还' },
            { v: 'high', label: '有，压力不小' }
          ]
        }
      ]
    },
    {
      key: 'horizon', no: 2, title: '这笔钱多久不用', sub: '期限是硬约束：短钱配长资产，亏的不是收益，是流动性。',
      items: [
        {
          key: 'horizon', type: 'single', label: '这笔钱大概多久之后要用',
          options: [
            { v: 1, label: '1 年内' },
            { v: 3, label: '2 到 3 年' },
            { v: 5, label: '3 到 5 年' },
            { v: 7, label: '5 到 7 年' },
            { v: 10, label: '7 到 10 年' },
            { v: 15, label: '10 年以上' }
          ]
        },
        {
          key: 'bigExpense', type: 'single', label: '未来 12 个月有没有确定的大额支出（买房、装修、学费）',
          options: [
            { v: 'no', label: '没有' },
            { v: 'yes', label: '有，金额已确定' }
          ]
        }
      ]
    },
    {
      key: 'drawdown', no: 3, title: '能接受跌多少', sub: '最大可接受回撤不是心理测试，它直接决定股票仓位上限。',
      items: [
        {
          key: 'maxDD', type: 'single', label: '账户浮亏到多少，你会开始怀疑这套方案',
          options: [
            { v: 5, label: '5% 以内' },
            { v: 10, label: '10% 左右' },
            { v: 15, label: '15% 左右' },
            { v: 20, label: '20% 左右' },
            { v: 30, label: '30% 也能扛' }
          ]
        },
        {
          key: 'crashAction', type: 'single', label: '假设明天市场跌 20%，你最可能做什么',
          options: [
            { v: 'buy', label: '按规则加仓', hint: '弹药派' },
            { v: 'hold', label: '什么都不做' },
            { v: 'trim', label: '卖掉一部分' },
            { v: 'exit', label: '全部清仓', hint: '不适合权益类' }
          ]
        }
      ]
    },
    {
      key: 'experience', no: 4, title: '买过什么', sub: '不是考你，是决定要不要给你加卫星仓。',
      items: [
        {
          key: 'expYears', type: 'single', label: '自己动手投资多久了',
          options: [
            { v: 'none', label: '没投过' },
            { v: 'lt1', label: '1 年以内' },
            { v: '1_3', label: '1 到 3 年' },
            { v: 'gt3', label: '3 年以上' },
            { v: 'cycle', label: '完整经历过大涨大跌' }
          ]
        },
        {
          key: 'products', type: 'single', label: '买过最复杂的东西是什么',
          options: [
            { v: 'deposit', label: '只有存款和货币基金' },
            { v: 'bond', label: '债券基金或银行理财' },
            { v: 'index', label: '宽基指数基金' },
            { v: 'theme', label: '行业主题基金或个股' },
            { v: 'lever', label: '杠杆、期权、合约' }
          ]
        }
      ]
    },
    {
      key: 'prefer', no: 5, title: '偏好与约束', sub: '偏好只影响同分时的取舍，不会推翻风险约束。',
      items: [
        {
          key: 'goldPref', type: 'single', label: '愿意配一点黄金做对冲吗',
          options: [{ v: 'yes', label: '愿意' }, { v: 'no', label: '不想配' }, { v: 'unknown', label: '不确定' }]
        },
        {
          key: 'satPref', type: 'single', label: '要不要留一小块做行业主题（卫星仓）',
          options: [{ v: 'yes', label: '想留' }, { v: 'no', label: '不要' }, { v: 'unknown', label: '不确定' }]
        },
        {
          key: 'incomePref', type: 'single', label: '希望每年有现金分红吗',
          options: [{ v: 'yes', label: '希望' }, { v: 'no', label: '不需要' }, { v: 'unknown', label: '不确定' }]
        },
        {
          key: 'oversea', type: 'single', label: '需要配置海外资产吗',
          options: [{ v: 'yes', label: '需要' }, { v: 'no', label: '不需要' }, { v: 'unknown', label: '不了解' }]
        }
      ]
    },
    {
      key: 'money', no: 6, title: '钱怎么进来', sub: '只填能长期坚持的数，不要填「一次性能拿出来」的数。',
      items: [
        {
          key: 'initMoney', type: 'number', label: '现在能一次性投入多少（元）', placeholder: '30000'
        },
        {
          key: 'monthly', type: 'number', label: '每月能稳定追加多少（元）', placeholder: '3000'
        },
        {
          key: 'incomeStable', type: 'single', label: '收入稳定程度',
          options: [
            { v: 'stable', label: '稳定工资' },
            { v: 'mixed', label: '有波动但可预期' },
            { v: 'unstable', label: '不稳定' }
          ]
        }
      ]
    }
  ];

  function allItems() {
    const out = [];
    QUESTIONS.forEach(step => step.items.forEach(it => out.push({ step: step.no, item: it })));
    return out;
  }

  function emptyAnswers() {
    return {
      bufferMonths: null, highDebt: 'none',
      horizon: null, bigExpense: 'no',
      maxDD: null, crashAction: null,
      expYears: null, products: null,
      goldPref: 'unknown', satPref: 'unknown', incomePref: 'unknown', oversea: 'unknown',
      initMoney: 30000, monthly: 3000, incomeStable: 'stable'
    };
  }

  /* 某一步是否已填完整（数字项允许默认值） */
  function stepDone(ans, no) {
    const step = QUESTIONS[no - 1];
    if (!step) return false;
    return step.items.every(it => {
      if (it.type === 'number') return ans[it.key] != null && ans[it.key] >= 0;
      return ans[it.key] !== null && ans[it.key] !== undefined && ans[it.key] !== '';
    });
  }

  function firstUnfinished(ans) {
    for (let i = 0; i < QUESTIONS.length; i++) if (!stepDone(ans, i + 1)) return i + 1;
    return 0;
  }

  /* ---------------- 策略变体：8 个家族 / 11 个变体 ---------------- */
  // slots 的权重合计必须为 10000bp；cls 决定风险归因
  // V1.2：变体表统一放在 data.js，这里只做引用，避免两份定义漂移
  const VARIANTS = window.DATA.VARIANTS;

  function variantOf(code) { return VARIANTS.find(v => v.code === code) || null; }

  function allocOf(v) {
    const m = {};
    v.slots.forEach(s => { m[s.cls] = (m[s.cls] || 0) + s.bp; });
    return m;
  }

  /* ---------------- 波动与回撤估算 ---------------- */
  function volOf(alloc) {
    const ks = Object.keys(alloc).filter(k => alloc[k] > 0);
    let sum = 0;
    ks.forEach(a => ks.forEach(b => {
      const wa = alloc[a] / 10000, wb = alloc[b] / 10000;
      sum += wa * wb * CLASS_VOL[a] * CLASS_VOL[b] * corr(a, b);
    }));
    return Math.sqrt(Math.max(0, sum));
  }

  // 极端回撤 ≈ 波动 × 系数，系数随权益占比抬升（尾部更肥）
  function ddOf(alloc, vol) {
    const equityBp = (alloc.STOCK || 0);
    const k = 2.05 + (equityBp / 10000) * 0.75;
    return Math.min(0.6, vol * k);
  }

  /* ---------------- 画像：把答案翻成风险预算 ---------------- */
  const DD_SCORE = { 5: 10, 10: 30, 15: 50, 20: 68, 30: 88 };
  const HOR_SCORE = { 1: 0, 3: 18, 5: 34, 7: 55, 10: 72, 15: 90 };
  const EXP_SCORE = { none: 0, lt1: 15, '1_3': 40, gt3: 70, cycle: 90 };
  const ACT_SCORE = { exit: 0, trim: 25, hold: 65, buy: 90 };
  const PROD_CAP = { deposit: 2, bond: 4, index: 4, theme: 5, lever: 5 };

  function profileOf(ans) {
    const a = Object.assign(emptyAnswers(), ans || {});
    const ddScore = DD_SCORE[a.maxDD] == null ? 40 : DD_SCORE[a.maxDD];
    const hoScore = HOR_SCORE[a.horizon] == null ? 20 : HOR_SCORE[a.horizon];
    const exScore = EXP_SCORE[a.expYears] == null ? 10 : EXP_SCORE[a.expYears];
    const acScore = ACT_SCORE[a.crashAction] == null ? 40 : ACT_SCORE[a.crashAction];

    const score = Math.round(ddScore * 0.42 + hoScore * 0.24 + exScore * 0.16 + acScore * 0.18);
    const targetVol = Math.round((0.045 + score / 100 * 0.115) * 1000) / 1000; // 4.5% ~ 16%

    let level = '中低';
    if (score < 18) level = '低';
    else if (score < 40) level = '中低';
    else if (score < 62) level = '中';
    else if (score < 82) level = '中高';
    else level = '高';

    const maxVolAllowed = Math.min(0.20, Math.max(0.03, (a.maxDD / 100) / 2.2));
    const horizonYears = a.horizon || 1;
    const minBuffer = a.bufferMonths == null ? 6 : a.bufferMonths;

    return {
      score, level, targetVol, maxVolAllowed, horizonYears,
      maxDD: a.maxDD || 10,
      bufferMonths: minBuffer,
      highDebt: a.highDebt || 'none',
      experienceCap: PROD_CAP[a.products] == null ? 2 : PROD_CAP[a.products],
      expYears: a.expYears || 'none',
      bigExpense: a.bigExpense === 'yes',
      incomeStable: a.incomeStable || 'stable',
      pref: {
        gold: a.goldPref, sat: a.satPref, income: a.incomePref, oversea: a.oversea
      },
      money: {
        init: Math.max(0, Math.round((+a.initMoney || 0) * 100)),
        monthly: Math.max(0, Math.round((+a.monthly || 0) * 100))
      },
      answers: a
    };
  }

  /* ---------------- 硬约束：这些条件下不给推荐 ---------------- */
  function blockerOf(p) {
    if (p.highDebt === 'high') {
      return {
        code: 'DEBT',
        title: '先还掉高息负债，再谈配置',
        body: '年化 8% 以上的负债是确定的负收益，任何组合的期望收益都盖不过它。这不是风险偏好问题，是算术问题。'
      };
    }
    if (p.bufferMonths < 3) {
      return {
        code: 'BUFFER',
        title: '安全垫还没补齐，现在不该开组合',
        body: '随时能动的钱不到 3 个月开支时，一次意外就会逼你在最差的时点卖出。先把钱放进货币基金补到 6 个月，再来。'
      };
    }
    if (p.horizonYears <= 1) {
      return {
        code: 'HORIZON',
        title: '一年内要用的钱，不适合任何股债组合',
        body: '这不是保守，是流动性事实：任意一年里权益资产都可能处在下跌途中。这笔钱放货币基金和短债，别做配置。'
      };
    }
    return null;
  }

  /* ---------------- 单策略评估 ---------------- */
  function evalVariant(v, p) {
    const alloc = allocOf(v);
    const vol = volOf(alloc);
    const dd = ddOf(alloc, vol);
    const reasons = [];
    const cautions = [];
    let score = 0;

    /* 风险匹配 40 */
    const gap = Math.abs(vol - p.targetVol) / p.targetVol;
    const riskPart = Math.max(0, Math.min(40, 40 - gap * 55));
    score += riskPart;
    if (riskPart > 32) reasons.push('组合波动约 ' + pct1(vol) + '，落在你风险预算（' + pct1(p.targetVol) + '）附近');
    else if (riskPart < 16) cautions.push('波动约 ' + pct1(vol) + '，和你填的预算（' + pct1(p.targetVol) + '）差得比较多');

    /* 回撤承受 25：估算回撤不能超过上限的 1.1 倍 */
    const ddOk = dd <= p.maxDD / 100 * 1.1;
    const ddPart = ddOk ? 25 : Math.max(0, 25 - (dd - p.maxDD / 100 * 1.1) * 220);
    score += ddPart;
    if (ddOk) reasons.push('极端情形估算回撤 ' + Math.round(dd * 100) + '%，在你说的 ' + p.maxDD + '% 以内');
    else cautions.push('极端情形估算回撤 ' + Math.round(dd * 100) + '%，超过你填的 ' + p.maxDD + '%');

    /* 期限 15 */
    const hOk = p.horizonYears + 0.5 >= v.holdYears;
    const hPart = hOk ? 15 : Math.max(0, 15 - (v.holdYears - p.horizonYears) * 4);
    score += hPart;
    if (!hOk) cautions.push('这套结构按 ' + v.holdYears + ' 年设计，你的期限只有 ' + p.horizonYears + ' 年');

    /* 复杂度和经验 10 */
    const cap = p.experienceCap;
    const cxPart = v.simplicity <= cap ? 10 : Math.max(0, 10 - (v.simplicity - cap) * 3);
    score += cxPart;
    if (v.simplicity <= cap) reasons.push('持仓 ' + v.slots.length + ' 项，维护成本在你的经验范围内');
    else cautions.push('需要同时盯 ' + v.slots.length + ' 个仓位，对新手偏重');

    /* 偏好 10（只做加分，不推翻约束） */
    let prefPart = 0;
    if (p.pref.gold === 'yes' && v.gold) prefPart += 3;
    if (p.pref.gold === 'no' && alloc.GOLD) prefPart -= 3;
    if (p.pref.sat === 'yes' && v.sat) prefPart += 3;
    if (p.pref.sat === 'no' && v.sat) prefPart -= 4;
    if (p.pref.income === 'yes' && v.income) prefPart += 3;
    if (p.pref.income === 'no' && v.income) prefPart -= 1;
    if (p.pref.oversea === 'yes' && v.oversea) prefPart += 1;
    prefPart = Math.max(-6, Math.min(10, prefPart));
    score += prefPart;
    if (v.sat && p.pref.sat === 'yes') reasons.push('按你的要求留了一块卫星仓，权重锁死在 20%');

    score = Math.max(0, Math.min(100, Math.round(score)));
    return { v, alloc, vol, dd, score, dotMax: dd, reasons, cautions };
  }

  function pct1(x) { return (x * 100).toFixed(1) + '%'; }

  /* ---------------- 为什么被排除 ---------------- */
  function excludeReason(v, p) {
    const alloc = allocOf(v);
    const vol = volOf(alloc);
    const dd = ddOf(alloc, vol);
    if (dd > p.maxDD / 100 * 1.35) {
      return '极端情形估算回撤 ' + Math.round(dd * 100) + '%，超出你填的 ' + p.maxDD + '% 太多';
    }
    if (p.horizonYears + 0.5 < v.holdYears) {
      return '需要至少 ' + v.holdYears + ' 年，你只有 ' + p.horizonYears + ' 年';
    }
    if (v.sat && (p.experienceCap < 4 || p.expYears === 'none')) {
      return '卫星仓需要行业基金经验，你的产品经验还不到这一档';
    }
    if (p.pref.gold === 'no' && alloc.GOLD) {
      return '你明确说不配黄金，这套结构里有黄金';
    }
    if (p.pref.sat === 'no' && v.sat) {
      return '你明确说不要卫星仓';
    }
    return null;
  }

  /* ---------------- 目标权重 -> 金额 ---------------- */
  function moneyPlan(cand, p) {
    const init = p.money.init;
    const monthly = p.money.monthly;
    let left = init;
    const rows = cand.v.slots.map((s, i) => {
      const last = i === cand.v.slots.length - 1;
      const amt = last ? left : Math.round(init * s.bp / 10000);
      left -= amt;
      return { key: s.key, name: s.name, cls: s.cls, bp: s.bp, fundCode: s.fundCode, init: amt, monthly: Math.round(monthly * s.bp / 10000) };
    });
    return {
      init, monthly, yearly: monthly * 12, rows,
      cashBuffer: Math.round(monthly * 3)
    };
  }

  /* ---------------- 主流程 ---------------- */
  function match(ans) {
    const p = profileOf(ans);
    const blocker = blockerOf(p);
    if (blocker) return { status: 'none', reason: blocker, profile: p, candidates: [], excluded: [] };

    const scored = [];
    const excluded = [];
    VARIANTS.forEach(v => {
      const why = excludeReason(v, p);
      if (why) { excluded.push({ code: v.code, name: v.name, why: why }); return; }
      scored.push(evalVariant(v, p));
    });

    // 排序：得分降序 -> 同分取估算回撤更低 -> 再按 code 字典序（保证结果确定）
    const sorted = scored.slice().sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (Math.abs(a.dd - b.dd) > 1e-6) return a.dd - b.dd;
      return a.v.code < b.v.code ? -1 : 1;
    });

    if (!sorted.length) {
      return {
        status: 'none', profile: p, candidates: [], excluded: excluded,
        reason: {
          code: 'NO_FIT',
          title: '按你填的条件，没有一套结构能同时满足',
          body: '你的回撤上限是 ' + p.maxDD + '%，但期限有 ' + p.horizonYears + ' 年。这两个条件放在一起，能选的东西要么太久、要么太抖。要么延长期限，要么把上限提到 10% 以上，否则就只做货币和短债。'
        }
      };
    }

    const list = sorted.map(c => {
      const cand = Object.assign({}, c);
      cand.money = moneyPlan(c, p);
      cand.rebalanceBp = c.vol < 0.09 ? 400 : 500;
      cand.rules = ruleSetFor(cand, p);
      return cand;
    });

    // 同家族（同一模板）只保留最高分变体，最多给 3 个候选
    const picked = [];
    const seenFam = {};
    list.forEach(c => {
      if (seenFam[c.v.tpl]) return;
      seenFam[c.v.tpl] = 1;
      if (picked.length < 3) picked.push(c);
    });

    return {
      status: 'ok', profile: p,
      candidates: picked,
      primary: picked[0],
      secondary: picked[1] || null,
      others: list.filter(c => picked.indexOf(c) < 0),
      ranked: list,
      excluded: excluded
    };
  }

  /* 规则清单：来自模板固定开关 + 参数 */
  function ruleSetFor(c, p) {
    const tpl = DATA.templateOf(c.v.tpl);
    const r = tpl.rules || {};
    const out = [];
    if (r.dca) out.push({ key: 'dca', name: '定期投入', detail: p.money.monthly > 0 ? '每月 ' + Math.round(p.money.monthly / 100) + ' 元' : '按季度投入' });
    out.push({ key: 'rebalance', name: '阈值再平衡', detail: '偏离目标 ' + (c.rebalanceBp / 100).toFixed(1) + ' 个百分点即调回' });
    if (r.drawdownBuy) out.push({ key: 'drawdown', name: '回撤加仓', detail: '四档弹药：10/20/30/40% 回撤分批买' });
    if (r.takeProfit) out.push({ key: 'profit', name: '分批止盈', detail: '涨 30/50/80% 各卖一部分剩余份额' });
    if (r.valuation) out.push({ key: 'valuation', name: '估值分位', detail: '分位低于 20% 加倍，高于 80% 暂停' });
    return out;
  }

  /* ---------------- 压力测试（静态情景估算，非预测） ---------------- */
  const SCENARIOS = [
    { key: 'equity30', name: 'A股单边下跌', note: '权益 -30%，债 +2%，金 +4%', shock: { STOCK: -0.30, BOND: 0.02, CASH: 0.005, GOLD: 0.04, REIT: -0.22 } },
    { key: 'both', name: '股债双杀', note: '权益 -26%，债 -8%，金 -6%', shock: { STOCK: -0.26, BOND: -0.08, CASH: 0.005, GOLD: -0.06, REIT: -0.20 } },
    { key: 'rate', name: '利率快速上行', note: '长久期债 -8%，权益 -12%', shock: { STOCK: -0.12, BOND: -0.08, CASH: 0.008, GOLD: -0.06, REIT: -0.14 } },
    { key: 'liq', name: '流动性枯竭（2015 式）', note: '权益 -35%，另类 -25%，金 -6%', shock: { STOCK: -0.35, BOND: 0.01, CASH: 0.004, GOLD: -0.06, REIT: -0.25 } },
    { key: 'infl', name: '通胀反弹', note: '权益 -14%，债 -6%，金 +8%', shock: { STOCK: -0.14, BOND: -0.06, CASH: 0.01, GOLD: 0.08, REIT: -0.10 } }
  ];

  function stressOf(alloc) {
    return SCENARIOS.map(s => {
      let r = 0;
      Object.keys(alloc).forEach(cls => { r += (alloc[cls] / 10000) * (s.shock[cls] || 0); });
      return { key: s.key, name: s.name, note: s.note, ret: r };
    });
  }

  function worstOf(alloc) {
    const list = stressOf(alloc);
    return list.reduce((a, b) => (b.ret < a.ret ? b : a), list[0]);
  }

  return {
    QUESTIONS, SCENARIOS, VARIANTS,
    allItems, emptyAnswers, stepDone, firstUnfinished,
    profileOf, variantOf, allocOf, volOf, ddOf, match,
    stressOf, worstOf
  };
})();