/* ===========================================================
   pages/plan.js —— 计划详情
   仓位偏离 / 规则开关 / 补充弹药 / 定投设置 / 删除计划
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const CYCLE = { WEEKLY: '每周', MONTHLY: '每月', QUARTERLY: '每季度' };
  const TYPE = { INIT: '首笔建仓', DCA: '定投', REBALANCE: '再平衡', DRAWDOWN_BUY: '回撤加仓', TAKE_PROFIT: '止盈', VALUATION: '估值分位', CASH_IN: '补充弹药' };

  function cycleLabel(c) { return CYCLE[c] || '每月'; }

  function closeSheet() {
    const m = document.querySelector("#sheet-root .sheet-mask");
    if (m) m.click();
  }

  function hero(p, v) {
    const draft = p.status === 'DRAFT';
    const up = v.pnl >= 0;
    return `<div class="acct-hero">
      <div class="eyebrow">${UI.esc(DATA.templateOf(p.templateCode).name)} · ${draft ? '草稿，还没启动' : '运行中'}</div>
      <div class="name">${UI.esc(p.name)}</div>
      <div class="total">${UI.yuan(v.total)}<small>元</small></div>
      <div class="delta">${up ? '▲' : '▼'} ${UI.signed(v.pnl)} 元 · ${UI.pct(Math.abs(v.pnlBp))}</div>
      <div class="foot">
        <div>成本<b>${UI.wan(v.costTotal)}</b></div>
        <div>可动现金<b>${UI.wan(v.cash)}</b></div>
        <div>最大偏离<b>${UI.pct(v.maxDriftBp, 1)}</b></div>
      </div>
    </div>`;
  }

  function slotsCard(p, v) {
    const max = Math.max(1, ...v.legs.map(l => Math.max(l.actualBp, l.targetBp)));
    return `<div class="card">${v.legs.map(l => {
      const drift = l.actualBp - l.targetBp;
      const abs = Math.abs(drift);
      const fund = ENGINE.fundFor(p, l.key);
      const f = fund ? DATA.fundByCode(fund) : null;
      return `<div class="slot" style="--t:${UI.clsColor(l.cls)};--ti:${UI.clsColor(l.cls)}">
        <div class="slot-top">
          <span class="slot-dot"></span>
          <span class="slot-name">${UI.esc(l.name)}</span>
          <span class="slot-w">${UI.yuan(l.value, 0)}</span>
        </div>
        <div class="slot-fund">
          <span>${f ? UI.esc(f.name) + ' ' + UI.esc(fund) : '未配置基金'}</span>
          <span>·</span>
          <span>目标 ${UI.pct(l.targetBp, 0)}</span>
          <span>实际 ${UI.pct(l.actualBp, 1)}</span>
        </div>
        <div class="bar"><i style="width:${Math.min(100, l.actualBp / max * 100).toFixed(1)}%"></i></div>
        <div class="slot-nums">
          <span>偏离 <b>${abs < 50 ? '贴合' : (drift > 0 ? '超配 ' : '低配 ') + UI.pct(abs, 1)}</b></span>
          <span>盈亏 <b>${UI.signed(l.pnl)}</b></span>
          <span>收益 <b>${UI.pct(l.pnlBp, 1)}</b></span>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function ruleRows(p) {
    const R = p.rules || {};
    const d = R.dca || {};
    const dd = R.drawdownBuy || {};
    const tp = R.takeProfit || {};
    const rows = [
      {
        key: 'dca', on: !!d.enabled, lock: false,
        t: '定投', d: d.enabled
          ? `${UI.yuan(d.amount || p.dcaAmount || 0)} 元 · ${cycleLabel(p.dcaCycle)} · ${p.nextDcaDate ? '下次 ' + UI.dateCN(p.nextDcaDate) : '待排期'}`
          : '已关闭，不再生成新的扣款任务'
      },
      {
        key: 'rebalance', on: !!((R.rebalance || {}).enabled), lock: true,
        t: '再平衡', d: '偏离目标 5 个百分点自动调回 · 阈值锁定'
      },
      {
        key: 'drawdownBuy', on: !!dd.enabled, lock: false,
        t: '回撤加仓', d: `10/20/30/40% 四档，按弹药 10/25/40/25% 投入 · 已用 ${(dd.used || []).length}/4 档`
      },
      {
        key: 'takeProfit', on: !!tp.enabled, lock: false,
        t: '止盈', d: '单腿收益到 30/50/80% 分批卖出 20/30/50%'
      },
      {
        key: 'valuation', on: !!((R.valuation || {}).enabled), lock: false,
        t: '估值分位', d: '分位低于 20% 追加买入，高于 80% 减股票腿 10%'
      }
    ];
    return `<div class="card">${rows.map(r => `
      <button class="rule-row ${r.lock ? 'locked' : ''}" data-act="toggle" data-val="${r.key}">
        <div class="rp">
          <div class="rt">${r.t}</div>
          <div class="rd">${r.d}</div>
        </div>
        <span class="switch ${r.on ? 'on' : ''}"></span>
      </button>`).join('')}</div>`;
  }

  function ledgerCard(p) {
    const list = STORE.ledgerOf(p.id).slice(-4).reverse();
    if (!list.length) {
      return `<div class="card tight"><div class="card-sub" style="margin:0">还没有账本记录。执行一条任务后，这里会开始有流水。</div></div>`;
    }
    return `<div class="card tight">
      <div class="rows" style="margin:0">
        ${list.map(l => `<div class="row">
          <span class="k">${UI.dateCN(l.ts)} · ${UI.esc(TYPE[l.type] || l.type)}${l.side === 'SELL' ? ' 卖出' : ''}</span>
       <span class="v">${UI.yuan(l.amount)}<small>元</small></span>
        </div>`).join('')}
      </div>
      <button class="btn ghost sm" style="margin-top:10px" data-go="me">全部流水</button>
    </div>`;
  }

  UI.register('plan', function (id) {
    const p = STORE.plan(id);
    if (!p) return `${UI.topbar('计划', { go: 'library', label: '返回', ico: '‹' })}
      <div class="empty"><span class="ico">▤</span>这个计划不在了<br>可能是数据被重置过</div>`;

    const v = ENGINE.valuation(p);
    const draft = p.status === 'DRAFT';
    const open = STORE.tasksOf(p.id).filter(t => ['PENDING', 'BLOCKED', 'PARTIAL'].indexOf(t.status) >= 0);
    const trigger = v.maxDriftBp >= 500;

    return `
      ${UI.topbar(p.name, { go: 'library', label: '返回', ico: '‹' }, { act: 'menu', label: '更多', ico: '⋯' })}
      ${hero(p, v)}

      <div class="notice ${trigger ? 'warn' : 'teal'}">
        <b>${trigger ? '偏离已经超过阈值' : '仓位还在目标附近'}</b>
        ${trigger
          ? `最大偏离 ${UI.pct(v.maxDriftBp, 1)}，再平衡规则会生成一条调整任务。偏离不处理也是一种处理，别自己动手调。`
          : `最大偏离 ${UI.pct(v.maxDriftBp, 1)}，没到 5 个百分点。这个区间什么都不用做。`}
      </div>

      ${open.length ? `<button class="btn line" style="margin-top:12px" data-go="tasks">${open.length} 条待处理任务等着确认</button>` : ''}

      ${UI.sectionHead('◔', '仓位与目标', '按目标权重盯偏离')}
      ${slotsCard(p, v)}

      ${UI.sectionHead('◎', '规则', draft ? '启动后生效' : '点一下开关')}
      ${ruleRows(p)}

      ${UI.sectionHead('▦', '最近账本', '本地记录')}
      ${ledgerCard(p)}

      <div class="btn-row">
        ${draft
          ? `<button class="btn ghost" data-act="del">删除草稿</button><button class="btn gold" data-act="start">启动计划</button>`
          : `<button class="btn ghost" data-act="menu">计划操作</button><button class="btn line" data-act="cash">补充弹药</button>`}
      </div>
      <div class="tiny" style="margin:12px 4px 28px">
        建仓后权重不能改，这是这个工具的底线。想让规则停下来，把上面的开关关掉就行，已有的仓位不受影响。
      </div>`;
  });

  /* ---------------- 弹层 ---------------- */

  function menus() {
    const p = STORE.plan(location.hash.replace(/^#\/?/, '').split('/')[1]);
    if (!p) return null;
    return p;
  }

  function openMenu(p) {
    const draft = p.status === 'DRAFT';
    UI.sheet({
     title: '计划操作',
      sub: p.name,
      actions: false,
      body: () => `<div class="rows">
        ${draft ? '' : `<button class="row" data-act="cash"><span class="k">补充弹药</span><span class="arrow">›</span></button>`}
        ${draft ? '' : `<button class="row" data-act="dca"><span class="k">改定投金额与周期</span><span class="arrow">›</span></button>`}
        <button class="row" data-act="del"><span class="k">删除这个计划</span><span class="arrow">›</span></button>
      </div>
      <div class="hint">删除会连同这个计划的账本一起消失，已执行的记录无法恢复。</div>`
    });
  }

  function openCash(p) {
    UI.sheet({
      title: '补充弹药',
      sub: '加进计划的现金不会自动买入，只在任务执行时使用',
      body: () => `<div class="field">
        <div class="lab">追加现金</div>
        <div class="input-wrap"><input class="input" type="number" min="0" step="100" value="5000" data-f="cash"><span class="unit">元</span></div>
      </div>
      <div class="hint">当前可用 ${UI.yuan(p.cash || 0)} 元。回撤加仓和低估加投都要花这笔钱。</div>`,
      confirmText: '确认追加',
      onConfirm: function (el) {
        const n = parseFloat((el.querySelector('[data-f="cash"]') || {}).value);
        if (!isFinite(n) || n <= 0) { UI.toast('填个大于 0 的金额'); return true; }
        const fen = Math.round(n * 100);
        p.cash = (p.cash || 0) + fen;
        STORE.upsertPlan(p);
        STORE.addLedger({ planId: p.id, taskId: null, type: 'CASH_IN', fundCode: null, side: 'BUY', amount: fen, nav: null, note: '补充弹药' });
        UI.toast('已追加 ' + UI.yuan(fen) + ' 元');
        UI.render();
        return false;
      }
    });
  }

  function openDca(p) {
    const d = p.rules.dca || {};
    UI.sheet({
      title: '定投设置',
      sub: '金额按目标权重自动分摊，周期只影响触发频率',
      body: () => `<div class="field">
        <div class="lab">每次投入</div>
        <div class="input-wrap"><input class="input" type="number" min="0" step="100" value="${Math.round((d.amount || p.dcaAmount || 0) / 100)}" data-f="dca"><span class="unit">元</span></div>
      </div>
      <div class="field">
        <div class="lab">周期</div>
        <div class="seg">
     ${Object.keys(CYCLE).map(c => `<button class="${p.dcaCycle === c ? 'on' : ''}" data-act="setcycle" data-val="${c}">${CYCLE[c]}</button>`).join('')}
        </div>
      </div>
      <div class="hint">下次扣款日按保存时间重新计算，已经等待的任务不会消失。</div>`,
      confirmText: '保存',
      onConfirm: function (el) {
        const n = parseFloat((el.querySelector('[data-f="dca"]') || {}).value);
        if (!isFinite(n) || n < 0) { UI.toast('金额填个数字'); return true; }
        const fen = Math.round(n * 100);
        p.dcaAmount = fen;
        p.rules.dca = Object.assign({ enabled: true, cycle: p.dcaCycle, amount: fen }, p.rules.dca, { amount: fen });
        p.nextDcaDate = ENGINE.advance(STORE.today(), p.dcaCycle);
        STORE.upsertPlan(p);
        ENGINE.tick();
        UI.toast('定投已更新');
        UI.render();
        return false;
      }
    });
  }

  function confirmDelete(p) {
    const n = STORE.ledgerOf(p.id).length;
    UI.sheet({
      title: '删除计划',
      sub: p.name,
      body: () => `<div class="notice warn" style="margin:0">
        <b>这个操作不能撤销</b>
        会删掉计划、${n} 条账本和全部任务。想留个记录，先把流水看一眼。
      </div>`,
      cancelText: '算了',
      confirmText: '确认删除',
      onConfirm: function () {
        STORE.removePlan(p.id);
        UI.toast('计划已删除');
        UI.go('library', true);
        return false;
      }
    });
  }

  /* ---------------- 交互 ---------------- */

  window.PAGE_ACTIONS.plan = {
    menu: function () {
      const p = menus();
      if (p) openMenu(p);
    },
    cash: function () {
      const p = menus();
      if (!p) return;
      closeSheet();
      openCash(p);
    },
    dca: function () {
      const p = menus();
      if (!p) return;
      closeSheet();
      openDca(p);
    },
    setcycle: function (v) {
      const p = menus();
      if (!p) return;
      p.dcaCycle = v;
      if (p.rules.dca) p.rules.dca.cycle = v;
      p.nextDcaDate = ENGINE.advance(STORE.today(), v);
      STORE.upsertPlan(p);
      closeSheet();
      openDca(p);
      UI.render();
    },
    toggle: function (v) {
      const p = menus();
      if (!p) return;
      if (v === 'rebalance') { UI.toast('再平衡的阈值与开关由模板锁定'); return; }
      const R = p.rules = p.rules || {};
      if (!R[v]) R[v] = { enabled: false };
      R[v].enabled = !R[v].enabled;
      if (v === 'dca') {
        R.dca.amount = R.dca.amount || p.dcaAmount || 0;
        R.dca.cycle = p.dcaCycle;
        p.nextDcaDate = R.dca.enabled ? ENGINE.advance(STORE.today(), p.dcaCycle) : null;
      }
      if (v === 'drawdownBuy' && R.drawdownBuy.enabled) R.drawdownBuy.used = R.drawdownBuy.used || [];
      if (v === 'takeProfit' && R.takeProfit.enabled) R.takeProfit.used = R.takeProfit.used || {};
      STORE.upsertPlan(p);
      ENGINE.tick();
      UI.toast((R[v].enabled ? '已开启' : '已关闭') + '，规则从下一条任务开始生效');
      UI.render();
    },
    start: function () {
      const p = menus();
      if (!p) return;
      const v = ENGINE.valuation(p);
      if (v.total <= 0) {
        UI.sheet({
          title: '还没有仓位',
          actions: false,
          body: () => `<div class="notice" style="margin:0">
            <b>草稿里没有持仓</b>
            先补一笔现金当弹药，或者删掉这个草稿从头建一个计划。
          </div>
          <button class="btn ghost" style="margin-top:12px" data-act="cash">补充弹药</button>`
        });
        return;
      }
      p.status = 'ACTIVE';
      p.startDate = STORE.today();
      p.peakValue = v.total;
      if (p.rules.dca && p.rules.dca.enabled) p.nextDcaDate = ENGINE.advance(STORE.today(), p.dcaCycle);
      STORE.upsertPlan(p);
      ENGINE.tick();
      UI.toast('计划已启动，规则开始计算');
      UI.render();
    },
    del: function () {
      const p = menus();
      if (!p) return;
      closeSheet();
      confirmDelete(p);
    }
  };
})();