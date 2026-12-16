# AGENTS.md

给在本仓库工作的 AI 助手（以及新加入的工程师）的操作手册。读完这一页应当能做到：知道代码怎么跑、改哪里、不能碰什么。

---

## 1. 三十秒上手

```bash
node tools/smoke.js          # 唯一必须记住的命令，无依赖，跑完看 PASS/FAIL
python3 -m http.server 8080  # 本地预览（或直接 open index.html）
```

没有 `package.json`、没有构建、没有 `node_modules`、没有测试框架。改完文件刷新浏览器即可。**不要**引入打包器、框架或 npm 依赖 —— 这个项目的核心约束就是「零依赖、单文件可直接打开」。

---

## 2. 架构：一条从数据到页面的直线

```
js/data.js      静态数据（组合/变体/资产/基金/规则默认值）
     ↓
js/market.js    行情（演示引擎，按代码+种子合成）
     ↓
js/engine.js    策略计算（估值 / 规则判定 / tick / 预算 / 执行）
js/backtest.js  回测（吃 market，出指标）
js/match.js     问卷 → 打分 → 候选
     ↓
js/store.js     状态（localStorage）+ 增删改查 + 播种
     ↓
js/ui.js        渲染内核（路由 / 格式化 / 图形 / 弹层）
js/pages/*.js   10 个页面模块，只负责拼 HTML 字符串
js/app.js       启动 + 全局事件委托
```

脚本装载顺序写在 `index.html` 里，**顺序即依赖**：`data → market → engine → backtest → match → store → ui → pages → app`。新增文件要插到正确位置，否则 `undefined` 报错。

页面模块的写法：`(function(){ UI.register('routeName', fn) })()`，`fn` 返回 HTML 字符串，事件靠 `data-nav` / `data-go` / `data-act` 属性委托到 `app.js`，**不要在页面里绑 addEventListener**。

---

## 3. 硬性不变量（改了就是 bug）

1. **金额一律用「分」的整数。** 不要用浮点存钱。`150050` 表示 1500.50 元。
2. **比例一律用「基点」的整数。** `10000 = 100%`，`6000 = 60%`。不要用 `0.6`。
3. **每个组合的槽位比例之和必须恰好 10000。** `tools/smoke.js` 会逐卡片断言，不满足直接 FAIL。
4. **家族 / 变体只在 `js/data.js` 定义一次。** 页面和 `match.js` 只做引用（`DATA.variantOf(code)` / `DATA.resolveVariant(code)`）。曾经出现过两份定义漂移的问题，不要重犯。
5. **演示数据的标记不能删。** `js/backtest.js` 的 `demo: true`、界面上的「演示数据」标签、README 的演示声明 —— 这些是产品的诚信底线，不是可以优化的 UI 冗余。
6. **不引入网络请求。** 应用必须能离线、能在 `file://` 下打开。字体加载失败要能优雅回退。

---

## 4. 常见改动怎么做

### 新增一个组合
在 `js/data.js` 的 `FAMILIES` 里加一项：`code` / `name` / `en` / `tagline` / `tint` / `slots[]`（每个槽位 `name` + `bp` + `fundCode`）/ `variants[]` / `defaultVariant`。
槽位 `bp` 之和必须 = 10000。加完跑 `node tools/smoke.js`，列表页与详情页会自动接上，不需要改页面代码。

### 新增一个配置方案（档位）
在 `VARIANTS` 里加一项，并把它的 `code` 加入对应家族的 `variants` 数组。列表页的「N 种配置方案」标签和档位 chip 都是按数组长度自动渲染的。

### 新增一条策略规则
1. `js/data.js` 的规则默认值里加阈值；
2. `js/engine.js` 的判定函数里加分支，产出任务对象（含类型、金额、原因文案）；
3. 新任务类型要同步加到 `js/pages/me.js` 的 `TYPE` 映射表，否则账本里会显示原始英文枚举；
4. `tools/smoke.js` 补一段断言。

### 改页面文案
直接改对应 `js/pages/*.js` 里的模板字符串。注意所有插值都要过 `UI.esc()`，这是防 XSS 的唯一防线（虽然当前数据都是本地的，但别松这个口子）。

### 加一个页面
1. 新建 `js/pages/xxx.js`，`UI.register('xxx', fn)`；
2. `index.html` 里加 `<script>`，位置在 `app.js` 之前；
3. 若要进底栏高亮映射，更新 `js/ui.js` 的 `TAB_OF`；
4. `tools/smoke.js` 的路由渲染清单里加一条。

---

## 5. 测试怎么写

`tools/smoke.js` 是一个手写 DOM 垫片 + `vm` 沙箱，把每个路由渲染一遍、把回测和匹配跑一遍、断言关键文案与数值。它是纯字符串/数值断言，没有浏览器交互模拟。

- 加断言的写法：`ok(条件, '用例名')`；
- 新增依赖 DOM 的渲染要确认垫片支持的方法（`querySelector` / `classList` / `dataset` 等）够用，不够就扩垫片，别改成 jsdom；
- 目标是 `0 FAIL`。当前基线：**183 PASS / 0 FAIL**，改动后不应低于这个数。

---

## 6. 不要做的事

- 不要提交 `.env`、任何 key / token / 密码 / 真实账户截图。`.gitignore` 已覆盖，别绕。
- 不要把真实的个人资产数据写进演示种子数据（`js/store.js`）。演示数据必须虚构。
- 不要擅自把回测改成「看起来更亮眼」的参数。演示引擎的风格参数是为了跑通流程，不是为了好看。
- 不要为了「现代化」引入框架或构建链。这个项目的价值之一就是双击 `index.html` 就能用。
- 不要删 `docs/` 里的历史需求台账。它是「哪些做了、哪些没做」的唯一记录，删了就没有对账依据。

---

## 7. 提交规范

```
<type>: <一句话说明>
```

`type` 取 `feat` / `fix` / `docs` / `refactor` / `chore`。
涉及版本功能变更时：更新 `js/data.js` 的 `TPL_VERSION`、更新 `CHANGELOG.md`、跑一遍 smoke，三件事一起做。

---

## 8. 当前状态速览

- 版本 V1.2.2，功能完整可用，全流程可走通。
- 最大缺口：无数据导出/导入（清缓存即丢）、无真实行情、无账号同步。
- 详细条目见 `docs/requirements.md`，数据口径见 `docs/data-and-demo.md`。