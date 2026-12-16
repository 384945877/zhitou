/* ===========================================================
   app.js —— 启动与全局事件
   事件委托：data-nav / data-go / data-act
   =========================================================== */
(function () {

  function boot() {
    STORE.load();
    ENGINE.tick();
    UI.render();
    syncTab(UI.parseHash().name);
  }

  /* 底栏高亮跟着当前路由走 */
  function syncTab(name) {
    const tab = (UI.TAB_OF && UI.TAB_OF[name]) || name || 'home';
    document.querySelectorAll('#tabbar .tab').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-nav') === tab);
    });
  }

  function curRoute() {
    return UI.parseHash().name || 'home';
  }

  /* 关闭弹层：点遮罩空白处 */
  document.addEventListener('click', function (e) {
    const mask = e.target.closest && e.target.closest('.sheet-mask');
    if (mask && e.target === mask) {
      const r = document.getElementById('sheet-root');
      if (r) r.innerHTML = '';
      return;
    }

    const tab = e.target.closest && e.target.closest('[data-nav]');
    if (tab) {
      const to = tab.getAttribute('data-nav');
      if (to === curRoute()) { window.scrollTo(0, 0); UI.render(); return; }
      UI.go(to);
      return;
    }

    const actEl = e.target.closest && e.target.closest('[data-act]');
    if (actEl) {
      const act = actEl.getAttribute('data-act');
      const val = actEl.getAttribute('data-val');
      const route = curRoute();
      const table = window.PAGE_ACTIONS && window.PAGE_ACTIONS[route];
      if (table && typeof table[act] === 'function') {
        e.preventDefault();
        table[act](val);
        return;
      }
      /* 当前页没有这个动作，兜底看看是不是全局的 */
      const g = window.PAGE_ACTIONS && window.PAGE_ACTIONS['*'];
      if (g && typeof g[act] === 'function') { e.preventDefault(); g[act](val); return; }
    }

    const goEl = e.target.closest && e.target.closest('[data-go]');
    if (goEl) {
      e.preventDefault();
      UI.go(goEl.getAttribute('data-go'));
    }
  });

  window.addEventListener('hashchange', function () {
    /* 滚动复位交给 UI.render 处理：它只在真的换页面时滚，
       这里再滚一次会造成同一跳转两次定位，视觉上就是闪动 */
    UI.render();
    syncTab(curRoute());
  });

  /* 从后台切回来时重算一次，行情是按日期算的 */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    ENGINE.tick();
    UI.render();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();