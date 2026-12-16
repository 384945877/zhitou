/* ===========================================================
   pages/create.js —— 创建计划（5 步）
   模板确认 → 预设/权重（只读） → 名称与资金节奏 → 规则开关 → 摘要确认
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const STEP_NAMES = ['选模板', '看权重', '定金额', '开规则', '确认'];

  let cur = null;

  /* 变体 code（如 SB20 / GOLDEN_BUTTERFLY）也认：映射到模板 + 参数档位 */
  function fresh(code) {
    let tplCode = code || 'STOCK_BOND';
    let preset = null;
    const v = window.MATCH && MATCH.variantOf ? MATCH.variantOf(code) : null;
    if (v) { tplCode = v.tpl; preset = v.preset; }
    const tpl = DATA.templateOf(tplCode);
    return {
      step: 1,
      code: tpl.code,
      presetStockBp: preset != null ? preset : (tpl.defaultPreset == null ? null : tpl.defaultPreset),
      name: (v && v.name) || '',
      dcaYuan: '3000',
      cycle: 'MONTHLY',
      initYuan: '30000',
      rules: {
        dca: true,
        rebalance: true,
        drawdownBuy: true,
        takeProfit: !!(tpl.rules || {}).takeProfit,
        valuation: !!(tpl.rules || {}).valuation
      }
    };
  }

  function tpl() { return DATA.templateOf(cur.code); }
  function slots() { return DATA.slotsOf(tpl(), cur.presetStockBp); }

 function fenOf(str, fallback) {
    const n = parseFloat(String(str || '').replace(/[,，\s]/g, ''));
    if (!isFinite(n) || n < 0) return fallback;
    return Math.round(n * 100);
  }

  /* ---------------- 各步 UI ---------------- */

  function stepBar() {
    return `<div class="steps">${STEP_NAMES.map((n, i) =>
      `<i class="${i + 1 < cur.step ? 'done' : i + 1 === cur.step ? 'on cur' : ''}">${i + 1}</i>`
    ).join('')}</div>
    <div class="step-lab">第 ${cur.step} 步 · ${STEP_NAMES[cur.step - 1]}</div>`;
  }

  function step1() {
    return `<div class="page-title">先选一个模板</div>
      <div class="page-sub">权重是模板自带的，不能自己改。你能决定的只有投入多少、什么时候投。</div>
      ${DATA.TEMPLATES.map(t => {
        const on = t.code === cur.code;
        const list = DATA.slotsOf(t, t.defaultPreset);
        const alloc = list.map(s =>
          `<span class="chip mini plain">${UI.esc(s.name)} ${(s.bp / 100).toFixed(0)}%</span>`).join('');
        return `<button class="tmpl-opt ${on ? 'on' : ''}" data-act="pick" data-val="${t.code}">
          <span class="dot-mark" style="background:${UI.clsColor((list[0] || {}).cls || 'STOCK')}"></span>
          <div>
            <div class="card-title sm">${UI.esc(t.name)}</div>
            <div class="card-meta">${UI.esc(t.en)}</div>
            <div class="chips" style="margin-top:8px">${alloc}</div>
          </div>
        </button>`;
      }).join('')}`;
  }

  function step2() {
    const t = tpl();
    const list = slots();
    const total = list.reduce((a, s) => a + s.bp, 0) || 1;
    const presets = t.presets
      ? `<div class="seg" style="margin-bottom:14px">${t.presets.map(p =>
          `<button class="${cur.presetStockBp === p.stock ? 'on' : ''}" data-act="preset" data-val="${p.stock}">${UI.esc(p.label)}</button>`
        ).join('')}</div>`
      : '';
    const rows = list.map(s => {
      const w = s.bp / total * 100;
      const f = DATA.fundByCode(ENGINE.fundFor({ code: t.code, slots: list }, s.key));
      return `<div class="slot">
        <div class="slot-top">
          <span class="slot-dot" style="background:${UI.clsColor(s.cls)}"></span>
          <span class="slot-name">${UI.esc(s.name)}</span>
          <span class="slot-w">${w.toFixed(0)}%</span>
        </div>
        <div class="bar"><i style="width:${Math.max(2, w)}%;background:${UI.clsColor(s.cls)}"></i></div>
        <div class="slot-nums">
          <span class="slot-fund">${UI.esc(f ? f.name : '—')} · 目标 ${UI.pct(s.bp, 0)}</span>
        </div>
      </div>`;
    }).join('');

    return `<div class="page-title">${UI.esc(t.name)} 的权重</div>
      <div class="page-sub">${UI.esc(t.tagline)}</div>
      ${presets}
      <div class="card">${rows}</div>
      <div class="notice teal" style="margin-top:12px">
        <b>为什么不能自己改权重</b>
        ${UI.esc(t.rationale || '')}
      </div>
      <div class="card tight" style="margin-top:12px">
        <div class="card-meta">这个模板不适合</div>
        <div class="card-sub" style="margin:4px 0 0">${UI.esc(t.unsuitable || '—')}</div>
      </div>`;
  }

  function step3() {
    const cycles = DATA.RULES.DCA.options;
    const t = tpl();
    return `<div class="page-title">起个名字，定个节奏</div>
      <div class="page-sub">名字是给自己看的。以后想卖的时候，先看到这句话。</div>

      <div class="field">
        <div class="lab">计划名称</div>
        <input class="input" data-f="name" maxlength="16" placeholder="例如：稳稳的幸福"
          value="${UI.esc(cur.name)}" />
        <div class="hint">最多 16 个字</div>
      </div>

      <div class="field">
        <div class="lab">每次定投金额</div>
        <div class="input-wrap">
          <input class="input" data-f="dca" inputmode="decimal" value="${UI.esc(cur.dcaYuan)}" />
          <span class="unit">元</span>
        </div>
        <div class="seg" style="margin-top:10px">${cycles.map(c =>
          `<button class="${cur.cycle === c.key ? 'on' : ''}" data-act="cycle" data-val="${c.key}">${UI.esc(c.label)}</button>`
        ).join('')}</div>
        <div class="hint">按 ${UI.esc((cycles.find(c => c.key === cur.cycle) || cycles[1]).label)} 从计划现金里扣，不会自动从银行卡扣</div>
      </div>

      <div class="field">
        <div class="lab">首笔建仓资金</div>
        <div class="input-wrap">
          <input class="input" data-f="init" inputmode="decimal" value="${UI.esc(cur.initYuan)}" />
          <span class="unit">元</span>
        </div>
        <div class="hint">按上一步的比例一次性买入，${UI.esc(t.name)} 里的现金部分会留作弹药</div>
      </div>

      <div class="notice warn">
        <b>这一步之后就不能改比例了</b>
        金额和周期随时可调，模板比例不可改。想换比例只能新建一个计划。
      </div>`;
  }

  function ruleRow(key, name, desc, locked, on) {
    return `<div class="rule-row ${locked ? 'locked' : ''}">
      <div class="rp">
        <div class="rt">${UI.esc(name)}${locked ? '<span class="chip mini ghost" style="margin-left:6px">固定</span>' : ''}</div>
        <div class="rd">${UI.esc(desc)}</div>
      </div>
      <button class="switch ${on ? 'on' : ''} ${locked ? 'dis' : ''}"
        data-act="${locked ? 'noop' : 'rule'}" data-val="${key}" aria-label="${UI.esc(name)}"></button>
    </div>`;
  }

  function step4() {
    const R = DATA.RULES;
    const t = tpl();
    const has = t.rules || {};
    return `<div class="page-title">哪些规则替你出手</div>
      <div class="page-sub">每一条只做一件事。开着不动，比事后判断有用。</div>

      <div class="card">
        ${ruleRow('dca', R.DCA.name, '按固定周期买入固定金额，把择时交给日历', false, cur.rules.dca)}
        ${ruleRow('rebalance', R.REBALANCE.name, R.REBALANCE.desc, true, cur.rules.rebalance)}
        ${ruleRow('drawdownBuy', R.DRAWDOWN_BUY.name, '回撤 10/20/30/40% 各动用 10/25/40/25% 弹药', false, cur.rules.drawdownBuy)}
        ${ruleRow('takeProfit', R.TAKE_PROFIT.name, '单腿涨 30/50/80% 分别卖出该腿 20/30/50% 的剩余份额', !has.takeProfit, cur.rules.takeProfit)}
        ${ruleRow('valuation', R.VALUATION.name, '分位低于 20% 追加买入，高于 80% 减股票腿 10%', false, cur.rules.valuation)}
      </div>

      <div class="notice">
        <b>再平衡的阈值锁定在 5 个百分点</b>
        任意一腿偏离目标超过 5pp 就调回目标，不设时间表。改了阈值，这个工具就变成择时工具了。
      </div>`;
  }

  function step5() {
    const t = tpl();
    const list = slots();
    const total = list.reduce((a, s) => a + s.bp, 0) || 1;
    const init = fenOf(cur.initYuan, 0);
    const cashBp = list.filter(s => s.cls === 'CASH').reduce((a, s) => a + s.bp, 0);
    const invest = Math.round(init * (1 - cashBp / 10000));
    const k = Object.keys(cur.rules).filter(x => cur.rules[x]);
    const ruleNames = { dca: '定投', rebalance: '再平衡', drawdownBuy: '回撤加仓', takeProfit: '止盈', valuation: '估值分位' };
    return `<div class="page-title">最后看一遍</div>
      <div class="page-sub">创建后计划进入运行中，规则从今天开始计算。</div>

      <div class="card">
        <div class="card-title">${UI.esc(cur.name || t.name)}</div>
        <div class="card-meta">${UI.esc(t.name)}${t.tagline ? ' · ' + UI.esc(t.tagline) : ''}</div>
        <div class="divider"></div>
        <div class="rows">
          <div class="row"><span class="k">首笔建仓</span><span class="v">${UI.yuan(init)}<small>元</small></span></div>
          <div class="row"><span class="k">其中立即买入</span><span class="v">${UI.yuan(invest)}<small>元</small></span></div>
          <div class="row"><span class="k">留作弹药现金</span><span class="v">${UI.yuan(init - invest)}<small>元</small></span></div>
          <div class="row"><span class="k">定投节奏</span><span class="v">${UI.yuan(fenOf(cur.dcaYuan, 0))}<small>元/${UI.esc((DATA.RULES.DCA.options.find(c => c.key === cur.cycle) || {}).label || '月')}</small></span></div>
          <div class="row"><span class="k">开启规则</span><span class="v">${k.length}<small>条</small></span></div>
        </div>
        <div class="divider"></div>
        <div class="chips">${k.map(x => `<span class="chip ghost mini">${ruleNames[x] || x}</span>`).join('')}</div>
      </div>

      <div class="card tight" style="margin-top:12px">
        <div class="card-meta">目标权重</div>
        <div class="rows" style="margin-top:4px">
          ${list.map(s => `<div class="row"><span class="k">${UI.esc(s.name)}</span>
            <span class="v">${(s.bp / total * 100).toFixed(0)}<small>%</small></span></div>`).join('')}
        </div>
      </div>

      <div class="notice teal" style="margin-top:12px">
        <b>创建后会发生什么</b>
        立即按目标权重记一笔建仓账；${cur.rules.dca ? '下一次定投日期设为 ' + UI.dateFull(ENGINE.advance(STORE.today(), cur.cycle)) + '；' : '定投已关闭；'}之后每次触发都生成一条待执行任务，需要你确认才会记账。
      </div>`;
  }

  /* 从匹配/实验室进来：带着结构直接跳到权重页，金额沿用测评里的收入与负债 */
  let prefillKey = '';

  function applyPrefill(arg, query) {
    const from = (query && query.from) || '';
    if (!from) return;
    const key = from + ':' + (arg || '');
    if (prefillKey === key && cur) return;
    prefillKey = key;
    const next = fresh(arg);
    /* 库里只存答案摘要，完整结果要重算一遍才拿得到金额 */
    let money = null;
    const answers = (window.STORE && STORE.getMatch) ? STORE.getMatch().answers : null;
    if (answers && Object.keys(answers).length && window.MATCH && MATCH.match) {
      const res = MATCH.match(answers);
      const hit = (res.candidates || []).filter(c => c.v.code === next.code)[0];
      money = (hit && hit.money) || (res.profile && res.profile.money) || null;
    }
    if (money) {
      if (money.init > 0) next.initYuan = String(Math.round(money.init / 100));
      if (money.monthly > 0) next.dcaYuan = String(Math.round(money.monthly / 100));
    }
    next.step = 2;
    next.backTo = 'create/' + next.code;
    cur = next;
  }

  /* 从组合详情进来：结构已经在详情页看过，直接跳到「定金额」 */
  function applyFromDetail(arg) {
    const key = 'detail:' + (arg || '');
    if (prefillKey === key && cur) return;
    prefillKey = key;
    const next = fresh(arg);
    next.step = 3;
    next.backTo = 'detail/' + (arg || '');
    cur = next;
  }

  /* ---------------- 渲染 ---------------- */
  UI.register('create', function (arg, query) {
    const from = (query && query.from) || '';
    if (from === 'detail') applyFromDetail(arg);
    else if (from) applyPrefill(arg, query);
    else {
      prefillKey = '';
      if (!cur || (arg && arg !== cur.code)) cur = fresh(arg);
    }
    const body = [step1, step2, step3, step4, step5][cur.step - 1]();
    const last = cur.step === 5;
    const back = cur.step === 1 ? 'library' : (cur.backTo || 'create/' + cur.code);
    return `
      ${UI.topbar('新建计划', { go: back, label: '返回', ico: '‹' }, null)}
      ${stepBar()}
      ${body}
      <div class="btn-row">
        ${cur.step > 1 ? `<button class="btn ghost" data-act="prev">上一步</button>` : ''}
        <button class="btn ${last ? 'gold' : ''}" data-act="${last ? 'create' : 'next'}">${last ? '创建计划' : '下一步'}</button>
      </div>
      <div style="height:24px"></div>`;
  });

  /* ---------------- 交互 ---------------- */
  function readFields(el) {
    const root = el || document;
    const g = k => {
      const n = root.querySelector('[data-f="' + k + '"]');
      return n ? n.value : null;
    };
    const name = g('name'); if (name != null) cur.name = name.trim();
    const dca = g('dca'); if (dca != null) cur.dcaYuan = dca;
    const init = g('init'); if (init != null) cur.initYuan = init;
  }

  function buildPlan() {
    const t = tpl();
    const list = slots();
    const init = fenOf(cur.initYuan, 0);
    const dca = fenOf(cur.dcaYuan, 0);
    const id = STORE.uid('p');
    const plan = STORE.newPlan({
      id: id,
      name: cur.name || t.name,
      templateCode: t.code,
      presetStockBp: cur.presetStockBp,
      status: 'ACTIVE',
      startDate: STORE.today(),
      slots: list,
      targetAmount: init,
      dcaAmount: dca,
      dcaCycle: cur.cycle,
      nextDcaDate: cur.rules.dca ? ENGINE.advance(STORE.today(), cur.cycle) : null,
      cash: 0,
      peakValue: 0,
      holdings: [],
      note: '',
      rules: {
        dca: { enabled: !!cur.rules.dca, cycle: cur.cycle, amount: dca },
        rebalance: { enabled: !!cur.rules.rebalance, thresholdBp: 500 },
        drawdownBuy: { enabled: !!cur.rules.drawdownBuy, used: [] },
        takeProfit: { enabled: !!cur.rules.takeProfit, used: {} },
        valuation: { enabled: !!cur.rules.valuation }
      }
    });

    /* 按目标权重立即建仓，现金槽位留作弹药 */
    let left = init;
    list.forEach((s, i) => {
      const isLast = i === list.length - 1;
      const part = isLast ? left : Math.round(init * s.bp / 10000);
      left -= part;
      if (part <= 0) return;
      if (s.cls === 'CASH') { plan.cash = (plan.cash || 0) + part; return; }
      const code = ENGINE.fundFor(plan, s.key);
      if (!code) { plan.cash = (plan.cash || 0) + part; return; }
      const px = MARKET.nav(code) || 1;
      plan.holdings.push({
        slotKey: s.key, fundCode: code,
        shares: +(part / px).toFixed(2), cost: part
      });
      STORE.addLedger({
        planId: id, taskId: null, type: 'INIT',
        fundCode: code, side: 'BUY', amount: part, nav: px, note: '首笔建仓'
      });
    });
    if (left > 0) plan.cash = (plan.cash || 0) + left;

    plan.peakValue = ENGINE.valuation(plan).total;
    STORE.upsertPlan(plan);
    ENGINE.tick();
    cur = null;
    return plan;
  }

  window.PAGE_ACTIONS.create = {
    pick: function (v) {
      cur.code = v;
      const t = DATA.templateOf(v);
      cur.presetStockBp = t.defaultPreset == null ? null : t.defaultPreset;
      cur.rules.takeProfit = !!(t.rules || {}).takeProfit;
      cur.rules.valuation = !!(t.rules || {}).valuation;
      cur.step = 2;
      if (!cur.name) cur.name = '';
      UI.render();
    },
    preset: function (v) {
      cur.presetStockBp = parseInt(v, 10);
      UI.render();
    },
    cycle: function (v) {
      readFields();
      cur.cycle = v;
      UI.render();
    },
    rule: function (v) {
      readFields();
      if (cur.rules[v]) {
        /* 至少留一条规则 */
        const on = Object.keys(cur.rules).filter(k => cur.rules[k]);
        if (on.length <= 1) { UI.toast('至少保留一条规则'); return; }
      }
      cur.rules[v] = !cur.rules[v];
      UI.render();
    },
    noop: function () {
      UI.toast('这条规则由模板锁定，不能关闭');
    },
    prev: function () {
      readFields();
      if (cur.step > 1) cur.step--;
      UI.render();
    },
    next: function () {
      readFields();
      if (cur.step === 3) {
        if (fenOf(cur.dcaYuan, -1) < 0) { UI.toast('定投金额填个数字'); return; }
        if (fenOf(cur.initYuan, -1) < 0) { UI.toast('首笔资金填个数字'); return; }
      }
      if (cur.step < 5) cur.step++;
      UI.render();
    },
    create: function () {
      readFields();
      const plan = buildPlan();
      UI.toast('计划已创建，规则开始运行');
      UI.go('plan/' + plan.id, true);
    }
  };
})();