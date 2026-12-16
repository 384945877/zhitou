/* ===========================================================
   store.js —— localStorage 状态容器 + 演示数据播种
   金额一律为「分」（整数），权重为「基点」。
   =========================================================== */
window.STORE = (function () {

  const KEY = 'fundh5.state.v1';

  let state = null;

  function uid(p) {
    return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function today(offsetDays) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return ymd(d);
  }

  function ymd(d) {
    const p = n => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function parseDate(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(s, n) {
    const d = parseDate(s);
    d.setDate(d.getDate() + n);
    return ymd(d);
  }

  function daysBetween(a, b) {
    return Math.round((parseDate(b) - parseDate(a)) / 86400000);
  }

  function blank() {
    return {
      version: 1,
      profile: { name: '我', riskLevel: '中低' },
      budget: { monthly: 800000 },       // 每月可投入 8000 元
      plans: [],
      tasks: [],
      ledger: [],
      meta: { createdAt: today(), lastTick: today(), seeded: false },
      match: { answers: {}, result: null, savedAt: null },
      draft: null,
      lab: { years: 4, rebalanceBp: 500, code: '' }
    };
  }

  /* ---------------- 演示数据 ---------------- */
  function seed() {
    const s = blank();
    s.meta.seeded = true;

    /* 计划一：经典股债 60/40，已运行，权重漂移到 67/33 */
    const p1 = {
      id: 'p_demo_1',
      name: '稳稳的幸福',
      templateCode: 'STOCK_BOND',
      presetStockBp: 6000,
      status: 'ACTIVE',
      createdAt: today(-420),
      startDate: today(-420),
      targetAmount: 30000000,        // 30 万
      dcaAmount: 300000,             // 每月 3000 元
      dcaCycle: 'MONTHLY',
      nextDcaDate: today(-2),
      slots: DATA.slotsOf(DATA.templateOf('STOCK_BOND'), 6000),
      holdings: [],
      cash: 1200000,                 // 弹药 1.2 万
      peakValue: 0,
      note: '不再看盘，只在这三条规则触发时动手。',
      rules: {
        dca:          { enabled: true,  cycle: 'MONTHLY', amount: 300000 },
        rebalance:    { enabled: true,  thresholdBp: 500 },
        drawdownBuy:  { enabled: true,  used: [] },
        takeProfit:   { enabled: false, used: {} },
        valuation:    { enabled: false }
      }
    };

    const total1 = 21650000; // 当前市值 21.65 万
    const stockVal = Math.round(total1 * 0.673);
    const bondVal  = total1 - stockVal;
    p1.holdings = [
      { slotKey: 'STOCK', fundCode: '510300', shares: +(stockVal / MARKET.nav('510300')).toFixed(2), cost: Math.round(stockVal * 0.79) },
      { slotKey: 'BOND',  fundCode: '511260', shares: +(bondVal / MARKET.nav('511260')).toFixed(2),  cost: Math.round(bondVal * 0.96) }
    ];
    p1.peakValue = Math.round(total1 * 1.06);

    /* 计划二：红利现金流，小额定投，估值分位线 */
    const p2 = {
      id: 'p_demo_2',
      name: '每年发一次工资',
      templateCode: 'DIVIDEND_INCOME',
      presetStockBp: null,
      status: 'ACTIVE',
      createdAt: today(-180),
      startDate: today(-180),
      targetAmount: 20000000,
      dcaAmount: 200000,
      dcaCycle: 'MONTHLY',
      nextDcaDate: today(12),
      slots: DATA.slotsOf(DATA.templateOf('DIVIDEND_INCOME')),
      holdings: [],
      cash: 600000,
      peakValue: 0,
      note: '红利再投入，除非需要现金否则不卖。',
      rules: {
        dca:          { enabled: true,  cycle: 'MONTHLY', amount: 200000 },
        rebalance:    { enabled: true,  thresholdBp: 500 },
        drawdownBuy:  { enabled: true,  used: [] },
        takeProfit:   { enabled: false, used: {} },
        valuation:    { enabled: true }
      }
    };
    const t2 = 6850000;
    p2.holdings = [
      { slotKey: 'STOCK', fundCode: '515180', shares: +(t2 * 0.62 / MARKET.nav('515180')).toFixed(2), cost: Math.round(t2 * 0.62 * 0.88) },
      { slotKey: 'BOND',  fundCode: '000032', shares: +(t2 * 0.31 / MARKET.nav('000032')).toFixed(2), cost: Math.round(t2 * 0.31 * 0.98) },
      { slotKey: 'CASH',  fundCode: '511990', shares: +(t2 * 0.07 / MARKET.nav('511990')).toFixed(2), cost: Math.round(t2 * 0.07) }
    ];
    p2.peakValue = Math.round(t2 * 1.03);

    /* 计划三：草稿 */
    const p3 = {
      id: 'p_demo_3',
      name: '',
      templateCode: 'ALL_WEATHER',
      presetStockBp: null,
      status: 'DRAFT',
      createdAt: today(-1),
      startDate: today(1),
      targetAmount: 50000000,
      dcaAmount: 500000,
      dcaCycle: 'MONTHLY',
      nextDcaDate: today(1),
      slots: DATA.slotsOf(DATA.templateOf('ALL_WEATHER')),
      holdings: [],
      cash: 0,
      peakValue: 0,
      rules: {
        dca:          { enabled: true, cycle: 'MONTHLY', amount: 500000 },
        rebalance:    { enabled: true, thresholdBp: 500 },
        drawdownBuy:  { enabled: true, used: [] },
        takeProfit:   { enabled: false, used: {} },
        valuation:    { enabled: false }
      }
    };

    s.plans = [p1, p2, p3];

    /* 历史账本：过去 6 次定投 */
    const hist = [
      { d: -175, plan: p2, code: '515180', amt: 200000 },
      { d: -145, plan: p2, code: '515180', amt: 200000 },
      { d: -115, plan: p2, code: '515180', amt: 200000 },
      { d: -120, plan: p1, code: '510300', amt: 180000 },
      { d: -90,  plan: p1, code: '510300', amt: 180000 },
      { d: -60,  plan: p1, code: '510300', amt: 180000 }
    ];
    s.ledger = hist.map(h => ({
      id: uid('l'),
      ts: today(h.d),
      planId: h.plan.id,
      taskId: null,
      type: 'DCA',
      fundCode: h.code,
      side: 'BUY',
      amount: h.amt,
      note: '历史定投'
    }));

    /* 已执行任务样例 */
    s.tasks = [
      {
        id: 't_demo_done',
        planId: 'p_demo_1',
        type: 'REBALANCE',
        createdAt: today(-31),
        dueDate: today(-30),
        status: 'EXECUTED',
        executedAt: today(-29),
        amount: 412000,
        legs: [
          { fundCode: '510300', slotKey: 'STOCK', side: 'SELL', amount: 412000 },
          { fundCode: '511260', slotKey: 'BOND',  side: 'BUY',  amount: 412000 }
        ],
        note: '股票权重超出目标 5.2 个百分点，卖出股票买入债券',
        triggerKey: 'REBALANCE:p_demo_1:2025-W46'
      }
    ];

    return s;
  }

  /* ---------------- 读写 ---------------- */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.plans) {
          if (!p.match) p.match = { answers: {}, result: null, savedAt: null };
          if (!p.match.answers) p.match.answers = {};
          if (!p.lab) p.lab = { years: 4, rebalanceBp: 500, code: '' };
          if (p.draft === undefined) p.draft = null;
          state = p;
          return state;
        }
      }
    } catch (e) { console.warn('读取本地数据失败', e); }
    state = seed();
    save();
    return state;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn('保存失败', e); }
  }

  function reset() {
    state = seed();
    save();
    return state;
  }

  function clearAll() {
    state = blank();
    save();
    return state;
  }

  /* ---------------- 便捷访问 ---------------- */
  function get() { return state || load(); }

  function set(patch) {
    Object.assign(get(), patch);
    save();
    return state;
  }

  function update(fn) {
    fn(get());
    save();
    return state;
  }

  function plan(id) { return get().plans.find(p => p.id === id) || null; }

  function activePlans() { return get().plans.filter(p => p.status === 'ACTIVE'); }

  function upsertPlan(p) {
    const s = get();
    const i = s.plans.findIndex(x => x.id === p.id);
    if (i >= 0) s.plans[i] = p; else s.plans.push(p);
    save();
    return p;
  }

  function removePlan(id) {
    const s = get();
    s.plans = s.plans.filter(p => p.id !== id);
    s.tasks = s.tasks.filter(t => t.planId !== id);
    save();
  }

  function task(id) { return get().tasks.find(t => t.id === id) || null; }

  function upsertTask(t) {
    const s = get();
    const i = s.tasks.findIndex(x => x.id === t.id);
    if (i >= 0) s.tasks[i] = t; else s.tasks.push(t);
    save();
    return t;
  }

  function newTask(obj) {
    const t = Object.assign({
      id: uid('t'), createdAt: today(), status: 'PENDING', legs: [], amount: 0, note: ''
    }, obj);
    get().tasks.push(t);
    save();
    return t;
  }

  function addLedger(entry) {
    const e = Object.assign({ id: uid('l'), ts: today(), type: 'DCA', side: 'BUY' }, entry);
    get().ledger.push(e);
    save();
    return e;
  }

  function ledgerOf(planId) {
    return get().ledger.filter(l => l.planId === planId);
  }

  function tasksOf(planId) {
    return get().tasks.filter(t => t.planId === planId);
  }

  function openTasks() {
    return get().tasks.filter(t => t.status === 'PENDING' || t.status === 'BLOCKED' || t.status === 'PARTIAL');
  }

  function newPlan(obj) {
    const p = Object.assign({
      id: uid('p'), status: 'DRAFT', createdAt: today(), startDate: today(),
      tplVersion: DATA.TPL_VERSION,
      holdings: [], cash: 0, peakValue: 0, rules: {
        dca: { enabled: false, cycle: 'MONTHLY', amount: 0 },
        rebalance: { enabled: true, thresholdBp: 500 },
        drawdownBuy: { enabled: true, used: [] },
        takeProfit: { enabled: false, used: {} },
        valuation: { enabled: false }
      }
    }, obj);
    get().plans.push(p);
    save();
    return p;
  }

  /* ---------------- V1.1 问卷 / 草稿 / 实验室 ---------------- */
  function getMatch() {
    const s = get();
    if (!s.match) s.match = { answers: {}, result: null, savedAt: null };
    return s.match;
  }

  // 只存轻量摘要，完整匹配结果由 MATCH.match() 依据答案重算，避免数据漂移
  // 候选结构为 { v: { code } }，统一取 code 作为比对基准
  function candCode(c) {
    if (!c) return null;
    if (c.v && c.v.code) return c.v.code;
    if (c.code) return c.code;
    return c.key || null;
  }

  function saveMatch(answers, result) {
    const m = getMatch();
    m.answers = Object.assign({}, answers || {});
    if (result) {
      const lead = result.primary || result.secondary || null;
      m.result = {
        status: result.status,
        level: result.profile ? result.profile.level : null,
        score: result.profile ? result.profile.score : null,
        primaryCode: candCode(result.primary),
        secondaryCode: candCode(result.secondary),
        leadCode: candCode(lead),
        excludedCount: (result.excluded || []).length,
        reasonCode: result.reason ? result.reason.code : null
      };
    } else {
      m.result = null;
    }
    m.savedAt = today();
    save();
    return m;
  }

  function clearMatch() {
    const s = get();
    s.match = { answers: {}, result: null, savedAt: null };
    save();
    return s.match;
  }

  function getDraft() { return get().draft || null; }

  function setDraft(d) {
    const s = get();
    s.draft = d;
    save();
    return s.draft;
  }

  function getLab() {
    const s = get();
    if (!s.lab) s.lab = { years: 4, rebalanceBp: 500, code: '' };
    return s.lab;
  }

  function setLab(patch) {
    const s = get();
    s.lab = Object.assign(getLab(), patch || {});
    save();
    return s.lab;
  }

  return {
    load, save, reset, clearAll, get, set, update,
    plan, activePlans, upsertPlan, removePlan, newPlan,
    task, upsertTask, newTask, tasksOf, openTasks,
    addLedger, ledgerOf,
    getMatch, saveMatch, clearMatch, getDraft, setDraft, getLab, setLab,
    uid, today, ymd, parseDate, addDays, daysBetween
  };
})();