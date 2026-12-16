/* ===========================================================
   pages/me.js —— 我的
   昵称 / 风险等级 / 月预算 / 数据管理
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const RISKS = ['保守', '中低', '中', '中高', '激进'];

  function closeSheet() {
    const m = document.querySelector("#sheet-root .sheet-mask");
    if (m) m.click();
  }

  /* ---------------- 账本流水 ---------------- */

  const TYPE = {
    INIT: '首笔建仓', DCA: '定投', REBALANCE: '再平衡',
    DRAWDOWN_BUY: '回撤加仓', TAKE_PROFIT: '止盈', VALUATION: '估值分位', CASH_IN: '补充弹药',
    DEPOSIT: '新增资金'
  };

  const FILTERS = [
    { key: 'all', label: '全部' },
    { key: 'DCA', label: '定投' },
    { key: 'REBALANCE', label: '再平衡' },
    { key: 'other', label: '其他' }
  ];

  let filter = 'all';

  function match(l) {
    if (filter === 'all') return true;
    if (filter === 'other') return ['DCA', 'REBALANCE'].indexOf(l.type) < 0;
    return l.type === filter;
  }

  function ledgerRows(list) {
    if (!list.length) return `<div class="empty sm"><span class="ico">▤</span>这个筛选下没有记录</div>`;
    const byDate = {};
    list.forEach(l => { (byDate[l.ts] = byDate[l.ts] || []).push(l); });
    return Object.keys(byDate).sort().reverse().map(d => `
      <div class="ledger-day">
        <div class="ledger-date">${UI.dateFull(d)}</div>
        ${byDate[d].map(l => {
          const f = l.fundCode ? DATA.fundByCode(l.fundCode) : null;
          const name = l.type === 'CASH_IN' ? '补充弹药'
            : l.type === 'DEPOSIT' ? '本期定投入金'
            : (f ? f.name : '—');
          const out = l.side === 'SELL';
          return `<div class="ledger-row">
            <div class="lk">
              <span class="ledger-type">${UI.esc(TYPE[l.type] || l.type)}</span>
              <span class="ledger-name">${UI.esc(name)}</span>
            </div>
            <div class="lv ${out ? 'out' : ''}">${out ? '−' : '+'}${UI.yuan(l.amount)}</div>
          </div>`;
        }).join('')}
      </div>`).join('');
  }

  function infoCard() {
    const p = STORE.get().profile || {};
    return `<div class="card tight">
      <div class="me-head">
        <div class="me-avatar">${UI.esc((p.name || '我').slice(0, 1))}</div>
        <div class="me-meta">
          <div class="me-name">${UI.esc(p.name || '我')}</div>
          <div class="me-sub">风险偏好 ${UI.esc(p.riskLevel || '中低')} · 本地账户</div>
        </div>
        <button class="btn ghost sm" data-act="profile">编辑</button>
      </div>
      <div class="hint">名字只存在这台设备上，不上传、不联网。</div>
    </div>`;
  }

  function budgetCard() {
    const b = ENGINE.budgetStatus();
    return `<div class="card tight">
      <div class="card-title">每月可投</div>
      <div class="card-sub">定投和加仓共用这一个额度</div>
      <div class="bar" style="--t:var(--gold);--ti:var(--gold)"><i style="width:${Math.min(100, b.usedBp / 100).toFixed(1)}%"></i></div>
      <div class="kv">
        <div><span>月预算</span><b>${UI.yuan(b.monthly)}</b></div>
        <div><span>已占用</span><b>${UI.yuan(b.reserved)}</b></div>
        <div><span>还能投</span><b>${UI.yuan(b.free)}</b></div>
      </div>
      <button class="btn line sm" style="margin-top:12px" data-act="budget">调整月预算</button>
    </div>`;
  }

  UI.register('me', function () {
    const s = STORE.get();
    const o = ENGINE.overview();
    const ledger = s.ledger.slice().sort((a, b) => (a.ts < b.ts ? 1 : -1));
    const list = ledger.filter(match);

    return `
      ${UI.topbar('我的', null, { go: 'home', label: '资产', ico: '◈' })}
      ${infoCard()}
      ${budgetCard()}

      ${UI.sectionHead('▤', '账本流水', ledger.length + ' 条')}
      <div class="seg" style="margin:0 0 12px">
        ${FILTERS.map(f => `<button class="${filter === f.key ? 'on' : ''}" data-act="filter" data-val="${f.key}">${f.label}</button>`).join('')}
      </div>
      <div class="card tight">${ledgerRows(list)}</div>
      <div class="tiny" style="margin:14px 4px 18px">
        账本只记已经发生的动作，不预测。翻到这里的时候，问题不是"赚了多少"，是"当时为什么这么做"。
      </div>

      ${UI.sectionHead('▤', '数据', '全部在本地')}
      <div class="card tight">
        <div class="rows" style="margin:0">
          <div class="row"><span class="k">计划</span><span class="v">${s.plans.length} 个</span></div>
          <div class="row"><span class="k">任务</span><span class="v">${s.tasks.length} 条</span></div>
          <div class="row"><span class="k">账本</span><span class="v">${s.ledger.length} 条</span></div>
          <div class="row"><span class="k">持仓市值</span><span class="v">${UI.yuan(o.total)}<small>元</small></span></div>
        </div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn ghost" data-act="reset">重置演示数据</button>
          <button class="btn ghost" data-act="clear">清空全部</button>
        </div>
        <div class="hint">
          重置会回到刚打开时的样子，里面有三份示例计划和一个月的流水。
          清空则是从零开始，建完计划后规则会按真实日期计算。
        </div>
      </div>

      ${UI.sectionHead('◎', '这个工具怎么用', '三句话')}
      <div class="card tight">
        <ol class="tips">
          <li>先挑一个模板，等权买进去，别在第一步就纠结买点。</li>
          <li>规则只负责在合适的时候提醒你，买卖最后一下永远由你按。</li>
          <li>翻账本时看的是当时为什么不动，而不是赚了多少。</li>
        </ol>
    </div>

      <div class="tiny" style="margin:18px 4px 28px;text-align:center">
        投资有风险，本工具只做记录与提醒，不构成投资建议。<br>数据存在浏览器本地，换设备或清理缓存会丢。
      </div>`;
  });

  /* ---------------- 弹层 ---------------- */

  function openProfile() {
    const p = STORE.get().profile || {};
    UI.sheet({
      title: '编辑资料',
      body: () => `<div class="field">
        <div class="lab">称呼</div>
        <input class="input" type="text" maxlength="12" value="${UI.esc(p.name || '我')}" data-f="name">
      </div>
      <div class="field">
        <div class="lab">风险偏好</div>
        <div class="seg">
          ${RISKS.map(r => `<button class="${(p.riskLevel || '中低') === r ? 'on' : ''}" data-act="pickrisk" data-val="${r}">${r}</button>`).join('')}
        </div>
      </div>
      <div class="hint">风险偏好只用来提示，不会自动改你的模板和权重。</div>`,
      confirmText: '保存',
      onConfirm: function (el) {
        const name = (((el.querySelector('[data-f="name"]') || {}).value || '').trim() || '我');
        STORE.set({ profile: Object.assign({}, STORE.get().profile, { name: name }) });
        UI.toast('已保存');
        UI.render();
        return false;
      }
    });
  }

  function openBudget() {
    const b = ENGINE.budgetStatus();
    UI.sheet({
      title: '每月可投',
      sub: '超出预算的任务依然能执行，只是会被标出来',
      body: () => `<div class="field">
        <div class="lab">月预算</div>
        <div class="input-wrap"><input class="input" type="number" min="0" step="100" value="${Math.round(b.monthly / 100)}" data-f="budget"><span class="unit">元</span></div>
      </div>
      <div class="hint">这个数字决定任务页那条进度条，也提醒你不要一个月把弹药打完。</div>`,
      confirmText: '保存',
      onConfirm: function (el) {
        const n = parseFloat((el.querySelector('[data-f="budget"]') || {}).value);
        if (!isFinite(n) || n < 0) { UI.toast('填个数字'); return true; }
        STORE.set({ budget: Object.assign({}, STORE.get().budget, { monthly: Math.round(n * 100) }) });
        UI.toast('月预算已更新');
        UI.render();
        return false;
      }
    });
  }

  window.PAGE_ACTIONS.me = {
    profile: openProfile,
    budget: openBudget,
    filter: function (v) {
      filter = v;
      UI.render();
    },
    pickrisk: function (v) {
      STORE.set({ profile: Object.assign({}, STORE.get().profile, { riskLevel: v }) });
      const btns = document.querySelectorAll('#sheet-root .seg button');
      btns.forEach(b => b.classList.toggle('on', b.getAttribute('data-val') === v));
    },
    reset: function () {
      UI.sheet({
        title: '重置演示数据',
        body: () => `<div class="notice" style="margin:0">
          <b>现在的东西都会被换掉</b>
          你建的计划、确认过的任务、记下的流水，全部回到初始的三份演示计划。
        </div>`,
        confirmText: '确认重置',
        onConfirm: function () {
          STORE.reset();
          ENGINE.tick();
          UI.toast('已重置');
          UI.go('home', true);
          return false;
        }
      });
    },
    clear: function () {
      UI.sheet({
        title: '清空全部数据',
        body: () => `<div class="notice warn" style="margin:0">
          <b>这一次是真的从零开始</b>
          没有演示数据，没有计划，账本也是空的。想回去只能再重置一次——但重置回来的是演示数据，不是你的。
        </div>`,
        confirmText: '确认清空',
        onConfirm: function () {
          STORE.clearAll();
          ENGINE.tick();
          UI.toast('已清空，去挑个模板吧');
          UI.go('home', true);
          return false;
        }
      });
    }
  };
})();