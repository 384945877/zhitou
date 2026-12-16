/* ===========================================================
   pages/lab.js —— 旧版「策略实验室」已并入详情页（detail/:code）
   这里只做一件事：把老地址 #/lab 及其参数收敛到对应变体详情
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  /* 依次尝试：地址参数 -> 上次在实验室选过的结构 -> 匹配结果首位 -> 第一个变体 */
  function pickCode(arg) {
    const direct = DATA.resolveVariant(arg);
    if (direct) return direct.code;

    const lab = STORE.getLab();
    const saved = DATA.resolveVariant(lab && lab.code);
    if (saved) return saved.code;

    const res = STORE.getMatch().result;
    const first = res && (res.code || (Array.isArray(res) ? (res[0] && res[0].code) : ''));
    const matched = DATA.resolveVariant(first);
    if (matched) return matched.code;

    return DATA.VARIANTS[0].code;
  }

  UI.register('lab', function (arg) {
    const v = DATA.resolveVariant(pickCode(arg)) || DATA.VARIANTS[0];
    const fam = DATA.familyOfVariant(v.code);

    try {
      if (typeof setTimeout === 'function') {
        setTimeout(function () {
          try { UI.go('detail/' + v.code, true); } catch (e) { /* 静默降级到手点 */ }
        }, 0);
      }
    } catch (e) { /* ignore */ }

    return `
      ${UI.topbar('正在打开详情', { go: 'library', label: '返回', ico: '‹' }, null)}
      <div class="card lead">
        <div class="card-title sm">${UI.esc(fam ? fam.name : v.name)} · ${UI.esc(v.label || v.name)}</div>
        <div class="card-sub">实验室已经并入「结构详情」：同一套回测、同一组压力测试，多了十年基准对比和逐年收益。</div>
        <div class="btn-row" style="margin-top:12px">
          <button class="btn gold" data-go="detail/${v.code}">打开详情</button>
          <button class="btn ghost" data-go="library">回模板库</button>
        </div>
      </div>
      <div class="tiny" style="margin:12px 4px">演示数据，不联网、不下单。</div>
    `;
  });
})();