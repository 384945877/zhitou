/* 极简 DOM 垫片：在 node 里跑一遍渲染，抓运行时报错 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this._html = '';
    this.dataset = {};
    this.style = {};
    this.children = [];
    this._attrs = {};
    this._listeners = {};
    this.classList = {
      _s: new Set(),
      add: (...c) => c.forEach(x => this.classList._s.add(x)),
      remove: (...c) => c.forEach(x => this.classList._s.delete(x)),
      toggle: (c, on) => { if (on === undefined) on = !this.classList._s.has(c); on ? this.classList._s.add(c) : this.classList._s.delete(c); },
      contains: c => this.classList._s.has(c)
    };
  }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); }
  get textContent() { return this._text || ''; }
  set textContent(v) { this._text = String(v); }
  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
  removeAttribute(k) { delete this._attrs[k]; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener() {}
  appendChild(c) { this.children.push(c); return c; }
  removeChild() {}
  remove() {}
  insertBefore(c) { this.children.push(c); return c; }
  querySelector() { return new El('div'); }
  querySelectorAll() { return []; }
  closest() { return null; }
  matches() { return false; }
  focus() {}
  blur() {}
  getBoundingClientRect() { return { top: 0, left: 0, width: 375, height: 700, bottom: 700, right: 375 }; }
}

const byId = {};
const bySel = {};

const document = {
  documentElement: new El('html'),
  body: new El('body'),
  getElementById(id) { return (byId[id] = byId[id] || new El('div')); },
  querySelector(sel) { return (bySel[sel] = bySel[sel] || new El('div')); },
  querySelectorAll() { return []; },
  createElement(t) { return new El(t); },
  addEventListener() {},
  removeEventListener() {}
};

const store = {};
const localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
  clear: () => Object.keys(store).forEach(k => delete store[k])
};

const location = { hash: '', href: 'file:///index.html', reload() {} };

const sandbox = {
  console, document, localStorage, location,
  navigator: { userAgent: 'node', language: 'zh-CN' },
  requestAnimationFrame: fn => setTimeout(fn, 0),
  cancelAnimationFrame: () => {},
  setTimeout, clearTimeout, setInterval, clearInterval,
  matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  history: { replaceState(s, t, h) { location.hash = h; }, pushState(s, t, h) { location.hash = h; } },
  scrollTo() {},
  addEventListener() {},
  removeEventListener() {},
  alert() {},
  confirm: () => true
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;

const ctx = vm.createContext(sandbox);

const FILES = ['data.js', 'market.js', 'store.js', 'engine.js', 'match.js', 'backtest.js', 'ui.js',
  'pages/account.js', 'pages/library.js', 'pages/guide.js', 'pages/match.js', 'pages/lab.js',
  'pages/detail.js', 'pages/create.js', 'pages/plan.js', 'pages/tasks.js', 'pages/me.js', 'app.js'];

for (const f of FILES) {
  const code = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
  try {
    vm.runInContext(code, ctx, { filename: 'js/' + f });
    console.log('load OK  ' + f);
  } catch (e) {
    console.log('load FAIL ' + f + ' :: ' + e.message);
    process.exitCode = 1;
  }
}

const ROUTES = ['home', 'library', 'guide', 'match', 'detail', 'lab', 'tasks', 'me', 'create'];

vm.runInContext('STORE.load(); ENGINE.tick();', ctx);

for (const r of ROUTES) {
  location.hash = '#/' + r;
  try {
    const html = vm.runInContext('UI.render(), document.getElementById("view").innerHTML', ctx);
    const len = String(html).length;
    const undef = /undefined|NaN|\[object Object\]/.test(String(html));
    console.log(`${len > 40 ? 'render OK  ' : 'render THIN'} ${r}  len=${len}${undef ? '  <<< 含 undefined/NaN' : ''}`);
  } catch (e) {
    console.log('render FAIL ' + r + ' :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]);
    process.exitCode = 1;
  }
}

/* 计划详情页 + 任务详情页深链 */
const st = vm.runInContext('JSON.stringify({plans: STORE.get().plans.map(p=>p.id), tasks: STORE.get().tasks.map(t=>t.id)})', ctx);
const ids = JSON.parse(st);
for (const pid of ids.plans.slice(0, 2)) {
  location.hash = '#/plan/' + pid;
  try {
    const html = vm.runInContext('UI.render(), document.getElementById("view").innerHTML', ctx);
    console.log('render OK   plan/' + pid + ' len=' + String(html).length);
  } catch (e) { console.log('render FAIL plan/' + pid + ' :: ' + e.message); process.exitCode = 1; }
}
for (const tid of ids.tasks.slice(0, 2)) {
  location.hash = '#/tasks/' + tid;
  try {
    const html = vm.runInContext('UI.render(), document.getElementById("view").innerHTML', ctx);
    console.log('render OK   tasks/' + tid + ' len=' + String(html).length);
  } catch (e) { console.log('render FAIL tasks/' + tid + ' :: ' + e.message); process.exitCode = 1; }
}

/* ================= 功能流：建计划 → 生成任务 → 执行/跳过 → 渲染 ================= */
console.log('\n=== 功能流 ===');

function ev(expr) { return vm.runInContext(expr, ctx); }
function ok(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) process.exitCode = 1;
}

/* ========== V1.2.2 组合列表验收（文案第 2/3/4 节 + 配置一致性第 5 节） ========== */
console.log('\n=== V1.2.2 组合列表 ===');
location.hash = '#/library';
const libHtml = ev('UI.render(), document.getElementById("view").innerHTML');
const libCards = libHtml.split('<div class="card tmpl').slice(1);

ok(libCards.length === 8, '库页渲染 8 张组合卡片，实得 ' + libCards.length);
ok(libHtml.indexOf('找到适合你的投资方式') > -1, '主标题 = 找到适合你的投资方式');
ok(libHtml.indexOf('8种经典投资组合') > -1, '副标题按模板数量生成');
ok(!/别自己搭|你只能|唯一有价值|家族|变体|不做风险测评营销/.test(libHtml), '无旧限制性文案与内部术语');
ok(libHtml.indexOf('不知道怎么选？') > -1 && libHtml.indexOf('开启投资方案匹配') > -1
  && libHtml.indexOf('6个简单问题，约1分钟完成') > -1, '未开始状态引导卡文案完整');

/* 8 张卡片：中文名 + 理念 + 权重合计 100% */
const CARD_EXPECT = [
  ['经典股债', '兼顾长期增长与风险控制。'],
  ['全球宽基', '分散地域风险，参与全球市场增长。'],
  ['全球三基金', '三类资产，简单分散，长期投资。'],
  ['永久投资', '多元资产配置，应对不同经济环境。'],
  ['全天候', '分散经济周期变化带来的风险。'],
  ['黄金蝴蝶', '兼顾长期增长与资产防御。'],
  ['核心卫星', '长期配置为主，兼顾行业投资机会。'],
  ['红利收息', '关注长期分红与投资现金流。']
];
CARD_EXPECT.forEach(([name, tag], i) => {
  const c = libCards[i] || '';
  ok(c.indexOf(name) > -1 && c.indexOf(tag) > -1, '卡片 ' + name + ' 名称与理念文案一致');
  const sum = (c.match(/<b>([\d.]+)<i>%/g) || [])
    .reduce((a, s) => a + parseFloat(s.replace(/<b>|<i>%/g, '')), 0);
  ok(Math.abs(sum - 100) < 0.001, '卡片 ' + name + ' 资产合计 ' + sum + '%');
  ok(c.indexOf('data-go="detail/') > -1, '卡片 ' + name + ' 可点击进详情');
});

/* 全球宽基：40/60，只有两个股票槽位 */
const geCard = libCards[1] || '';
ok(geCard.indexOf('A股宽基') > -1 && geCard.indexOf('40<i>%') > -1
  && geCard.indexOf('海外宽基') > -1 && geCard.indexOf('60<i>%') > -1, '全球宽基 = A股宽基40 / 海外宽基60');
ok(geCard.indexOf('债券') === -1 && geCard.indexOf('现金') === -1, '全球宽基无债券与现金槽位');

/* 配置方案标签：仅经典股债显示，且为 4 种 */
ok((libHtml.match(/种配置方案/g) || []).length === 1 && libHtml.indexOf('4 种配置方案') > -1,
  '仅经典股债显示「4 种配置方案」，其余不显示');

/* E08：经典股债给出四档入口，指向各自变体详情 */
const sbCard = libCards[0] || '';
const sbChips = sbCard.split('chip mini ghost').slice(1);
ok(sbChips.length === 4, '经典股债渲染 4 个档位入口，实得 ' + sbChips.length);
ok(['股 20 / 债 80', '股 40 / 债 60', '股 60 / 债 40', '股 80 / 债 20'].every(l => sbCard.indexOf(l) > -1),
  '经典股债四档文案 20/80 · 40/60 · 60/40 · 80/20 齐全');
ok(sbCard.indexOf('data-go="detail/SB20"') > -1 && sbCard.indexOf('data-go="detail/SB80"') > -1,
  '档位入口指向对应变体详情');

/* E09：其余 7 种只有一种配置，不显示方案数也不给档位入口 */
ok(libCards.slice(1).every(c => c.indexOf('种配置方案') === -1 && c.indexOf('chip mini ghost') === -1),
  '其余 7 种不显示配置方案数与档位入口');

/* E10：全球宽基详情与建仓预览与列表同一事实源 */
location.hash = '#/detail/GLOBAL_EQUITY';
const geDetail = ev('UI.render(), document.getElementById("view").innerHTML');
ok(geDetail.indexOf('A股宽基') > -1 && geDetail.indexOf('40%') > -1
  && geDetail.indexOf('海外宽基') > -1 && geDetail.indexOf('60%') > -1,
  '全球宽基详情 = A股宽基 40% / 海外宽基 60%');
ok(geDetail.indexOf('债券') === -1 && geDetail.indexOf('现金') === -1, '全球宽基详情无债券与现金槽位');

location.hash = '#/create';
ev('PAGE_ACTIONS.create.pick("GLOBAL_EQUITY")');
const gePreview = ev('UI.render(), document.getElementById("view").innerHTML');
const geSlots = gePreview.match(/slot-name">[^<]+<\/span>[\s\S]{0,120}?slot-w">[^<]+<\/span>/g) || [];
ok(geSlots.some(s => s.indexOf('A股宽基') > -1 && s.indexOf('40%') > -1)
  && geSlots.some(s => s.indexOf('海外宽基') > -1 && s.indexOf('60%') > -1),
  '建仓预览 = A股宽基 40% / 海外宽基 60%');
ok(gePreview.indexOf('债券') === -1 && gePreview.indexOf('现金') === -1, '建仓预览无债券与现金槽位');

/* E13：列表页无独立实验室入口，卡片均进详情 */
ok(libHtml.indexOf('#/lab') === -1 && libHtml.indexOf('实验室') === -1, '列表页无独立实验室入口');
ok((libHtml.match(/data-go="detail\//g) || []).length >= 8, '8 张卡片均可进详情');

/* E12：没有核验依据的风险 / 期限标签一律不渲染 */
ok(libHtml.indexOf('风险等级') === -1 && libHtml.indexOf('建议持有') === -1
  && libHtml.indexOf('R2') === -1 && libHtml.indexOf('R3') === -1, '列表卡不渲染无依据的风险等级与持有期限');

/* E14：档位 chip 容器允许换行，窄屏不撑破卡片 */
const cssText = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
ok(/\.chips\{[^}]*flex-wrap:wrap/.test(cssText), 'chip 容器 flex-wrap:wrap，窄屏自动换行不溢出');
ok(/@media[^{]*max-width[^{]*\{[\s\S]*?\.tmpl\{[^}]*grid-template-columns:1fr/.test(cssText),
  '窄屏下组合卡改为单列，资产行横向分布');

/* E15：渲染列表不改变已有计划 */
const plansBefore = ev('JSON.stringify(STORE.get().plans.map(p => p.id + "|" + p.templateCode + "|" + p.status))');
location.hash = '#/library';
ev('UI.render()');
ok(ev('JSON.stringify(STORE.get().plans.map(p => p.id + "|" + p.templateCode + "|" + p.status))') === plansBefore,
  '进入列表页不静默改动已有计划');

/* E17：匹配结果页左上返回回组合列表，不再回问卷 */
location.hash = '#/match';
const matchHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
const matchHead = (matchHtml.match(/<div class="topbar">[\s\S]*?<\/a>/) || [''])[0];
ok(matchHead.indexOf('data-go="library"') > -1 && matchHead.indexOf('返回组合') > -1,
  '匹配结果页左上返回指向组合列表 #/library');
ok(matchHead.indexOf('data-go="guide"') === -1, '匹配结果页顶栏不再把返回接到问卷');
ok(/<a class="circle-btn left" href="#\/library"/.test(matchHead),
  '顶栏返回按钮带原生 href，JS 委托失效也能回组合');

/* E18：同页重渲染不重播整页动画、不重复滚动，点按钮不再闪 */
location.hash = '#/library';
ev('UI.render()');
ok(ev('document.getElementById("view").classList.contains("fade-in")') === true,
  '换页时保留一次进入过渡');
ev('UI.render()');
ok(ev('document.getElementById("view").classList.contains("fade-in")') === true,
  '同页重渲染不重播整页淡入（点按钮不闪）');
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
const fadeBlock = (uiSrc.match(/if \(pageChanged\) \{[\s\S]*?\n    \}/) || [''])[0];
ok(fadeBlock.indexOf("classList.remove('fade-in')") > -1 && fadeBlock.indexOf('scrollTo') > -1,
  '滚动复位与动画类只在换页时执行');
const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const hashBlock = (appSrc.match(/addEventListener\('hashchange'[\s\S]*?\}\);/) || [''])[0];
ok(hashBlock.indexOf('scrollTo') === -1, 'hashchange 不再二次滚动复位');

/* E19：清空全部后重进风险测评要从第 1 步开始，点选项不再整页重绘 */
const guideSrc = fs.readFileSync(path.join(ROOT, 'js/pages/guide.js'), 'utf8');
const pickBlock = (guideSrc.match(/pick: function \(val\) \{[\s\S]*?\n    \}/) || [''])[0];
ok(pickBlock.length > 0 && pickBlock.indexOf('UI.render()') === -1,
  '点选项只局部更新，不再整页重绘');
ok(pickBlock.indexOf('paintPick(') > -1, '点选项走局部标记刷新');
ok(/if \(ans && !storedHasAns\(\)\) \{ ans = null; step = 1; \}/.test(guideSrc),
  '内存答案在数据被清空后作废');

location.hash = '#/guide/6';
const g6 = ev('UI.render(), document.getElementById("view").innerHTML');
ok(/第 6 步 \/ 6/.test(g6), '带步数参数可落到第 6 步');
ev('STORE.clearAll()');
location.hash = '#/me';
ev('UI.render()');
location.hash = '#/guide';
const g1 = ev('UI.render(), document.getElementById("view").innerHTML');
ok(/第 1 步 \/ 6/.test(g1), '清空全部后重进测评回到第 1 步');
ok(g1.indexOf('第 6 步') === -1, '不再沿用清空前的作答进度');
location.hash = '#/library';

/* 底层 8 模板 / 11 变体权重与文档一致 */
ok(ev('DATA.FAMILIES.length') === 8 && ev('DATA.VARIANTS.length') === 11, '8 个模板 / 11 个固定变体');
ok(ev('DATA.FAMILIES.every(function(f){return f.slots.reduce(function(a,s){return a+s.bp;},0)===10000;})') === true,
  '每个模板默认槽位合计 10000bp');
ok(ev('DATA.VARIANTS.every(function(v){return v.slots.reduce(function(a,s){return a+s.bp;},0)===10000;})') === true,
  '11 个变体槽位合计 10000bp');
ok(ev('DATA.FAMILIES.every(function(f){return f.slots.every(function(s){return !/^(股票|债券)$/.test(s.name);});})') === true,
  '槽位名称可区分地域/类别，无笼统「股票」「债券」');

/* 六种引导卡状态：new / draft / ok / none / stale / error */
console.log('--- 六种状态引导卡 ---');
function leadCard(h) {
  const s = String(h);
  const a = s.indexOf('<div class="card lead">');
  if (a < 0) return '';
  const b = s.indexOf('<div class="card tmpl', a);
  return b > a ? s.slice(a, b) : s.slice(a);
}
function libView() { return leadCard(ev('UI.render(), document.getElementById("view").innerHTML')); }

const GOOD_ANS = {
  bufferMonths: 6, highDebt: 'none', horizon: 10, bigExpense: 'no', maxDD: 20, crashAction: 'hold',
  expYears: '1_3', products: 'index', goldPref: 'unknown', satPref: 'unknown', incomePref: 'unknown',
  oversea: 'yes', initMoney: 100000, monthly: 3000, incomeStable: 'stable'
};
const BAD_ANS = Object.assign({}, GOOD_ANS, { bufferMonths: 1, highDebt: 'high' });
const GA = JSON.stringify(GOOD_ANS), BA = JSON.stringify(BAD_ANS);

ev('STORE.clearMatch(); STORE.setDraft(null)');
let lc = libView();
ok(lc.indexOf('不知道怎么选？') > -1 && lc.indexOf('开启投资方案匹配') > -1
  && lc.indexOf('6个简单问题，约1分钟完成') > -1 && lc.indexOf('data-go="guide"') > -1,
  'new 态：标题 / 按钮 / 用时提示 / 跳问卷');

/* E03：从引导卡进原问卷，题目数量与风险测评页脚未改动 */
ok(ev('MATCH.QUESTIONS.length') === 6, '问卷仍为 6 题');
location.hash = '#/guide';
const guideHtml = ev('UI.render(), document.getElementById("view").innerHTML');
ok(guideHtml.indexOf('风险测评') > -1 && guideHtml.indexOf('data-go="library"') > -1,
  '问卷沿用原页面，顶部返回列表');
ev('STORE.setDraft(null)');
location.hash = '#/library';

ev('STORE.setDraft({ step: 2 })');
lc = libView();
ok(lc.indexOf('继续完善你的投资需求') > -1 && lc.indexOf('继续填写') > -1 && lc.indexOf('data-go="guide"') > -1,
  'draft 态：有草稿时引导继续填写');

ev('STORE.setDraft(null); STORE.saveMatch(' + GA + ', MATCH.match(' + GA + '))');
ok(!!ev('STORE.getMatch().result && STORE.getMatch().result.leadCode'),
  'saveMatch 落库 leadCode 非空（兼容候选 {v:{code}} 结构）');
ok(ev('STORE.getMatch().result.status') === 'ok', '答案集 A 匹配结果 status=ok');
lc = libView();
ok(lc.indexOf('为你匹配的投资组合') > -1 && lc.indexOf('查看匹配方案') > -1 && lc.indexOf('data-go="match"') > -1,
  'ok 态：标题 / 按钮 / 跳匹配结果');

ev('STORE.saveMatch(' + BA + ', MATCH.match(' + BA + '))');
ok(ev('STORE.getMatch().result.status') === 'none', '答案集 B 匹配结果 status=none');
lc = libView();
ok(lc.indexOf('暂未找到符合条件的组合') > -1 && lc.indexOf('查看匹配结果') > -1,
  'none 态：标题 / 按钮与文档一致');

ev('STORE.saveMatch(' + GA + ', MATCH.match(' + GA + '))');
ev('STORE.getMatch().answers.bufferMonths = 1; STORE.getMatch().answers.highDebt = "high";');
lc = libView();
ok(lc.indexOf('重新评估你的投资需求') > -1 && lc.indexOf('重新评估') > -1 && lc.indexOf('data-go="guide"') > -1,
  'stale 态：答案变化后提示重新评估');

ev('window.__gm = STORE.getMatch; STORE.getMatch = function () { throw new Error("boom"); };');
lc = libView();
ok(lc.indexOf('暂时无法获取匹配信息') > -1 && lc.indexOf('重新加载') > -1 && lc.indexOf('data-act="reload"') > -1,
  'error 态：读取异常时降级为重新加载');
ok(lc.indexOf('data-go="') === -1, 'error 态按钮绑定重载动作，不误导跳转');
ev('STORE.getMatch = window.__gm;');
ev('PAGE_ACTIONS.library.reload()');
lc = leadCard(ev('document.getElementById("view").innerHTML'));
ok(lc.indexOf('暂时无法获取匹配信息') === -1, '点重新加载后恢复为正常状态');

ev('STORE.reset(); ENGINE.tick();');
console.log('种子计划 ' + ev('STORE.get().plans.map(p => p.name + "|" + p.status).join(" / ")'));
console.log('种子任务 ' + ev('STORE.get().tasks.map(t => t.type + "|" + t.status).join(" / ")'));

/* 1. 五步建计划 */
location.hash = '#/create';
ev('UI.render()');
['pick("STOCK_BOND")', 'next()', 'next()', 'next()', 'create()'].forEach(fn => {
  try { ev('PAGE_ACTIONS.create.' + fn); } catch (e) { console.log('create.' + fn + ' 抛错 :: ' + e.message); process.exitCode = 1; }
});
const newPid = ev('(STORE.get().plans[STORE.get().plans.length - 1] || {}).id || ""');
ok(!!newPid && ev('STORE.get().plans.length') === 4, '建计划后计划数 4，新 id=' + newPid);
ok(ev('(STORE.plan("' + newPid + '") || {}).status === "ACTIVE"'), '新计划状态 ACTIVE');
ok(ev('(STORE.plan("' + newPid + '") || {holdings:[]}).holdings.length >= 1'), '首笔建仓已生成持仓');
ok(ev('STORE.ledgerOf("' + newPid + '").length >= 1'), '首笔建仓已记账');
ok(ev('((STORE.plan("' + newPid + '")||{}).nextDcaDate||"") > STORE.today()'), '下一次定投日期在未来');

/* 2. 触发定投 → 生成 PENDING 任务 */
ev('STORE.plan("' + newPid + '").nextDcaDate = STORE.today(); ENGINE.tick();');
let dcaId = ev('(STORE.tasksOf("' + newPid + '").filter(t => t.status === "PENDING")[0] || {}).id || ""');
ok(!!dcaId, 'tick 生成待执行定投任务 ' + dcaId);
ok(ev('ENGINE.tick()') === 0, '重复 tick 不重复生成任务（triggerKey 去重）');

/* 3. 现金充足 → 执行 */
const cashBefore = ev('STORE.plan("' + newPid + '").cash');
const ledBefore = ev('STORE.get().ledger.length');
let r = JSON.parse(ev('JSON.stringify(ENGINE.execute("' + dcaId + '"))'));
ok(r.ok && !r.partial, '执行成功 ' + JSON.stringify(r));
ok(ev('STORE.task("' + dcaId + '").status') === 'EXECUTED', '任务状态 EXECUTED');
ok(ev('STORE.get().ledger.length') > ledBefore, '执行写入账本');
ok(ev('STORE.plan("' + newPid + '").cash') === cashBefore, '定投走新增资金，不扣计划现金');
ok(ev('STORE.get().ledger.filter(l => l.type === "DEPOSIT").length') > 0, '定投写入 DEPOSIT 入金账本');
ok(ev('STORE.plan("' + newPid + '").nextDcaDate') > ev('STORE.today()'), '执行后定投日期推进');
ok(JSON.parse(ev('JSON.stringify(ENGINE.execute("' + dcaId + '"))')).ok === false, '重复执行被拒绝');

/* 4. 现金为 0 → BLOCKED；现金不足 → PARTIAL */
ev('STORE.plan("' + newPid + '").cash = 0;' +
   'STORE.newTask({ planId: "' + newPid + '", type: "REBALANCE", dueDate: STORE.today(), amount: 100000,' +
   '  legs: [{ fundCode: "510300", slotKey: "STOCK", side: "BUY", amount: 100000 }], note: "测试挂起" });');
const blockId = ev('STORE.tasksOf("' + newPid + '").filter(t => t.status === "PENDING")[0].id');
r = JSON.parse(ev('JSON.stringify(ENGINE.execute("' + blockId + '"))'));
ok(r.ok === false && ev('STORE.task("' + blockId + '").status') === 'BLOCKED', '零现金 → BLOCKED');

ev('STORE.plan("' + newPid + '").cash = 40000;' +
   'STORE.newTask({ planId: "' + newPid + '", type: "REBALANCE", dueDate: STORE.today(), amount: 100000,' +
   '  legs: [{ fundCode: "510300", slotKey: "STOCK", side: "BUY", amount: 100000 }], note: "测试部分" });');
const partId = ev('STORE.tasksOf("' + newPid + '").filter(t => t.status === "PENDING")[0].id');
r = JSON.parse(ev('JSON.stringify(ENGINE.execute("' + partId + '"))'));
ok(r.ok && r.partial && ev('STORE.task("' + partId + '").status') === 'PARTIAL', '现金不足 → PARTIAL ' + r.msg);
ok(ev('STORE.plan("' + newPid + '").cash') === 0, 'PARTIAL 后现金归零');

/* 5. 跳过 */
ev('STORE.newTask({ planId: "' + newPid + '", type: "DCA", dueDate: STORE.today(), amount: 50000,' +
   '  legs: [{ fundCode: "510300", slotKey: "STOCK", side: "BUY", amount: 50000 }], note: "测试跳过" });');
const skipId = ev('STORE.tasksOf("' + newPid + '").filter(t => t.status === "PENDING")[0].id');
ok(ev('ENGINE.skip("' + skipId + '", "按纪律放弃")') === true, '跳过成功');
ok(ev('STORE.task("' + skipId + '").status') === 'SKIPPED' && !!ev('STORE.task("' + skipId + '").skipReason'), '跳过写入原因');
ok(ev('ENGINE.skip("' + skipId + '")') === false, '已结束任务不能重复跳过');

/* 6. 估值口径自洽 */
const vCheck = JSON.parse(ev('(function () {' +
  'var p = STORE.plan("' + newPid + '"), v = ENGINE.valuation(p);' +
  'return JSON.stringify({ total: v.total, mv: v.mv, cash: v.cash,' +
  '  sum: v.legs.reduce(function (a, l) { return a + l.value; }, 0),' +
  '  bp: v.legs.reduce(function (a, l) { return a + (l.actualBp || 0); }, 0) });' +
  '})()'));
ok(vCheck.total === vCheck.sum, '总市值=各腿之和 ' + vCheck.total);
ok(Math.abs(vCheck.bp - 10000) <= 5, '实际权重合计≈10000bp 实际 ' + vCheck.bp);

/* 7. 预算预占 */
console.log('预算 ' + ev('JSON.stringify(ENGINE.budgetStatus())'));

/* 8. 各页重渲染 */
['tasks', 'me', 'home'].forEach(r2 => {
  location.hash = '#/' + r2;
  const html = String(ev('UI.render(), document.getElementById("view").innerHTML'));
  const bad = /undefined|NaN|\[object Object\]/.test(html);
  ok(html.length > 40 && !bad, '重渲染 ' + r2 + ' len=' + html.length + (bad ? ' 含 undefined/NaN' : ''));
});
location.hash = '#/plan/' + newPid;
const planHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(planHtml.length > 500, '新计划详情 len=' + planHtml.length);

/* ================= V1.1：问卷 / 匹配 / 实验室 / 预填 ================= */
console.log('\n=== V1.1 匹配与实验室 ===');

/* 0. 入口与返回：问卷返回指向组合列表；「我的」不再挂匹配与实验室模块 */
location.hash = '#/guide';
const gHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(gHtml.indexOf('data-go="library"') >= 0, '问卷返回键指向组合列表');
ok(gHtml.slice(0, 220).indexOf('data-go="library"') >= 0, '问卷顶栏返回键落在组合列表');

location.hash = '#/me';
const meHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(meHtml.indexOf('匹配与实验室') < 0, '「我的」已移除匹配与实验室模块');
ok(meHtml.indexOf('账本流水') >= 0 && !/undefined|NaN|\[object Object\]/.test(meHtml), '「我的」其余模块仍在 len=' + meHtml.length);

vm.runInContext([
  'function __ans(patch) {',
  '  var a = MATCH.emptyAnswers();',
  '  var base = { bufferMonths: 6, highDebt: "none", horizon: 7, bigExpense: "no",',
  '    maxDD: 15, crashAction: "hold", expYears: "1_3", products: "index",',
  '    goldPref: "unknown", satPref: "unknown", incomePref: "unknown", oversea: "unknown",',
  '    initMoney: 50000, monthly: 3000, incomeStable: "stable" };',
  '  Object.keys(base).forEach(function (k) { a[k] = base[k]; });',
  '  if (patch) Object.keys(patch).forEach(function (k) { a[k] = patch[k]; });',
  '  return a;',
  '}',
  'window.__ans = __ans;'
].join('\n'), ctx);

/* 1. 问卷校验与步骤定位 */
ok(ev('MATCH.firstUnfinished(MATCH.emptyAnswers())') === 1, '空答卷定位到第 1 步');
ok(ev('MATCH.stepDone(__ans(), 6)') === true, '完整答卷 6 步全部完成');
ok(ev('MATCH.stepDone(__ans(), 3)') === true, '第 3 步（定金额）判定完成');
ok(ev('(function(){var a=__ans(); a.maxDD=null; return MATCH.stepDone(a,3);})()') === false, '缺回撤上限时第 3 步未完成');
ok(ev('(function(){var a=__ans(); a.maxDD=null; return MATCH.firstUnfinished(a);})()') === 3, '缺回撤上限定位到第 3 步');

/* 2. 三态判定 */
const okRes = ev('MATCH.match(__ans())');
ok(okRes.status === 'ok', '合规答卷 status=ok');
ok(okRes.candidates.length >= 1 && okRes.candidates.length <= 3, '候选数在 1..3 实际 ' + okRes.candidates.length);
ok(!!okRes.primary && okRes.primary.money.init === 5000000, '主候选初始金额 50000 元 = ' + (okRes.primary && okRes.primary.money.init) + ' 分');
ok(ev('MATCH.match(__ans({highDebt:"high"})).reason.code') === 'DEBT', '高息负债 -> DEBT 拦截');
ok(ev('MATCH.match(__ans({bufferMonths:1})).reason.code') === 'BUFFER', '安全垫不足 -> BUFFER 拦截');
ok(ev('MATCH.match(__ans({horizon:1})).reason.code') === 'HORIZON', '一年内用钱 -> HORIZON 拦截');

/* 3. 同家族去重 + 排序确定性 */
const fams = okRes.candidates.map(c => c.v.tpl);
ok(new Set(fams).size === fams.length, '候选同家族去重 ' + fams.join('/'));
const codesA = ev('MATCH.match(__ans()).ranked.map(function(c){return c.v.code;}).join(",")');
const codesB = ev('MATCH.match(__ans()).ranked.map(function(c){return c.v.code;}).join(",")');
ok(codesA.length > 0 && codesA === codesB, '同答案两次排序一致 ' + codesA);

/* 4. 金额映射与变体表 */
const mo = JSON.parse(ev('(function(){var m=MATCH.match(__ans()).primary.money;'
  + 'return JSON.stringify({i:m.rows.reduce(function(a,r){return a+r.init;},0), mi:m.init,'
  + ' mo:m.rows.reduce(function(a,r){return a+r.monthly;},0), mm:m.monthly});})()'));
ok(mo.i === mo.mi, '各腿初始金额之和 = 总初始 ' + mo.i + '/' + mo.mi);
ok(mo.mo === mo.mm, '各腿定投之和 = 总定投 ' + mo.mo + '/' + mo.mm);
ok(ev('MATCH.VARIANTS.length') === 11, '变体表 11 个');
ok(ev('MATCH.VARIANTS.every(function(v){return v.slots.reduce(function(a,s){return a+s.bp;},0)===10000;})') === true, '每个变体权重合计 10000bp');
ok(ev('DATA.FAMILIES.length') === 8, '家族表 ' + ev('DATA.FAMILIES.length') + ' 个');
ok(ev('DATA.FAMILIES.every(function(f){return !!DATA.resolveVariant(f.defaultVariant);})') === true, '每个家族的默认变体都可解析');

/* 5. 回测报告（标准模型：status + gaps） */
const rep = JSON.parse(ev('(function(){'
  + 'var v = DATA.resolveVariant("SB60");'
  + 'var r = BACKTEST.report(BACKTEST.rowsOf(v.slots), {purpose:"DETAIL_BASELINE", code:v.code, name:v.name, years:10});'
  + 'var m = r.metrics || {};'
  + 'return JSON.stringify({'
  + '  ok: !!r.ok, status: r.status, demo: r.demo, purpose: r.purpose,'
  + '  years: (r.actual && r.actual.years) || 0,'
  + '  weeks: (r.actual && r.actual.weeks) || 0,'
  + '  reqYears: (r.requested && r.requested.years) || 0,'
  + '  curve: (r.curve && r.curve.length) || 0,'
  + '  benchCurve: (r.benchCurve && r.benchCurve.length) || 0,'
  + '  annual: (r.annual && r.annual.length) || 0,'
  + '  stress: Array.isArray(r.stress) ? r.stress.length : -1,'
  + '  scen: MATCH.SCENARIOS.length,'
  + '  gaps: (r.gaps && r.gaps.length) || 0,'
  + '  msg: !!r.message,'
  + '  hasCagr: m.cagr != null, hasMdd: m.mdd != null,'
  + '  hasVol: m.vol != null, hasSharpe: m.sharpe != null,'
  + '  cmp: !!(r.compare && r.compare.strat && r.compare.bench),'
  + '  cmpWeeks: (r.compare && r.compare.weeks) || 0'
  + '});})()'));
ok(rep.ok === true, '回测 report ok');
ok(rep.status === 'READY' || rep.status === 'PARTIAL', '回测状态 = ' + rep.status);
ok(rep.demo === true && rep.purpose === 'DETAIL_BASELINE', '回测标注演示数据 + purpose=' + rep.purpose);
ok(rep.reqYears === 10, '默认请求区间 10 年');
ok(rep.weeks >= 8 && rep.curve > 0, '曲线含 ' + rep.curve + ' 点 / ' + rep.weeks + ' 周（' + rep.years + ' 年）');
ok(rep.benchCurve > 0 && rep.cmpWeeks === rep.weeks, '基准曲线 ' + rep.benchCurve + ' 点，与策略同区间 ' + rep.cmpWeeks);
ok(rep.hasCagr && rep.hasMdd && rep.hasVol && rep.hasSharpe, '指标齐全 cagr/mdd/vol/sharpe');
ok(rep.annual > 0, '年度分解 ' + rep.annual + ' 段');
ok(rep.stress === rep.scen, '压力测试覆盖 ' + rep.stress + '/' + rep.scen + ' 个情景');
ok(rep.cmp && rep.msg, '含同期对比与说明文案');
ok(rep.gaps >= 0, '缺口清单可用（' + rep.gaps + ' 条）');

/* 6. 匹配页渲染 + 存入后实验室可读 */
location.hash = '#/match';
const mHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(mHtml.length > 40 && !/undefined|NaN|\[object Object\]/.test(mHtml), 'match 首屏 len=' + mHtml.length);
ev('STORE.saveMatch(__ans(), MATCH.match(__ans()));');

/* 7. 实验室已降级为重定向入口 */
ev('STORE.setLab({ years: 4, rebalanceBp: 500 });');
location.hash = '#/lab';
const lab1 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(lab1.length > 40 && !/undefined|NaN|\[object Object\]/.test(lab1), 'lab 卡片 len=' + lab1.length);
ok(/并入|详情/.test(lab1), 'lab 文案说明已并入结构详情');
ok(lab1.indexOf('data-go="detail/') >= 0, 'lab 含跳详情入口');
ok(lab1.indexOf('演示') >= 0, 'lab 标注演示数据');

/* 7b. 结构详情页 */
location.hash = '#/detail/SB60';
const d1 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(d1.length > 800 && !/undefined|NaN|\[object Object\]/.test(d1), 'detail 默认 len=' + d1.length);
ok(/数据完整|部分区间|暂不可算/.test(d1), 'detail 展示数据状态');
ok(d1.indexOf('返回组合列表') >= 0, 'detail 含返回入口');
ok(d1.indexOf('资产配置') >= 0, 'detail 含资产配置区块');
ok(d1.indexOf('为什么这样投资') >= 0, 'detail 含为什么这样投资');
ok(d1.indexOf('历史投资表现') >= 0, 'detail 含历史投资表现');
ok(d1.indexOf('逐年收益') >= 0, 'detail 含逐年收益');
ok(d1.indexOf('如果遇到市场大跌') >= 0, 'detail 含极端行情区块');
ok(d1.indexOf('如何执行这套策略') >= 0, 'detail 含执行清单');
ok(d1.indexOf('进阶回测与专业指标') >= 0 && d1.indexOf('class="fold"') >= 0, 'detail 含可折叠进阶区');
ok(d1.indexOf('创建投资计划') >= 0, 'detail含底部创建按钮');
ok(d1.indexOf('from=detail') >= 0, 'detail 创建按钮带 from=detail');
ok(d1.indexOf('20/80') >= 0 && d1.indexOf('80/20') >= 0, 'detail 含四档分段控件');
ok(d1.indexOf('演示') >= 0, 'detail 明确标注演示数据');
location.hash = '#/detail/SB60?y=3';
const d2 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(d2.length > 800, 'detail 3 年 len=' + d2.length);
ok(d1 !== d2 && d2.indexOf('3 年') >= 0, '区间切换生效（3 年）');
location.hash = '#/detail/NOPE';
const d3 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(d3.length > 400 && !/undefined|NaN|\[object Object\]/.test(d3), '未知 code 兜底不崩 len=' + d3.length);
ok(ev('BACKTEST.selfTest().ok') === true, 'BACKTEST.selfTest 通过');

/* 6d. 从组合详情进入建计划：跳过选模板，直落定金额 */
location.hash = '#/create/SB60?from=detail';
const cd = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(cd.indexOf('第 3 步 · 定金额') >= 0, '从详情进入建计划落在第 3 步');
ok(cd.indexOf('先选一个模板') < 0, '从详情进入不再回到模板列表');
ok(cd.indexOf('detail/SB60') >= 0, '从详情进入返回键指向详情页');
ok(cd.length > 800 && !/undefined|NaN|\[object Object\]/.test(cd), '详情进入建计划 len=' + cd.length);

/* 7c. 报告三种 status 直测 */
const stat = JSON.parse(ev('(function(){'
  + 'var v = DATA.resolveVariant("SB60");'
  + 'var good = BACKTEST.rowsOf(v.slots);'
  + 'var all = good.map(function(r){return {name:r.name, cls:r.cls, bp:r.bp, fundCode:"NOPE"};});'
  + 'var r1 = BACKTEST.report(all, {years:10});'
  + 'var w = DATA.resolveVariant("ALL_WEATHER");'
  + 'var wide = BACKTEST.rowsOf(w.slots).slice().sort(function(a,b){return a.bp-b.bp;});'
  + 'var tiny = wide[0];'
  + 'var mixed = wide.map(function(r){return r === tiny ? {name:r.name, cls:r.cls, bp:r.bp, fundCode:"NOPE"} : r;});'
  + 'var r2 = BACKTEST.report(mixed, {years:10});'
  + 'var r3 = BACKTEST.report(good, {years:10});'
  + 'return JSON.stringify({a:r1.status, b:r2.status, c:r3.status,'
  + '  gapA:(r1.gaps&&r1.gaps.length)||0, gapB:(r2.gaps&&r2.gaps.length)||0,'
  + '  okA:!!r1.ok, reasonA:!!r1.reason, okB:!!r2.ok,'
  + '  covB:(r2.actual&&r2.actual.coverage)||0, tinyBp: tiny.bp, legsWide: wide.length});})()'));
ok(stat.a === 'UNAVAILABLE', '全空数据 -> ' + stat.a);
ok(stat.okA === false && stat.reasonA === true && stat.gapA > 0, '不可算时给原因与缺口清单');
ok(stat.b === 'PARTIAL' && stat.okB === true, '少一条腿 -> ' + stat.b + '（缺口 ' + stat.gapB + ' 条，覆盖 ' + stat.covB + '）');
ok(stat.c === 'READY' || stat.c === 'PARTIAL', '完整数据 -> ' + stat.c);

/* 9. 匹配结果页（有答案时） */
ev('STORE.saveMatch(__ans(), MATCH.match(__ans()));');
location.hash = '#/match';
const mHtml2 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
if (process.env.SMOKE_DUMP) require('fs').writeFileSync(process.env.SMOKE_DUMP, mHtml2);
ok(mHtml2.length > 1000 && !/undefined|NaN|\[object Object\]/.test(mHtml2), 'match 带结果 len=' + mHtml2.length);

/* 8. 匹配结果预填建计划 */
const pcode = okRes.primary.v.code;
location.hash = '#/create/' + pcode + '?from=match';
const cHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(cHtml.indexOf('第 2 步 · 看权重') >= 0, '从匹配进入建计划落在第 2 步');
ok(cHtml.length > 1000 && !/undefined|NaN|\[object Object\]/.test(cHtml), '预填页 len=' + cHtml.length);
ev('PAGE_ACTIONS.create.next();');
const cHtml3 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(cHtml3.indexOf('第 3 步 · 定金额') >= 0, '下一步到第 3 步（定金额）');
ok(/value="50000"/.test(cHtml3) && /value="3000"/.test(cHtml3), '预填沿用问卷金额 50000 / 3000');

/* 10. 端到端：预填页 -> 建计划 -> 落库 -> 计划页可读 */
ev('window.__plansBefore = STORE.load().plans.length;');
ev('PAGE_ACTIONS.create.next();');
const cHtml4 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(cHtml4.indexOf('第 4 步 · 开规则') >= 0, '再下一步到第 4 步（开规则）');
ev('PAGE_ACTIONS.create.next();');
const cHtml5 = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(cHtml5.indexOf('第 5 步 · 确认') >= 0, '再下一步到第 5 步（确认）');
ok(cHtml5.length > 500 && !/undefined|NaN|\[object Object\]/.test(cHtml5), '确认页 len=' + cHtml5.length);
ev('window.__created = PAGE_ACTIONS.create.create && window.PAGE_ACTIONS.create;');
ev('(function(){ try { window.__newP = PAGE_ACTIONS.create.create(); } catch (e) { window.__newP = null; window.__createErr = String(e); } })();');

const e2e = JSON.parse(ev('(function(){' +
  'var s = STORE.load(), after = s.plans.length;' +
  'var p = s.plans[s.plans.length - 1] || {};' +
  'var invest = (p.holdings || []).reduce(function (a, h) { return a + h.cost; }, 0) + (p.cash || 0);' +
  'return JSON.stringify({' +
  '  err: window.__createErr || null,' +
  '  before: window.__plansBefore, after: after,' +
  '  tpl: p.templateCode, preset: p.presetStockBp,' +
  '  bpSum: (p.slots || []).reduce(function (a, x) { return a + x.bp; }, 0),' +
  '  legs: (p.slots || []).length, invest: invest, target: p.targetAmount, dca: p.dcaAmount,' +
  '  rules: p.rules ? Object.keys(p.rules).length : 0, id: p.id || null, name: p.name || ""' +
  '});' +
  '})()'));
ok(!e2e.err, '建计划无运行时异常' + (e2e.err ? ' -> ' + e2e.err : ''));
ok(e2e.after === e2e.before + 1, '计划落库 ' + e2e.before + ' -> ' + e2e.after);
ok(e2e.tpl === okRes.primary.v.tpl, '计划模板来自匹配候选 ' + e2e.tpl);
ok(e2e.bpSum === 10000 && e2e.legs === okRes.primary.v.slots.length,
  '计划腿数与权重对齐 ' + e2e.legs + ' 腿 / ' + e2e.bpSum + 'bp');
ok(e2e.invest === e2e.target && e2e.target === 5000000,
  '建仓金额 = 首笔资金 ' + e2e.invest + '/' + e2e.target);
ok(e2e.dca === 300000, '定投金额沿用问卷 3000 元 = ' + e2e.dca);
ok(e2e.rules === 5, '规则集完整 ' + e2e.rules + ' 条');

location.hash = '#/plan/' + e2e.id;
const newPlanHtml = String(ev('UI.render(), document.getElementById("view").innerHTML'));
ok(newPlanHtml.indexOf(e2e.name) >= 0 && !/undefined|NaN|\[object Object\]/.test(newPlanHtml),
  '新计划详情可达，标题=' + e2e.name + ' len=' + newPlanHtml.length);
