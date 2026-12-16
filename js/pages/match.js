/* ===========================================================
   pages/match.js —— 匹配结果（match）
   画像 + 主推 / 备选候选 + 排除清单 + 硬约束拦截态
   完整结果每次由 MATCH.match(answers) 重算，只存答案摘要
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const p100 = x => (x * 100).toFixed(1) + '%';

  function answers() { return STORE.getMatch().answers || {}; }

  function hasAnswers() {
    const a = answers();
    return Object.keys(a).length > 0 && MATCH.firstUnfinished(a) === 0;
  }

  function slotsSegs(v) {
    const list = (v.slots || []).filter(s => s.bp > 0).slice().sort((a, b) => b.bp - a.bp);
    return {
      segs: list.map(s => ({ bp: s.bp, cls: s.cls, name: s.name })),
      top: list[0] || null
    };
  }

  /* ---------------- 画像 ---------------- */
  function profileCard(p) {
    return `<div class="card">
      <div class="card-title sm">你的风险预算</div>
      <div class="card-meta">6 步答案换算成的约束条件，后面所有推荐都不能越过它。</div>
      <div class="donut-line">
        ${UI.donut([
      { bp: p.score * 100, cls: 'STOCK' },
      { bp: (100 - p.score) * 100, cls: 'CASH' }
    ], p.score, '分')}
        <div class="kv-list">
          <div class="kv"><span>风险等级</span><b>${UI.esc(p.level)}</b></div>
          <div class="kv"><span>目标年化波动</span><b>${p100(p.targetVol)}</b></div>
          <div class="kv"><span>可承受回撤</span><b>${p.maxDD}%</b></div>
          <div class="kv"><span>资金期限</span><b>${p.horizonYears} 年</b></div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="kv"><span>一次性投入</span><b>¥${UI.yuan(p.money.init)}</b></div>
      <div class="kv"><span>每月追加</span><b>¥${UI.yuan(p.money.monthly)}</b></div>
    </div>`;
  }

  /* ---------------- 候选卡 ---------------- */
  function candCard(c, kind) {
    const v = c.v;
    const alloc = c.alloc;
    const { segs, top } = slotsSegs(v);
    const money = c.money;
    const worst = MATCH.worstOf(alloc);
    const cap = kind === 'primary' ? '主推' : '备选';
    const tone = kind === 'primary' ? 'gold' : 'sage';

    const rows = money.rows.map(r => `<div class="row">
      <div class="k">
        <div>${UI.esc(r.name)}</div>
        <div class="tiny mono">${UI.pct(r.bp)} · ${UI.esc(r.fundCode)}</div>
      </div>
      <div class="v">¥${UI.yuan(r.init)}<div class="tiny">月 ¥${UI.yuan(r.monthly)}</div></div>
    </div>`).join('');

    const reasons = (c.reasons || []).slice(0, 3).map(x =>
      `<div class="row"><div class="k">${UI.esc(typeof x === 'string' ? x : (x.text || x.name || ''))}</div></div>`).join('');

    const cautions = (c.cautions || []).slice(0, 3).map(x =>
      `<div class="row"><div class="k">${UI.esc(typeof x === 'string' ? x : (x.text || x.name || ''))}</div></div>`).join('');

    const rules = (c.rules || []).map(r =>
      `<div class="rule-row"><div class="rt">${UI.esc(r.name)}</div><div class="rd">${UI.esc(r.detail)}</div></div>`).join('');

    return `<div class="card ${kind === 'primary' ? 'lead' : ''}">
      <div class="chips" style="margin-bottom:6px">
        <span class="badge ${tone}">${cap}</span>
        <span class="chip mini plain">得分 ${c.score}</span>
        <span class="chip mini plain">按 ${v.holdYears} 年设计</span>
      </div>
      <div class="card-title sm">${UI.esc(v.name)}</div>
 <div class="card-meta">${UI.esc(v.label)}</div>

      <div class="donut-line">
        ${UI.donut(segs, top ? UI.pct(top.bp, 0) : '', top ? top.name : '')}
        <div class="kv-list">
          <div class="kv"><span>估算年化波动</span><b>${p100(c.vol)}</b></div>
          <div class="kv"><span>估算极端回撤</span><b>${p100(c.dd)}</b></div>
          <div class="kv"><span>再平衡阈值</span><b>${UI.pct(c.rebalanceBp)}</b></div>
          <div class="kv"><span>最差情景</span><b>${p100(worst.ret)}</b></div>
        </div>
      </div>

      <div class="divider"></div>
      <div class="card-title sm">钱怎么分</div>
      <div class="rows">${rows}</div>
      <div class="card-meta">合计 ¥${UI.yuan(money.init)} 建仓，每月 ¥${UI.yuan(money.monthly)}，全年 ¥${UI.yuan(money.yearly)}。</div>

      ${reasons ? `<div class="divider"></div><div class="card-title sm">为什么是它</div><div class="rows">${reasons}</div>` : ''}
      ${cautions ? `<div class="divider"></div><div class="card-title sm">它的问题</div><div class="rows">${cautions}</div>` : ''}

      <div class="divider"></div>
      <div class="card-title sm">压力测试（静态情景估算）</div>
      ${(MATCH.stressOf(alloc) || []).map(s => `<div class="kv">
        <span>${UI.esc(s.name)}</span><b>${p100(s.ret)}</b>
      </div>
      <div class="tiny">${UI.esc(s.note)}</div>`).join('')}

      <div class="divider"></div>
      <div class="card-title sm">要守的纪律</div>
      ${rules}

      <div class="btn-row" style="margin-top:14px">
        <button class="btn ghost" data-go="lab/${v.code}">先跑回测</button>
        <button class="btn gold" data-go="create/${v.code}?from=match">用这套建计划</button>
      </div>
    </div>`;
  }

  /* ---------------- 拦截态 ---------------- */
  function noneBlock(res) {
    const r = res.reason || {};
    const extra = r.code === 'NO_FIT'
      ? `<button class="btn ghost" data-go="guide/2">改期限</button>
       <button class="btn ghost" data-go="guide/3">改回撤上限</button>`
      : `<button class="btn ghost" data-go="guide/1">改安全垫</button>`;
    return `<div class="notice warn">
      <b>${UI.esc(r.title || '暂时不给推荐')}</b>
      <div style="margin-top:6px">${UI.esc(r.body || '')}</div>
    </div>
    <div class="card">
      <div class="card-title sm">这不是保守，是顺序</div>
      <div class="card-sub">配置能解决的问题是对波动和期限的匹配。高息负债、安全垫不足、短期要用的钱，都属于不该用组合解决的事。先把这三件事处理掉，同样的答案再来一遍，结果会不一样。</div>
    </div>
    <div class="btn-row">${extra}</div>`;
  }

  /* ---------------- 排除清单 ---------------- */
  function excludedBlock(list) {
    if (!list || !list.length) return '';
    return `<div class="card tight">
      <div class="card-title sm">被排除的 ${list.length} 套</div>
      <div class="card-meta">不是它们不好，是和你填的条件冲突。</div>
      <div class="rows" style="margin-top:8px">
        ${list.map(e => `<div class="row">
          <div class="k"><div>${UI.esc(e.name)}</div><div class="tiny">${UI.esc(e.why)}</div></div>
        </div>`).join('')}
      </div>
    </div>`;
  }

  function emptyBlock() {
    const n = (MATCH.QUESTIONS || []).reduce((a, s) => a + (s.items || []).length, 0);
    return `<div class="empty"><span class="ico">?</span>还没有做过测评
      <div class="tiny" style="margin-top:8px">${n} 个问题，两三分钟。答完才会给具体结构。</div>
    </div>
    <div class="btn-row"><button class="btn gold" data-go="guide">开始测评</button></div>`;
  }

  function noteBlock() {
    return `<div class="notice teal">波动与回撤是按资产类别相关性做的静态估算，不是历史业绩；压力测试是情景假设，也不是预测。真实亏损可能超出这里的数。</div>`;
  }

  UI.register('match', function () {
    /* 左上返回的是「组合」列表页，不是问卷；调整答案走页内按钮 */
    const head = UI.topbar('匹配结果', { go: 'library', label: '返回组合', ico: '‹' }, null);
    if (!hasAnswers()) {
      return `${head}${emptyBlock()}<div style="height:24px"></div>`;
    }
    const res = MATCH.match(answers());
    const p = res.profile;

    if (res.status !== 'ok') {
      return `${head}${profileCard(p)}${noneBlock(res)}${excludedBlock(res.excluded)}<div style="height:24px"></div>`;
    }

    const rest = res.candidates.slice(1);
    return `${head}
      ${profileCard(p)}
      ${noteBlock()}
      ${candCard(res.primary, 'primary')}
      ${rest.length ? UI.sectionHead('≡', '还能这么配', '同分不同结构') : ''}
      ${rest.map(c => candCard(c, 'secondary')).join('')}
      ${excludedBlock(res.excluded)}
      <div class="btn-row"><button class="btn ghost" data-go="guide">重新答一遍</button></div>
      <div style="height:24px"></div>`;
  });
})();