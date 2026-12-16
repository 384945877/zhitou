/* ===========================================================
   pages/library.js —— 投资组合列表（V1.2.2 文案整改版）
   8 种经典投资组合 + 状态化匹配引导卡 + 详情页入口
   文案口径见《投资策略管理工具 V1.2.2 开发指令》第 2/3/4 节
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  /* ---------------- 组合卡片 ---------------- */

  /* 资产行：直接用模板槽位名（已能区分地域/类别），与底层同一事实源 */
  function slotRows(fam) {
    return (fam.slots || []).map(s => `
      <div class="stat-row">${UI.esc(s.name)}<b>${(s.bp / 100).toFixed(
        s.bp % 100 === 0 ? 0 : 1
      )}<i>%</i></b></div>`).join('');
  }

  /* 配置方案数量从模板实际数据读取；只有一种配置时不展示标签 */
  function planCountChip(fam) {
    const n = (fam.variants || []).length;
    if (n < 2) return '';
    return `<span class="chip mini plain">${n} 种配置方案</span>`;
  }

  /* 多档位组合给出档位入口（经典股债 20/80…80/20）
     fam.variants 存的是变体 code，展示文案要回 VARIANTS 取 */
  function presetChips(fam) {
    const list = (fam.variants || []).map(c => DATA.variantOf(c)).filter(Boolean);
    if (list.length < 2) return '';
    return `<div class="chips" style="margin-top:8px">${list.map(v => `
      <span class="chip mini ghost" data-go="detail/${UI.esc(v.code)}">${UI.esc(v.label || v.name)}</span>`).join('')}</div>`;
  }

  function templateCard(fam) {
    const dv = DATA.variantOf(fam.defaultVariant) || (fam.variants || [])[0];
    if (!dv) return '';
    const chip = planCountChip(fam);
    return `<div class="card tmpl ${fam.tint}" data-go="detail/${dv.code}">
      <span class="dot-mark"></span>
      <div>
        <div class="card-title sm">${UI.esc(fam.name)}</div>
        <div class="card-meta">${UI.esc(fam.en)}</div>
        ${chip ? `<div class="chips" style="margin-top:9px">${chip}</div>` : ''}
        <div class="card-sub">${UI.esc(fam.tagline)}</div>
        ${presetChips(fam)}
      </div>
      <div class="stats">${slotRows(fam)}</div>
    </div>`;
  }

  /* ---------------- 我的计划 ---------------- */

  function planCard(p) {
    const v = DATA.resolveVariant(p.templateCode);
    const val = ENGINE.valuation(p);
    const st = p.status === 'DRAFT'
      ? '<span class="badge gray" style="margin-left:8px">草稿</span>'
      : '<span class="badge sage" style="margin-left:8px">运行中</span>';
    return `<button class="card tight click" data-go="plan/${p.id}">
      <div class="stack-top">
        <div>
          <div class="card-title sm">${UI.esc(p.name || v.name)}${st}</div>
          <div class="card-meta">${UI.esc(v.name)} · ${(p.slots || []).length} 个仓位</div>
        </div>
        <span class="arrow">›</span>
      </div>
      ${p.status === 'DRAFT'
        ? `<div class="card-sub">还没有启动，配置完成才能开始运行。</div>`
        : `<div class="rows" style="margin-top:6px">
            <div class="row"><span class="k">市值</span><span class="v">${UI.wan(val.total)}<small>元</small></span></div>
            <div class="row"><span class="k">浮动盈亏</span><span class="v">${UI.signed(val.pnl)}<small>${UI.pct(val.pnlBp)}</small></span></div>
          </div>`}
    </button>`;
  }

  /* ---------------- 匹配引导卡（六种会话状态） ---------------- */

  let loadError = false;

  /* 判定当前会话状态：复用既有问卷答案、草稿与匹配引擎，不制造候选 */
  function matchState() {
    if (loadError) return 'error';
    try {
      const m = STORE.getMatch();
      const draft = STORE.getDraft();
      const hasAnswer = m.answers && Object.keys(m.answers).length > 0;

      if (!m.result) {
        if (draft) return 'draft';
        /* 答过题但结论已被作废（答案或策略条件变化） */
        if (m.savedAt && hasAnswer) return 'stale';
        return 'new';
      }

      /* 有结论：按当前答案重算一次，结论不一致说明已失效 */
      const fresh = MATCH.match(m.answers);
      const lead = fresh.primary || fresh.secondary || null;
      const leadCode = lead ? ((lead.v && lead.v.code) || lead.code || lead.key || null) : null;
      if (fresh.status !== m.result.status || leadCode !== m.result.leadCode) return 'stale';

      return fresh.status === 'ok' ? 'ok' : 'none';
    } catch (e) {
      loadError = true;
      return 'error';
    }
  }

  const ENTRY = {
    new: {
      title: '不知道怎么选？',
      desc: '告诉我们你的投资目标、资金情况和风险偏好，帮你找到适合自己的投资组合。',
      btn: '开启投资方案匹配',
      go: 'guide',
      tip: '6个简单问题，约1分钟完成'
    },
    draft: {
      title: '继续完善你的投资需求',
      desc: '补充剩余信息，查看符合你投资目标的候选组合。',
      btn: '继续填写',
      go: 'guide'
    },
    ok: {
      title: '为你匹配的投资组合',
      desc: '查看匹配理由、配置比例和历史表现，再决定是否采用。',
      btn: '查看匹配方案',
      go: 'match'
    },
    none: {
      title: '暂未找到符合条件的组合',
      desc: '当前投资期限、资金或风险条件与现有组合不匹配。你可以查看原因，重新评估需求。',
      btn: '查看匹配结果',
      go: 'match'
    },
    stale: {
      title: '重新评估你的投资需求',
      desc: '你的投资信息或策略条件已有变化，请重新确认后查看匹配结果。',
      btn: '重新评估',
      go: 'guide'
    },
    error: {
      title: '暂时无法获取匹配信息',
      desc: '请重试，或先浏览全部投资组合。',
      btn: '重新加载',
      act: 'reload'
    }
  };

  function entryCard() {
    const cfg = ENTRY[matchState()] || ENTRY.new;
    const btn = cfg.act
      ? `<button class="btn gold" data-act="${cfg.act}">${UI.esc(cfg.btn)}</button>`
      : `<button class="btn gold" data-go="${cfg.go}">${UI.esc(cfg.btn)}</button>`;
    return `<div class="card lead">
      <div class="card-title sm">${UI.esc(cfg.title)}</div>
      <div class="card-sub">${UI.esc(cfg.desc)}</div>
      <div class="btn-row" style="margin-top:12px">${btn}</div>
      ${cfg.tip ? `<div class="tiny" style="margin-top:8px">${UI.esc(cfg.tip)}</div>` : ''}
    </div>`;
  }

  /* ---------------- 动作 ---------------- */

  window.PAGE_ACTIONS.library = {
    reload: function () {
      loadError = false;
      UI.render();
    }
  };

  /* ---------------- 页面 ---------------- */

  UI.register('library', function () {
    const s = STORE.get();
    const plans = s.plans.slice().sort((a, b) => (a.status === 'DRAFT' ? 1 : 0) - (b.status === 'DRAFT' ? 1 : 0));
    const fams = DATA.FAMILIES;

    return `
      ${UI.topbar('组合', null, null)}
      <div class="page-title">找到适合你的投资方式</div>
      <div class="page-sub">${fams.length}种经典投资组合，覆盖不同投资目标与风险偏好。了解配置逻辑和历史表现，建立自己的长期投资计划。</div>

      ${entryCard()}

      ${fams.map(templateCard).join('')}

      ${UI.sectionHead('▤', '我的计划', plans.length + ' 个')}
      ${plans.length ? plans.map(planCard).join('') :
        `<div class="empty"><span class="ico">▤</span>还没有投资计划<br>选一个投资组合，就能开始配置</div>`}
      <div class="tiny" style="margin:14px 4px 4px">
        本页为本地演示数据，不联网、不下单。配置比例与详情页、匹配结果、建仓预览同源。
      </div>
    `;
  });
})();