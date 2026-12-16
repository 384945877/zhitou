/* ===========================================================
   ui.js —— 渲染工具：格式化 / 环形图 / 曲线 / 弹层 / 轻提示 / 路由
   =========================================================== */
window.UI = (function () {

  /* ---------------- 格式化 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  // 分 -> 元（千分位，可带小数）
  function yuan(fen, dec) {
    const v = (fen || 0) / 100;
    const d = dec == null ? 0 : dec;
    const s = Math.abs(v).toFixed(d);
    const parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + parts.join('.');
  }
  // 大额缩写：12.3万 / 1.2亿
  function wan(fen) {
    const v = Math.abs(fen || 0) / 100;
    const sign = (fen || 0) < 0 ? '-' : '';
    if (v >= 100000000) return sign + (v / 100000000).toFixed(2) + '亿';
    if (v >= 10000) return sign + (v / 10000).toFixed(1) + '万';
    return sign + Math.round(v).toString();
  }
  function pct(bp, dec) {
    return ((bp || 0) / 100).toFixed(dec == null ? 1 : dec) + '%';
  }
  function signed(fen) {
    const s = yuan(Math.abs(fen));
    return ((fen || 0) > 0 ? '+' : (fen || 0) < 0 ? '-' : '') + s;
  }
  // 日期入参可能是 'YYYY-MM-DD' 字符串，也可能是毫秒时间戳（净值序列就是这么存的）
  function ymdParts(s) {
    if (typeof s === 'string' && s.length >= 10 && s.indexOf('-') > 0) {
      return s.slice(0, 10).split('-');
    }
    const d = (s instanceof Date) ? s : new Date(s);
    if (isNaN(d.getTime())) return null;
    return [String(d.getFullYear()),
      ('0' + (d.getMonth() + 1)).slice(-2),
      ('0' + d.getDate()).slice(-2)];
  }
  function dateCN(s) {
    if (s == null || s === '') return '';
    const p = ymdParts(s);
    if (!p) return '';
    return (+p[1]) + '月' + (+p[2]) + '日';
  }
  function dateFull(s) {
    if (s == null || s === '') return '';
    const p = ymdParts(s);
    if (!p) return '';
    return p[0] + '年' + (+p[1]) + '月' + (+p[2]) + '日';
  }
  function relDate(s) {
    if (!s) return '';
    const d = STORE.daysBetween(STORE.today(), s);
    if (d === 0) return '今天';
    if (d === 1) return '明天';
    if (d === -1) return '昨天';
    if (d < 0) return Math.abs(d) + ' 天前';
    return d + ' 天后';
  }
  function clsName(id) { return (DATA.CLASSES[id] || {}).name || id; }
  function clsColor(id) { return (DATA.CLASSES[id] || {}).color || '#6E6C9E'; }

  /* ---------------- 环形图 ---------------- */
  // segs: [{bp, cls, name}]
  function donut(segs, centerBig, centerSmall) {
    const R = 54, C = 2 * Math.PI * R;
    const sum = segs.reduce((a, s) => a + s.bp, 0) || 1;
    let acc = 0;
    const arcs = segs.map((s, i) => {
      const frac = s.bp / sum;
      const len = Math.max(0, frac * C - 2.5);
      const off = acc * C;
      acc += frac;
      return `<circle r="${R}" cx="70" cy="70" stroke="${clsColor(s.cls)}"
        stroke-width="${i === 0 ? 15 : 15}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}"
        stroke-dashoffset="${(-off).toFixed(2)}" opacity="${0.92 - i * 0.02}"></circle>`;
    }).join('');
    return `<div class="donut-wrap">
      <svg class="donut" viewBox="0 0 140 140" aria-hidden="true">
        <circle r="${R}" cx="70" cy="70" stroke="#F2EDE6" stroke-width="15"></circle>
        ${arcs}
      </svg>
      <div class="donut-center">
        <div class="big">${esc(centerBig || '')}</div>
        <div class="small">${esc(centerSmall || '')}</div>
      </div>
    </div>`;
  }

  /* ---------------- 迷你曲线 ---------------- */
  // values: number[]，返回 SVG
  function curve(values, color) {
    if (!values || values.length < 2) return '';
    const W = 300, H = 92, P = 4;
    let min = Math.min(...values), max = Math.max(...values);
    if (max === min) { max = min + 1; }
    const xs = i => P + (i / (values.length - 1)) * (W - P * 2);
    const ys = v => H - P - ((v - min) / (max - min)) * (H - P * 2);
    let d = '';
    values.forEach((v, i) => { d += (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1) + ' '; });
    const area = d + `L${xs(values.length - 1).toFixed(1)} ${H} L${xs(0).toFixed(1)} ${H} Z`;
    const c = color || '#6E6C9E';
    const gid = 'g' + Math.random().toString(36).slice(2, 7);
    return `<svg class="curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${c}" stop-opacity=".18"></stop>
        <stop offset="100%" stop-color="${c}" stop-opacity="0"></stop>
      </linearGradient></defs>
      <path d="${area}" fill="url(#${gid})"></path>
      <path d="${d}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"></path>
    </svg>`;
  }

  /* ---------------- 弹层 ---------------- */
  function sheet(opts) {
    const root = document.getElementById('sheet-root');
    const body = typeof opts.body === 'function' ? opts.body() : (opts.body || '');
    const actions = opts.actions === false ? '' :
      `<div class="sheet-actions">
        ${opts.cancel === false ? '' : `<button class="btn ghost" data-x="close">${esc(opts.cancelText || '取消')}</button>`}
        ${opts.confirmText ? `<button class="btn ${opts.confirmTone || ''}" data-x="ok">${esc(opts.confirmText)}</button>` : ''}
      </div>`;
    root.innerHTML = `<div class="sheet-mask" data-x="close"></div>
      <div class="sheet" role="dialog" aria-modal="true">
        <div class="grab"></div>
        ${opts.title ? `<h3>${esc(opts.title)}</h3>` : ''}
        ${opts.sub ? `<div class="sub">${esc(opts.sub)}</div>` : ''}
        <div class="sheet-body">${body}</div>
        ${actions}
      </div>`;
    const el = root.querySelector('.sheet');
    const mask = root.querySelector('.sheet-mask');
    requestAnimationFrame(() => { el.classList.add('show'); mask.classList.add('show'); });
    function close() {
      el.classList.remove('show'); mask.classList.remove('show');
      setTimeout(() => { if (root.dataset.token === tok) root.innerHTML = ''; }, 280);
    }
    const tok = 's' + Date.now();
    root.dataset.token = tok;

    root.querySelectorAll('[data-x]').forEach(n => {
      n.addEventListener('click', () => {
        const x = n.getAttribute('data-x');
        if (x === 'close') { close(); if (opts.onCancel) opts.onCancel(); }
        if (x === 'ok') {
          const keep = opts.onConfirm ? opts.onConfirm(el) : false;
          if (keep !== true) close();
        }
      });
    });
    if (opts.after) opts.after(el);
    return { el: el, close: close };
  }

  let toastTimer = null;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2100);
  }

  /* ---------------- 路由 ---------------- */
  const routes = {};
  let current = null;
  function register(name, fn) { routes[name] = fn; }

  function parseHash() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    if (!h) return { name: 'home', arg: '' };
    const i = h.indexOf('?');
    const path = i >= 0 ? h.slice(0, i) : h;
    const query = i >= 0 ? h.slice(i + 1) : '';
    const seg = path.split('/');
    /* #review 是旧版「复盘」页的地址，现在并到「我的」里了 */
    const name = seg[0] === 'review' ? 'me' : (seg[0] || 'home');
    return { name: name, arg: seg[1] || '', query: parseQuery(query) };
  }
  function parseQuery(q) {
    const o = {};
    (q || '').split('&').filter(Boolean).forEach(kv => {
      const [k, v] = kv.split('=');
      o[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return o;
  }

  function go(hash, replace) {
    const h = hash.startsWith('#') ? hash : '#/' + hash.replace(/^\//, '');
    if (replace) {
      if (typeof history !== 'undefined' && history.replaceState) history.replaceState(null, '', h);
      render();
    } else if (location.hash === h) {
      render();
    } else {
      location.hash = h;
    }
  }

  /* 上一次渲染的路由，用来判断是不是真的换了页面 */
  let lastKey = null;

  function render() {
    const r = parseHash();
    const fn = routes[r.name] || routes.home;
    const view = document.getElementById('view');
    if (!view) return;
    const key = r.name + '/' + r.arg;
    /* 只有真换页面才播进入动画、才回到顶部；
       同页重渲染（改金额、切筛选、点按钮状态变化）不动画、不滚动，
       否则每次点按钮整页重绘一次淡入，看起来就是闪一下 */
    const pageChanged = key !== lastKey;
    current = r.name;
    try {
      view.innerHTML = fn(r.arg, r.query || {});
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="empty"><span class="ico">!</span>页面渲染出错了<br><span class="tiny">${esc(e.message)}</span></div>`;
    }
    lastKey = key;
    if (pageChanged) {
      /* 同页重渲染连动画类都不碰：中途 remove 会把正在播的淡入掐断 */
      view.classList.remove('fade-in');
      void view.offsetWidth;
      view.classList.add('fade-in');
      window.scrollTo(0, 0);
    }
    setTab(r.name);
    if (routes['*']) routes['*'](r.name);
  }

  const TAB_OF = { home: 'home', library: 'library', create: 'library', plan: 'library', guide: 'library', match: 'library', detail: 'library', lab: 'library', tasks: 'tasks', me: 'me' };
  function setTab(name) {
    const tab = TAB_OF[name] || 'home';
    document.querySelectorAll('#tabbar .tab').forEach(b => {
      b.classList.toggle('on', b.getAttribute('data-nav') === tab);
    });
  }

  function refresh() { render(); }

  /* ---------------- 小片段 ---------------- */
  function sectionHead(ico, title, tail) {
    return `<div class="section-head"><span class="ico">${ico}</span><h2>${esc(title)}</h2>
      ${tail ? `<span class="tail">${esc(tail)}</span>` : ''}</div>`;
  }
  /* 顶栏按钮做成 <a href="#/...">：JS 委托万一没接上（旧缓存、事件被拦），
     原生 hash 跳转还能兜住，不至于点了没反应 */
  function topbar(title, left, right) {
    const href = o => (o && o.go ? `href="#/${esc(o.go)}" ` : '');
    const lb = left
      ? `<a class="circle-btn left" ${href(left)}data-go="${esc(left.go || '')}" aria-label="${esc(left.label)}">${left.ico || '‹'}</a>`
      : '';
    /* 只有弹面板（菜单）这类没有目标页的按钮才不带 href，避免误跳首页 */
    const rb = right
      ? `<a class="circle-btn right" ${href(right)}data-act="${esc(right.act || '')}" data-go="${esc(right.go || '')}" aria-label="${esc(right.label)}">${right.ico || '⋯'}</a>`
      : '';
    return `<div class="topbar">${lb}<h1>${esc(title)}</h1>${rb}</div>`;
  }

  return {
    esc, yuan, wan, pct, signed, dateCN, dateFull, relDate, clsName, clsColor,
    donut, curve, sheet, toast, go, render, refresh, register, parseHash,
    sectionHead, topbar
  };
})();