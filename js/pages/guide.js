/* ===========================================================
   pages/guide.js —— 六步风险问卷（guide）
   逐步作答 → 校验 → 落盘草稿 → 完成后进 match
   数字项没有 change 监听，统一在 next/prev/jump 动作里读 DOM
   =========================================================== */
window.PAGE_ACTIONS = window.PAGE_ACTIONS || {};

(function () {

  const STEPS = MATCH.QUESTIONS;
  const TOTAL = STEPS.length;

  let ans = null;
  let step = 1;

  function saved() { return STORE.getMatch(); }

  /* 存储里还有没有活着的答案（测评结论或草稿任一存在即算有） */
  function storedHasAns() {
    const m = saved();
    const d = STORE.getDraft ? STORE.getDraft() : null;
    const filled = o => !!o && Object.keys(o).length > 0;
    return filled(m.answers) || !!(m.result) || (d && filled(d.answers));
  }

  function ensure(arg) {
    /* 内存里的 ans 只是缓存；数据被清空过（清空全部 / 重置演示数据）
       就得跟着作废，否则会沿用上一次的作答和步数 */
    if (ans && !storedHasAns()) { ans = null; step = 1; }
    if (!ans) {
      const m = saved();
      ans = Object.assign(MATCH.emptyAnswers(), m.answers || {});
      step = MATCH.firstUnfinished(ans) || TOTAL;
    }
    if (arg && /^[1-9]$/.test(String(arg))) step = Math.min(parseInt(arg, 10), TOTAL);
  }

  /* 把页面上还在输入框里的数字写回答案 */
  function readFields() {
    const nodes = document.querySelectorAll('[data-f]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const k = el.getAttribute('data-f');
      const raw = String(el.value || '').replace(/[,，\s]/g, '');
      if (raw === '') { ans[k] = null; continue; }
      const n = parseFloat(raw);
      ans[k] = isFinite(n) && n >= 0 ? n : null;
    }
  }

  function persist() {
    STORE.setDraft({ step: step, answers: ans, updatedAt: STORE.today() });
    const m = saved();
    // 已出过结论的人改了答案，旧摘要立刻作废，避免展示过期匹配
    if (m.result && JSON.stringify(m.answers || {}) !== JSON.stringify(ans)) {
      STORE.update(s => { s.match.answers = Object.assign({}, ans); s.match.result = null; });
    }
  }

  /* 只把被点的这一组选项刷新，不整页重绘：
     整页 innerHTML 重建会让页面闪一下，还会吃掉输入框焦点 */
  function paintPick(key, val) {
    const nodes = document.querySelectorAll('[data-act="pick"]');
    const head = key + '=';
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const dv = String(el.getAttribute('data-val') || '');
      if (dv.indexOf(head) !== 0) continue;
      const on = dv.slice(head.length) === String(val);
      el.classList.toggle('on', on);
      const mk = el.querySelector('.mark');
      if (mk) mk.textContent = on ? '✓' : '';
    }
  }

  /* 「下一步」按钮答完一组就该亮起来，也局部改 */
  function paintNext() {
    const btn = document.querySelector('.btn-row [data-act="next"]');
    if (!btn) return;
    const done = MATCH.stepDone(ans, step);
    btn.classList.toggle('gold', !!done);
    btn.classList.toggle('line', !done);
  }

  function finish() {
    const res = MATCH.match(ans);
    STORE.saveMatch(ans, res);
    STORE.setDraft(null);
    UI.go('match');
  }

  /* ---------------- 片段 ---------------- */

  function stepBar() {
    return `<div class="steps">${STEPS.map(s =>
      `<i class="${s.no < step ? 'done' : s.no === step ? 'on cur' : ''}" data-act="jump" data-val="${s.no}" style="cursor:pointer">${s.no}</i>`
    ).join('')}</div>
    <div class="step-lab">第 ${step} 步 / ${TOTAL} · ${UI.esc(STEPS[step - 1].title)}</div>`;
  }

  function optRow(it) {
    const cur = ans[it.key];
    return `<div class="field">
      <div class="lab">${UI.esc(it.label)}</div>
      <div>${(it.options || []).map(o => {
        const on = String(cur) === String(o.v);
        return `<button class="opt ${on ? 'on' : ''}" data-act="pick" data-val="${it.key}=${o.v}">
          <div>
            <div class="nm">${UI.esc(o.label)}</div>
            ${o.hint ? `<div class="cd">${UI.esc(o.hint)}</div>` : ''}
          </div>
          <span class="mark">${on ? '✓' : ''}</span>
        </button>`;
      }).join('')}</div>
    </div>`;
  }

  function numRow(it) {
    const v = ans[it.key];
    return `<div class="field">
      <div class="lab">${UI.esc(it.label)}</div>
      <input class="input" type="number" inputmode="decimal" min="0" step="100"
        data-f="${it.key}" value="${v == null ? '' : UI.esc(String(v))}"
        placeholder="${UI.esc(it.placeholder || '0')}">
    </div>`;
  }

  function item(it) {
    return it.type === 'number' ? numRow(it) : optRow(it);
  }

  function body() {
    const s = STEPS[step - 1];
    const done = MATCH.stepDone(ans, step);
    return `<div class="page-title">${UI.esc(s.title)}</div>
      <div class="page-sub">${UI.esc(s.sub)}</div>
  <div class="card">${s.items.map(item).join('')}</div>
      <div class="btn-row">
        ${step > 1
        ? `<button class="btn ghost" data-act="prev">上一步</button>`
        : `<button class="btn ghost" data-go="home">回首页</button>`}
        <button class="btn ${done ? 'gold' : 'line'}" data-act="next">${step === TOTAL ? '看匹配结果' : '下一步'}</button>
      </div>
      <div class="hint" style="margin-top:12px">答案只存在本机浏览器，用来算匹配，不上传。</div>`;
  }

  function topTip() {
    const m = saved();
    if (!m.result) return '';
    return `<div class="notice teal">你之前做过一次测评，改答案会重新算，旧结论作废。
      <a href="#match" data-go="match" style="color:inherit;text-decoration:underline">先看上次结果</a></div>`;
  }

  /* ---------------- 动作 ---------------- */

  window.PAGE_ACTIONS.guide = {
    jump: function (no) {
      readFields();
      const target = parseInt(no, 10);
      if (target > step && !MATCH.stepDone(ans, step)) {
        UI.toast('先把这一步答完');
        UI.render();
        return;
      }
      step = Math.min(target, TOTAL);
      persist();
      UI.render();
    },
    pick: function (val) {
      readFields();
      const i = String(val).indexOf('=');
      if (i < 0) return;
      const key = String(val).slice(0, i);
      const v = String(val).slice(i + 1);
      if (String(ans[key]) === v) { persist(); return; }   // 重复点同一项，只补存草稿
      ans[key] = v;
      persist();
      paintPick(key, v);
      paintNext();
    },
    prev: function () {
      readFields();
      if (step > 1) step -= 1;
      persist();
      UI.render();
      window.scrollTo(0, 0);
    },
    next: function () {
      readFields();
      if (!MATCH.stepDone(ans, step)) {
        UI.toast(step === TOTAL ? '金额两项都要填，可以填 0' : '这一题还没选');
        UI.render();
        return;
      }
      if (step < TOTAL) {
        step += 1;
        persist();
        UI.render();
        window.scrollTo(0, 0);
        return;
      }
      persist();
      finish();
    }
  };

  UI.register('guide', function (arg) {
    ensure(arg);
     return `${UI.topbar('风险测评', { go: 'library', label: '返回', ico: '‹' }, null)}
      ${stepBar()}${topTip()}${body()}
      <div style="height:24px"></div>`;
  });
})();