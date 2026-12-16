/* ===========================================================
   pages/tasks.js —— 待处理 / 已结束
   执行按可用现金打折，跳过要写原因
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const OPEN = ['PENDING', 'BLOCKED', 'PARTIAL'];
  const DONE = ['EXECUTED'];
  const GONE = ['SKIPPED', 'CANCELLED', 'EXPIRED'];

  const REASONS = [
    '这个月手头紧，先跳过',
    '点位不太舒服，等下一次',
    '已经手动操作过了',
    '规则想暂停一段时间'
  ];

  function closeSheet() {
    const m = document.querySelector("#sheet-root .sheet-mask");
    if (m) m.click();
  }

  function groupOf(t) {
    if (OPEN.indexOf(t.status) >= 0) return 'open';
    if (DONE.indexOf(t.status) >= 0) return 'done';
    return 'gone';
  }

  function budgetCard() {
    const b = ENGINE.budgetStatus();
    return `<div class="card tight">
      <div class="card-title">本月预算</div>
      <div class="card-sub">任务确认后才算占用，未处理的不预扣</div>
      <div class="bar" style="--t:var(--gold);--ti:var(--gold)"><i style="width:${Math.min(100, b.usedBp / 100).toFixed(1)}%"></i></div>
      <div class="kv">
        <div><span>月预算</span><b>${UI.yuan(b.monthly)}</b></div>
        <div><span>已占用</span><b>${UI.yuan(b.reserved)}</b></div>
        <div><span>还能投</span><b>${UI.yuan(b.free)}</b></div>
      </div>
    </div>`;
  }

  function taskCard(t) {
    const st = DATA.TASK_STATUS[t.status] || { label: t.status, badge: 'gray' };
    const plan = STORE.plan(t.planId);
    const buy = (t.legs || []).reduce((a, l) => a + (l.side === 'BUY' ? l.amount : 0), 0);
    const sell = (t.legs || []).reduce((a, l) => a + (l.side === 'SELL' ? l.amount : 0), 0);
    const money = sell > 0 && buy === 0 ? '卖出 ' + UI.yuan(sell) : UI.yuan(buy - sell);
    return `<button class="task ${t.status.toLowerCase()}" data-act="detail" data-val="${t.id}">
      <div class="task-top">
        <span class="badge ${st.badge}">${UI.esc(st.label)}</span>
        <span class="task-plan">${UI.esc(plan ? plan.name : '计划已删除')}</span>
        <span class="task-money">${money}<small>元</small></span>
      </div>
      <div class="task-note">${UI.esc(t.note || '')}</div>
      <div class="task-foot">
        <span>${UI.dateCN(t.dueDate)}</span>
        ${t.status === 'BLOCKED' ? `<span class="warn-text">弹药不够，缺 ${UI.yuan((t.required || 0) - (t.available || 0))} 元</span>` : ''}
        ${t.status === 'PARTIAL' ? `<span class="warn-text">按 ${UI.yuan(t.available)} 元执行</span>` : ''}
        ${groupOf(t) === 'gone' && t.skipReason ? `<span>${UI.esc(t.skipReason)}</span>` : ''}
        ${groupOf(t) === 'open' ? `<span class="arrow">›</span>` : ''}
      </div>
    </button>`;
  }

  UI.register('tasks', function (arg) {
    const all = STORE.get().tasks.slice().sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));
    const open = all.filter(t => groupOf(t) === 'open');
    const done = all.filter(t => groupOf(t) === 'done');
    const gone = all.filter(t => groupOf(t) === 'gone');

    const body = `
      ${UI.topbar('任务', null, { go: 'me', label: '我的', ico: '☺' })}
      ${open.length
        ? `<div class="notice teal"><b>${open.length} 条等着你确认</b>规则只负责提醒，买不买、卖不卖，最后一下永远由你决定。</div>`
        : `<div class="notice"><b>没有待处理的任务</b>规则空转的时候，最好的动作就是什么都不做。</div>`}
      ${budgetCard()}
      ${open.length ? open.map(taskCard).join('') : ''}
    `;

    let tail = '';
    if (done.length) {
      tail += UI.sectionHead('✓', '已执行', done.length + ' 条') + done.slice(0, 12).map(taskCard).join('');
    }
    if (gone.length) {
      tail += UI.sectionHead('—', '已放弃', gone.length + ' 条') + gone.slice(0, 12).map(taskCard).join('');
    }
    if (!all.length) {
      tail = `<div class="empty"><span class="ico">◎</span>还没有任何任务<br>启动一个计划，规则才会开始算</div>`;
    }

    /* 深链：#/tasks/{taskId} 自动打开详情 */
    if (arg) setTimeout(function () { openDetail(arg); }, 60);

    return body + tail + '<div style="height:24px"></div>';
  });

  /* ---------------- 详情弹层 ---------------- */

  function legRows(t) {
    return (t.legs || []).map(l => {
      const f = DATA.fundByCode(l.fundCode);
      return `<div class="row">
        <span class="k">${l.side === 'SELL' ? '卖出' : '买入'} · ${UI.esc(f ? f.name : l.fundCode)}<small>${UI.esc(l.fundCode)}</small></span>
        <span class="v">${UI.yuan(l.amount)}<small>元</small></span>
      </div>`;
    }).join('');
  }

  function openDetail(id) {
    const t = STORE.task(id);
    if (!t) return;
    const st = DATA.TASK_STATUS[t.status] || { label: t.status, badge: 'gray' };
    const plan = STORE.plan(t.planId);
    const group = groupOf(t);
    const buy = (t.legs || []).reduce((a, l) => a + (l.side === 'BUY' ? l.amount : 0), 0);
    const sell = (t.legs || []).reduce((a, l) => a + (l.side === 'SELL' ? l.amount : 0), 0);
    const need = buy - sell;

    const body = `
      <div class="detail-head">
        <span class="badge ${st.badge}">${UI.esc(st.label)}</span>
        <span class="detail-date">${UI.dateCN(t.dueDate)}</span>
      </div>
      <div class="detail-note">${UI.esc(t.note || '')}</div>
      <div class="rows">${legRows(t)}</div>
      <div class="kv">
        <div><span>净买入</span><b>${UI.yuan(need)}</b></div>
        <div><span>计划现金</span><b>${UI.yuan(plan ? plan.cash || 0 : 0)}</b></div>
      </div>
      ${t.status === 'BLOCKED' ? `<div class="hint warn-text">这条任务要 ${UI.yuan(t.required || need)} 元，计划里只有 ${UI.yuan(t.available || 0)} 元。补充弹药后再点执行。</div>` : ''}
      ${t.status === 'PARTIAL' ? `<div class="hint warn-text">上次按可用现金打折执行了 ${UI.yuan(t.executedAmount || t.available || 0)} 元，剩下的没买成。</div>` : ''}
      ${t.status === 'SKIPPED' && t.skipReason ? `<div class="hint">跳过原因：${UI.esc(t.skipReason)}</div>` : ''}
      ${t.executedAt ? `<div class="hint">处理时间 ${UI.dateCN(t.executedAt)}</div>` : ''}
      ${group !== 'open' ? `<div class="hint">这条任务已经结束，只作为记录保留。</div>` : ''}
    `;

    if (group !== 'open') {
      UI.sheet({
        title: t.title || '任务详情', sub: plan ? plan.name : '', actions: false,
        body: () => body + `<button class="btn ghost" style="margin-top:14px" data-x="close">知道了</button>`
      });
      return;
    }

    UI.sheet({
      title: t.title || '任务详情',
      sub: plan ? plan.name + ' · 确认后才会改动持仓' : '',
      body: () => body,
      cancelText: '跳过',
      confirmText: t.status === 'BLOCKED' ? '补充弹药' : '确认执行',
      onCancel: function () { closeSheet(); openSkip(t); return false; },
      onConfirm: function () {
        if (t.status === 'BLOCKED') {
          closeSheet();
          UI.go('plan/' + t.planId, true);
          UI.toast('去计划里补一笔现金');
          return false;
        }
        doExecute(t);
        return false;
      }
    });
  }

  function doExecute(t) {
    const r = ENGINE.execute(t.id);
    closeSheet();
    if (r.ok) {
      UI.toast(r.partial ? '现金不够，已按可用金额执行' : '已执行，账本记上了');
      ENGINE.tick();
      UI.render();
    } else {
      UI.toast(r.msg || '执行失败');
      UI.render();
    }
  }

  function openSkip(t) {
    let reason = REASONS[0];
    UI.sheet({
      title: '跳过这条任务',
      sub: '写个原因，以后复盘才想得起来当时怎么想的',
      body: () => `<div class="seg col">
        ${REASONS.map((r, i) => `<button class="${i === 0 ? 'on' : ''}" data-act="pickreason" data-val="${i}">${r}</button>`).join('')}
      </div>
      <div class="field" style="margin-top:12px">
        <div class="lab">或者自己写</div>
        <input class="input" type="text" maxlength="40" placeholder="一句话就够" data-f="reason">
      </div>
      <div class="hint">跳过不会改动持仓，定投任务会自动顺延到下一个周期。</div>`,
      cancelText: '再想想',
      confirmText: '确认跳过',
      onConfirm: function (el) {
        const custom = ((el.querySelector('[data-f="reason"]') || {}).value || '').trim();
        ENGINE.skip(t.id, custom || reason);
        closeSheet();
        UI.toast('已跳过，定投会自动顺延');
        ENGINE.tick();
        UI.render();
        return false;
      }
    });
  }

  function openCancel(t) {
    UI.sheet({
      title: '取消任务',
      actions: false,
      body: () => `<div class="notice" style="margin:0">
        <b>取消和跳过不一样</b>
        跳过说明你看见了但决定不做，取消是不承认这条任务该出现。DCA 任务取消后不会自动排下一条。
      </div>
      <button class="btn ghost" style="margin-top:12px" data-act="docancel" data-val="${t.id}">仍然取消</button>`
    });
  }

  window.PAGE_ACTIONS.tasks = {
    detail: function (id) { openDetail(id); },
    pickreason: function (i) {
      const btns = document.querySelectorAll('#sheet-root .seg.col button');
      btns.forEach((b, k) => b.classList.toggle('on', String(k) === String(i)));
    },
    skip: function (id) {
      const t = STORE.task(id);
      if (t) { closeSheet(); openSkip(t); }
    },
    docancel: function (id) {
      const t = STORE.task(id);
      if (!t) return;
      ENGINE.cancel(t.id);
      closeSheet();
      UI.toast('任务已取消');
      UI.render();
    }
  };
})();