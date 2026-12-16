/* ===========================================================
   pages/account.js —— 资产首页
   账户总览 / 大类配置环形图 / 市场温度 / 今日待办 / 我的计划
   =========================================================== */
(function () {

  function hero(o, profile) {
    const up = o.pnl >= 0;
    return `<div class="acct-hero">
      <div class="eyebrow">总资产</div>
      <div class="name">${UI.esc(profile.name || '我')}的仓位</div>
      <div class="total">${UI.yuan(o.total)}<small>元</small></div>
      <div class="delta">${up ? '▲' : '▼'} ${UI.signed(o.pnl)} 元 · ${UI.pct(Math.abs(o.pnlBp))}</div>
      <div class="foot">
        <div>持仓市值<b>${UI.wan(o.total - o.cash)}</b></div>
        <div>可用弹药<b>${UI.wan(o.cash)}</b></div>
        <div>运行中计划<b>${o.activeCount}</b></div>
      </div>
    </div>`;
  }

  function allocCard(plans) {
    let total = 0;
    const byCls = {};
    plans.forEach(p => {
      const v = ENGINE.valuation(p);
      total += v.total;
      v.legs.forEach(l => { byCls[l.cls] = (byCls[l.cls] || 0) + l.value; });
      if (v.cash > 0) byCls.CASH = (byCls.CASH || 0) + v.cash;
    });
    if (!total) {
      return `<div class="card">
        <div class="card-title sm">还没有可展示的仓位</div>
        <div class="card-sub">创建第一个计划后，这里会显示真实的资产分布。</div></div>`;
    }
    const order = ['STOCK', 'BOND', 'CASH', 'GOLD', 'REIT'];
    const segs = order.filter(k => byCls[k] > 0)
      .map(k => ({ cls: k, bp: Math.round(byCls[k] / total * 10000), value: byCls[k] }));
    const stockBp = segs.filter(s => s.cls === 'STOCK').reduce((a, b) => a + b.bp, 0);
    const donut = UI.donut(segs, UI.pct(stockBp, 0), '股票占比');

    return `<div class="card">
      ${donut}
      <div class="divider"></div>
      <div class="rows">
        ${segs.map(s => `<div class="row">
          <span class="k"><span class="sw" style="background:${UI.clsColor(s.cls)}"></span>${UI.clsName(s.cls)}</span>
          <span class="v">${UI.wan(s.value)}<small>${UI.pct(s.bp, 1)}</small></span></div>`).join('')}
      </div>
    </div>`;
  }

  function tempCard() {
    const t = MARKET.temperature();
    const pos = Math.max(4, Math.min(96, t.score));
    const texts = {
      cold: '跌得最狠的时候，往往也是规则最该生效的时候。别在这里加新规则。',
      cool: '情绪在退潮，估值分位偏低。定投照常，回撤加仓的档位还远。',
      warm: '不冷不热，最容易做出多余动作的区间。按表执行就够了。',
      hot: '估值分位在抬升，新增资金别追高，先看已有仓位偏离多少。',
      boil: '过热阶段，止盈规则比加仓规则更重要。分批卖，别一次清空。'
    };
    return `<div class="temp-card">
      <div class="temp-top"><span class="lab">市场温度</span><span class="val">${t.score}</span>
        <span class="link">${t.label}</span></div>
      <div class="temp-date">更新于 ${UI.dateCN(t.date)} · 估值分位 ${t.valAvg}% · 12 周趋势 ${t.trend > 0 ? '+' : ''}${t.trend}%</div>
      <div class="temp-gauge"><div class="track"><span class="needle" style="left:${pos}%"></span></div></div>
      <div class="temp-text">${UI.esc(texts[t.level] || texts.warm)}</div>
    </div>`;
  }

  function taskMini(t) {
    const st = DATA.TASK_STATUS[t.status] || { label: t.status, badge: 'gray' };
    const plan = STORE.plan(t.planId);
    const rn = (DATA.RULES[t.type] || {}).name || t.type;
    return `<button class="card tight click" data-go="tasks">
      <div class="stack-top">
        <div>
          <span class="badge ${st.badge}">${UI.esc(st.label)}</span>
          <span class="badge gray" style="margin-left:6px">${UI.esc(rn)}</span>
        </div>
        <span class="when">${UI.relDate(t.dueDate)}</span>
      </div>
      <div class="card-title sm" style="margin-top:8px">${UI.esc(t.title || rn)}</div>
      <div class="card-sub">${UI.esc(plan ? (plan.name || '未命名计划') : '')}${t.note ? ' · ' + UI.esc(t.note) : ''}</div>
    </button>`;
  }

  function planRow(p) {
    const v = ENGINE.valuation(p);
    const isDraft = p.status === 'DRAFT';
    const worst = v.legs.slice().sort((a, b) =>
      Math.abs(b.actualBp - b.targetBp) - Math.abs(a.actualBp - a.targetBp))[0];
    return `<button class="card tight click" data-go="plan/${p.id}">
      <div class="stack-top">
        <div>
          <div class="card-title sm">${UI.esc(p.name || '未命名计划')}${isDraft ? '<span class="badge gray" style="margin-left:8px">草稿</span>' : ''}</div>
          <div class="card-meta">${UI.esc(DATA.templateOf(p.templateCode).name)} · ${(p.slots || []).length} 个仓位</div>
        </div>
        <div style="text-align:right">
          <div style="font-family:var(--font-serif);font-size:17px">${isDraft ? '—' : UI.wan(v.total)}</div>
          <div class="tiny">${isDraft ? '待启动' : UI.pct(v.pnlBp)}</div>
        </div>
      </div>
      ${!isDraft && worst ? `<div class="tiny" style="margin-top:6px">最大偏离：${UI.esc(worst.name)} ${UI.pct(Math.abs(worst.actualBp - worst.targetBp))}</div>` : ''}
    </button>`;
  }

  UI.register('home', function () {
    const s = STORE.get();
    const o = ENGINE.overview();
    const plans = s.plans.filter(p => p.status === 'ACTIVE');
    const open = STORE.openTasks().sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    const drafts = s.plans.filter(p => p.status === 'DRAFT');

    return `
      ${UI.topbar('资产', null, { ico: '＋', go: 'library', label: '新建计划' })}
      ${hero(o, s.profile)}
      ${UI.sectionHead('◔', '资产配置', '按大类')}
      ${allocCard(plans.length ? plans : s.plans.filter(p => p.status !== 'DRAFT'))}
      <div style="margin-top:12px">${tempCard()}</div>

      ${UI.sectionHead('◎', '今日待办', open.length + ' 项')}
      ${open.length ? open.slice(0, 3).map(taskMini).join('') :
        `<div class="card tight"><div class="card-sub" style="margin:0">今天没有触发任何规则。这通常意味着两件事：仓位还在目标附近，或者你选对了不需要天天看的模板。</div></div>`}

      ${UI.sectionHead('▤', '我的计划', plans.length + ' 个运行中')}
      ${plans.length ? plans.map(planRow).join('') :
        `<div class="empty"><span class="ico">▤</span>还没有运行中的计划<br>去「组合」里挑一个模板开始</div>`}
      ${drafts.length ? `<div class="tiny" style="margin:6px 4px">另有 ${drafts.length} 个草稿待完成</div>` : ''}
      <button class="btn ghost" style="margin-top:14px" data-go="library">看看 8 个标准模板</button>
    `;
  });
})();