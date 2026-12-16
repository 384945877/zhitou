/* ===========================================================
   pages/detail.js —— 组合详情页（detail/:code）
   结构：返回 / 标题 / 档位切换 / 资产配置 / 为什么这样投资 /
        历史投资表现（1·3·5·10 年）/ 逐年收益 / 遇到大跌 /
        执行方式 / 进阶回测（折叠）/ 主行动按钮
   收益全部由本地演示行情现算，算不出就显示 --，不造数
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const YEARS = [1, 3, 5, 10];
  const DASH = '--';
  const p1 = x => (x == null || !isFinite(x)) ? DASH : (x * 100).toFixed(1) + '%';
  const pp1 = x => (x == null || !isFinite(x)) ? DASH : (x < 0 ? '-' : '') + Math.abs(x * 100).toFixed(1) + '%';
  const sp1 = x => (x == null || !isFinite(x)) ? DASH : (x > 0 ? '+' : x < 0 ? '-' : '') + Math.abs(x * 100).toFixed(1) + '%';
  const num = (x, d) => (x == null || !isFinite(x)) ? DASH : Number(x).toFixed(d == null ? 2 : d);

  /* 槽位名是引擎口径，展示口径按资产类别落成人话 */
  const LEGEND = { STOCK: 'A股宽基', BOND: '人民币债券', CASH: '货币现金', GOLD: '黄金', REIT: '公募REITs' };
  const RULE_LABEL = {
    dca: '定期投入：每月固定金额买入，不看点位',
    rebalance: '偏离再平衡：权重偏离超过 5% 就调回目标',
    drawdownBuy: '回撤加仓：回撤加深时分批补仓',
    takeProfit: '到达目标收益分批止盈',
    valuation: '按估值百分位调整股债比例'
  };

  function yearsOf(query) {
    const y = parseInt((query && query.y) || '', 10);
    return YEARS.indexOf(y) >= 0 ? y : BACKTEST.STD.years;
  }

  function reportOf(v, years) {
    return BACKTEST.report(BACKTEST.rowsOf(v.slots), {
      purpose: 'DETAIL_BASELINE', code: v.code, name: v.name, years: years
    });
  }

  function kv(k, v, cls) {
    return `<div class="kv"><span>${UI.esc(k)}</span><b${cls ? ' class="' + cls + '"' : ''}>${v}</b></div>`;
  }

  function gapList(gaps) {
    const list = (gaps || []).filter(g => g && (g.detail || g.label));
    if (!list.length) return '';
    return `<ul class="gap-list">${list.map(g =>
      `<li>${UI.esc(g.label || g.type || '数据缺口')}：${UI.esc(g.detail || '缺失')}</li>`).join('')}</ul>`;
  }

  function statusNotice(rep) {
    if (rep.status === BACKTEST.STATUS.READY) {
      return `<div class="notice teal"><b>数据完整</b><br>${UI.esc(rep.message || '区间内每个品种都有完整序列')}</div>`;
    }
    if (rep.status === BACKTEST.STATUS.PARTIAL) {
      return `<div class="notice warn"><b>部分区间</b><br>${UI.esc(rep.message || '部分品种历史较短，已按可用区间回测')}${gapList(rep.gaps)}</div>`;
    }
    return `<div class="notice gold"><b>暂不可算</b><br>${UI.esc(rep.reason || '这套结构暂时算不出可信结果')}${gapList(rep.gaps)}</div>`;
  }

  /* 周数 -> 人话时长 */
  function spanText(weeks) {
    if (weeks == null || !isFinite(weeks)) return '';
    if (weeks < 8) return weeks + ' 周';
    const months = Math.round(weeks / 4.345);
    if (months < 12) return '约 ' + months + ' 个月';
    const y = Math.floor(months / 12), m = months % 12;
    return '约 ' + y + ' 年' + (m ? ' ' + m + ' 个月' : '');
  }

  function ratioOf(v) {
    const stock = (v.slots || []).filter(s => s.cls === 'STOCK')
      .reduce((a, s) => a + (s.bp || 0), 0);
    return Math.round(stock / 100) + '/' + Math.round((10000 - stock) / 100);
  }

  function titleOf(v, fam) {
    const n = fam.name || '投资';
    return /组$|组合$/.test(n) ? n : n + '组合';
  }

  /* ---------- 档位切换 ---------- */
  function quartSeg(v, years) {
    const fam = DATA.variantsOf ? (DATA.variantsOf(v.tpl) || []) : [];
    const list = fam.length ? fam : [v];
    const cur = years === BACKTEST.STD.years ? '' : '?y=' + years;
    return `<div class="seg quart">
      ${list.map(x => `<button class="${x.code === v.code ? 'on' : ''}"
        data-go="detail/${x.code}${cur}">${ratioOf(x)}</button>`).join('')}
    </div>
    <div class="hint">档位就是股债比例，切换即时重算，不动其他设置。</div>`;
  }

  /* ---------- 资产配置 ---------- */
  function allocBody(v) {
    const slots = (v.slots || []).slice();
    const segs = slots.map(s => ({ bp: s.bp, cls: s.cls, name: s.name }));
    const legend = slots.map(s => {
      const label = s.name || LEGEND[s.cls] || s.cls;
      const fund = s.fundCode ? DATA.fundByCode(s.fundCode) : null;
      return `<div class="lg-row">
        <i class="dot" style="background:${UI.clsColor(s.cls)}"></i>
        <span class="lg-nm">${UI.esc(label)}</span>
        <span class="lg-sub">${UI.esc(fund ? fund.name : '')}</span>
        <b>${UI.pct(s.bp, 0)}</b>
      </div>`;
    }).join('');
    return `<div class="alloc">
        ${UI.donut(segs, ratioOf(v), '股债比例')}
        <div class="alloc-legend">${legend}</div>
      </div>
      <div class="hint">根据预设档位保持目标配置，不随短期涨跌主动偏移。</div>`;
  }

  /* ---------- 为什么这样投资 ---------- */
  function whyBlock(v, fam) {
    const slots = (v.slots || []).slice().sort((a, b) => b.bp - a.bp);
    const top = slots[0] || {};
    const lines = slots.map(s => {
      const label = s.name || LEGEND[s.cls] || s.cls;
      const why = s.cls === 'STOCK' ? '负责长期收益，短期波动也主要来自这里'
        : s.cls === 'BOND' ? '负责缓冲，股票下跌时它往往还能提供正收益'
          : '负责降低组合整体波动，同时在低位留有补仓余地';
      return `<li><b>${UI.esc(label)} ${UI.pct(s.bp, 0)}</b><span>${UI.esc(why)}</span></li>`;
    }).join('');
    return `<div class="card">
      <div class="card-title sm">为什么这样投资</div>
      <div class="card-meta">适用条件、资产作用及策略取舍</div>
      <ul class="why-list">${lines}</ul>
      <div class="divider"></div>
      ${kv('主要靠谁赚钱', UI.esc(LEGEND[top.cls] || top.name || DASH))}
      <div class="hint">这套结构的取舍很直白：用一部分上涨空间，换下跌时不至于睡不着。</div>
    </div>`;
  }

  /* ---------- 历史投资表现 ---------- */
  function stat4(rep) {
    const m = rep.ok ? (rep.metrics || {}) : {};
    const cell = (label, val, cls) => `<div class="stat">
      <div class="stat-l">${UI.esc(label)}</div>
      <div class="stat-v ${cls || ''}">${val}</div>
    </div>`;
    return `<div class="grid4">
      ${cell('累计收益', rep.ok ? sp1(m.cum) : DASH, rep.ok ? (m.cum >= 0 ? 'up' : 'down') : '')}
      ${cell('年化收益', rep.ok ? sp1(m.cagr) : DASH, rep.ok ? (m.cagr >= 0 ? 'up' : 'down') : '')}
      ${cell('期末资产', rep.ok ? UI.yuan(rep.finalAmount) + ' 元' : DASH)}
      ${cell('历史最大回撤', rep.ok ? pp1(m.mdd) : DASH)}
    </div>`;
  }

  function perfBlock(v, years, rep) {
    const values = (rep.curve || []).map(p => p.v);
    const chart = (rep.ok && values.length > 1)
      ? UI.curve(values, '#6E6C9E')
      : `<div class="chart-ph"><span>近 ${years} 年真实收益曲线</span><em>数据不足，暂不出图</em></div>`;
    return `<div class="card">
      <div class="card-title sm">历史投资表现</div>
      <div class="card-meta">假设初始投入 10 万元，不追加资金</div>
      <div class="seg line-seg">
        ${YEARS.map(y => `<button class="${y === years ? 'on' : ''}"
          data-go="detail/${v.code}${y === BACKTEST.STD.years ? '' : '?y=' + y}">${y} 年</button>`).join('')}
      </div>
      ${stat4(rep)}
      <div class="chart-card">
        ${chart}
        <div class="hint">${rep.ok && rep.actual
          ? UI.dateFull(rep.actual.from) + ' 起，共 ' + (rep.actual.weeks || 0) + ' 周，按本地演示行情周频回测。'
          : '这段区间暂时算不出净值曲线。'}</div>
      </div>
      <button class="link-row" data-act="note">查看数据来源及回测说明 <span>›</span></button>
    </div>`;
  }

  /* ---------- 逐年收益 ---------- */
  function annualBlock(rep, years) {
    const rows = (rep.ok && rep.annual || []).slice();
    if (!rows.length) {
      return `<div class="card">
        <div class="card-title sm">逐年收益</div>
        <div class="chart-ph tall"><span>近 ${years} 年年度收益柱状图</span><em>数据不足，暂不出图</em></div>
      </div>`;
    }
    const max = Math.max.apply(null, rows.map(r => Math.abs(r.ret)).concat([0.01]));
    const bars = rows.map(r => {
      const h = Math.max(2, Math.round(Math.abs(r.ret) / max * 54));
      return `<div class="bar-item" title="${r.year} ${sp1(r.ret)}">
        <div class="bar-v">${(r.ret * 100).toFixed(0)}</div>
        <div class="bar-box"><i class="${r.ret >= 0 ? 'up' : 'down'}" style="height:${h}px"></i></div>
        <div class="bar-y">${String(r.year).slice(2)}</div>
      </div>`;
    }).join('');
    const full = rows.filter(r => !r.partial);
    const best = full.length ? full.reduce((a, b) => (b.ret > a.ret ? b : a)) : null;
    const worst = full.length ? full.reduce((a, b) => (b.ret < a.ret ? b : a)) : null;
    return `<div class="card">
      <div class="card-title sm">逐年收益</div>
      <div class="card-meta">近 ${years} 年年度收益柱状图（单位 %，末位为不完整年）</div>
      <div class="bars">${bars}</div>
      <div class="hint">${best && worst
        ? '最好的一年 ' + best.year + ' 年 '+ sp1(best.ret) + '，最差的一年 ' + worst.year + ' 年 ' + sp1(worst.ret) + '。'
        : '完整年度不足，暂不给最好与最差。'}</div>
    </div>`;
  }

  /* ---------- 如果遇到市场大跌 ---------- */
  function crashBlock(rep) {
    const m = rep.ok ? (rep.metrics || {}) : {};
    const back = rep.ok ? (m.recovered ? m.recoveryWeeks : m.maxUnderWeeks) : null;
    return `<div class="card">
      <div class="card-title sm">如果遇到市场大跌</div>
      <div class="card-meta">按这段历史里最糟的一次回撤来看</div>
      <div class="grid2">
        <div class="stat">
          <div class="stat-l">历史最大亏损幅度</div>
       <div class="stat-v down">${rep.ok ? pp1(m.mdd) : DASH}</div>
        </div>
        <div class="stat">
          <div class="stat-l">最长等待回本时间</div>
          <div class="stat-v">${rep.ok ? (spanText(back) || DASH) : DASH}</div>
        </div>
      </div>
      <div class="hint">${rep.ok
        ? (m.recovered ? '这段区间内的最深一次回撤已经修复。' : '这段区间内的最深一次回撤，到区间末尾还没修复。')
        : '缺口补齐后这里才有数。'}</div>
    </div>`;
  }

  /* ---------- 如何执行这套策略 ---------- */
  function execBlock(v, fam) {
    const rules = fam.rules || {};
    const keys = ['dca', 'rebalance'];
    const items = keys.filter(k => rules[k] !== false).map(k => ({ on: true, text: RULE_LABEL[k] }));
    items.push({ on: !!rules.drawdownBuy, text: RULE_LABEL.drawdownBuy, opt: true });
    return `<div class="card">
      <div class="card-title sm">如何执行这套策略</div>
      <ul class="check-list">${items.map(it => `<li class="${it.on ? 'on' : ''}">
        <i class="ck">${it.on ? '✓' : ''}</i>
        <span>${UI.esc(it.text)}${it.opt ? '<em>可选</em>' : ''}</span>
      </li>`).join('')}</ul>
      <div class="hint">前两条是纪律，第三条是加码手段，做不做都不影响这套结构本身。</div>
    </div>`;
  }

  /* ---------- 进阶回测与专业指标（默认收起） ---------- */
  function advBlock(rep) {
    const m = rep.ok ? (rep.metrics || {}) : {};
    const c = rep.compare;
    const cmp = (rep.ok && c && c.strat)
      ? `${kv('同期累计收益', sp1(c.strat.cum))}
         ${kv('沪深300 同期', sp1(c.bench.cum))}
         ${kv('同期年化', sp1(c.strat.cagr))}
         ${kv('沪深300 年化', sp1(c.bench.cagr))}
         ${kv('同期最大回撤', pp1(c.strat.mdd))}
         ${kv('沪深300 回撤', pp1(c.bench.mdd))}`
      : kv('同期对比', DASH);
    const stress = (rep.stress || []).length
      ? `<div class="divider"></div>
         <div class="card-title sm">压力情景（按权重静态估算）</div>
         ${rep.stress.map(s => kv(s.name + (s.note ? ' · ' + s.note : ''), sp1(s.ret), s.ret >= 0 ? 'up' : 'down')).join('')}`
      : '';
    return `<details class="fold">
      <summary>进阶回测与专业指标 <span class="caret">⌄</span></summary>
      <div class="fold-body">
        ${kv('夏普（无风险 2%）', rep.ok ? num(m.sharpe, 2) : DASH)}
        ${kv('年化波动', rep.ok ? p1(m.vol) : DASH)}
        ${kv('净值低于前高的最长时长', rep.ok ? (spanText(m.maxUnderWeeks) || DASH) : DASH)}
        ${kv('调仓次数', rep.ok ? (m.rebalances || 0) + ' 次' : DASH)}
        <div class="divider"></div>
        ${cmp}
        ${stress}
        <div class="divider"></div>
        ${statusNotice(rep)}
      </div>
    </details>`;
  }

  /* ---------- 数据说明弹层 ---------- */
  function noteSheet(rep, v, years) {
    const rows = [
      ['回测区间', rep.ok && rep.actual ? UI.dateFull(rep.actual.from) + ' 至 ' + UI.dateFull(rep.actual.to) : DASH],
      ['区间长度', rep.ok && rep.actual ? rep.actual.years + ' 年（' + rep.actual.weeks + ' 周）' : DASH],
      ['数据频率', '周频收盘净值'],
      ['初始本金', '10 万元，不追加、不取现'],
      ['再平衡', '偏离目标权重超过 ' + (BACKTEST.STD.rebalanceBp / 100) + '% 时调回'],
      ['对比基准', BACKTEST.STD.benchmarkName],
      ['成本处理', '按各品种费率扣除，不含申赎折扣']
    ];
    UI.sheet({
      title: '数据来源及回测说明',
      sub: '本地演示行情，不是真实历史净值',
      body: `<div class="kv-list">${rows.map(r => kv(r[0], UI.esc(String(r[1])))).join('')}</div>
        <div style="height:12px"></div>
        ${statusNotice(rep)}
        <div class="hint" style="margin-top:12px">
          这些行情由本地按参数合成，只用于演示页面与算法；换成真实历史数据后，同一套口径可直接复算，
          指标结构不变。本页不联网、不下单，不构成投资建议。
        </div>`,
      cancel: false,
      confirmText: '知道了'
    });
  }

  PAGE_ACTIONS.detail = {
    note: function () {
      const v = DATA.resolveVariant(UI.parseHash().arg) || DATA.VARIANTS[0];
      const years = yearsOf(UI.parseHash().query);
      noteSheet(reportOf(v, years), v, years);
    }
  };

  UI.register('detail', function (arg, query) {
    const v = DATA.resolveVariant(arg) || DATA.VARIANTS[0];
    const fam = DATA.familyOfVariant(v.code) || DATA.familyOf(v.tpl) || {};
    const years = yearsOf(query);
    const rep = reportOf(v, years);

    return `
      <button class="back-link" data-go="library">‹ 返回组合列表</button>
      <div class="page-title">${UI.esc(titleOf(v, fam))}</div>
      <div class="page-sub">${UI.esc(v.label || '')}${fam.tagline ? ' · ' + UI.esc(fam.tagline) : ''}</div>
      ${quartSeg(v, years)}
      <div class="card">
        <div class="alloc-head">
          <b>资产配置</b>
          <span class="tag-mini">演示数据</span>
        </div>
        ${allocBody(v)}
      </div>
      ${whyBlock(v, fam)}
      ${perfBlock(v, years, rep)}
      ${annualBlock(rep, years)}
      ${crashBlock(rep)}
      ${execBlock(v, fam)}
      ${advBlock(rep)}
      <button class="btn cta-brown" data-go="create/${v.code}?from=detail">选择此组合，创建投资计划</button>
      <div class="tiny" style="margin:12px 4px 4px">
        页面结构示意；收益数字由本地演示行情回测现算，不联网、不下单，不代表未来收益，也不构成投资建议。
      </div>
      <div style="height:12px"></div>`;
  });

})();