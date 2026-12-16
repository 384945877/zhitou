/* ===========================================================
   data.js —— 静态定义：资产大类 / 模板 / 槽位 / 候选基金 / 规则矩阵
   所有金额单位为「分」，权重单位为「基点」(10000bp = 100%)
   =========================================================== */
window.DATA = (function () {

  /* ---------- 资产大类 ---------- */
  const CLASSES = {
    STOCK:  { id: 'STOCK',  name: '股票',  color: '#6E6C9E', tint: 't-indigo', desc: '权益类资产，长期收益来源，波动最大' },
    BOND:   { id: 'BOND',   name: '债券',  color: '#7FB2BC', tint: 't-teal',   desc: '固收类资产，压舱石，与股票相关性低' },
    CASH:   { id: 'CASH',   name: '现金',  color: '#D9976A', tint: 't-orange', desc: '货币/短债，随时可用的弹药与安全垫' },
    GOLD:   { id: 'GOLD',   name: '黄金',  color: '#B78652', tint: 't-gold',   desc: '实物黄金/商品，抗通胀与危机对冲' },
    REIT:   { id: 'REIT',   name: '另类',  color: '#7E9B7A', tint: 't-sage',   desc: 'REITs/资源等，分散股票债券的同涨同跌' }
  };

  /* ---------- 模板版本号 ----------
     模板结构（槽位名称 + 权重）有任何改动都必须升版本号，
     新建计划写入当时的版本号，已存在的计划不随模板静默变化。 */
  const TPL_VERSION = '1.2.2';

  /* ---------- 8 个标准模板 ----------
     slots 是唯一事实源：权重、槽位名称、槽位数量都从这里读，
     列表 / 详情 / 匹配结果 / 回测 / 建仓预览不许各自拼一套。 */
  const TEMPLATES = [
    {
      code: 'STOCK_BOND', name: '经典股债', en: 'Classic Stock-Bond', tint: 't-indigo',
      tagline: '兼顾长期增长与风险控制。',
      note: '四档只差股债比例，档位越高波动越大，回撤也越深。',
      holdYears: 5,
      presets: [
        { label: '稳健 20/80', stock: 2000 },
        { label: '平衡 40/60', stock: 4000 },
        { label: '成长 60/40', stock: 6000 },
        { label: '进取 80/20', stock: 8000 }
      ],
      defaultPreset: 6000,
      rationale: '股债相关性长期偏低，再平衡赚的是「波动红利」：涨多的卖掉一点，跌多的补一点。',
      unsuitable: '受不了账户浮亏 15% 以上的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: false, valuation: false }
    },
    {
      code: 'GLOBAL_EQUITY', name: '全球宽基', en: 'Global Broad Market', tint: 't-sage',
      tagline: '分散地域风险，参与全球市场增长。',
      note: '全部是股票，没有债券与现金缓冲，波动和回撤都比股债组合大。',
      holdYears: 7,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 4000 },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 6000 }
      ],
      presets: null,
      rationale: '股票内部再分散，降低单一市场的政策与汇率风险敞口；代价是没有固收资产托底。',
      unsuitable: '只想持有一只基金、不想同时管两个市场的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: true, valuation: false }
    },
    {
      code: 'THREE_FUND', name: '全球三基金', en: 'Three-Fund', tint: 't-teal',
      tagline: '三类资产，简单分散，长期投资。',
      note: '三块积木就够覆盖本地股票、海外股票和债券，费用低、好坚持。',
      holdYears: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 3000 },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 4000 },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 3000 }
      ],
      presets: null,
      rationale: '最少的三块积木搭出完整市场暴露，费用最低、最容易坚持。',
      unsuitable: '想要行业主题弹性的人',
      rules: { dca: true, rebalance: true, drawdownBuy:true, takeProfit: false, valuation: false }
    },
    {
      code: 'PERMANENT', name: '永久投资', en: 'Permanent Portfolio', tint: 't-gold',
      tagline: '多元资产配置，应对不同经济环境。',
      note: '股票、长期国债、黄金、现金各占四分之一，只有一种资产大涨的年份就会显得平淡。',
      holdYears: 10,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 2500 },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 2500 },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 2500 },
        { key: 'CASH', name: '现金', cls: 'CASH', bp: 2500 }
      ],
      presets: null,
      rationale: '繁荣、通缩、通胀、衰退四种环境各有一种资产负责，任一年份总有一块在涨。',
      unsuitable: '追求高收益、怕长期跑输指数的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: false, valuation: false }
    },
    {
      code: 'ALL_WEATHER', name: '全天候', en: 'All Weather', tint: 't-teal',
      tagline: '分散经济周期变化带来的风险。',
      note: '债券占一半以上，靠久期长短搭配来接住不同阶段的利率变化，牛市里通常跑不赢纯股票。',
      holdYears: 8,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 1500 },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 1500 },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 4000 },
        { key: 'MTB', name: '中期国债', cls: 'BOND', bp: 1500 },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 750 },
        { key: 'COMMOD', name: '商品', cls: 'REIT', bp: 750 }
      ],
      presets: null,
      rationale: '债券权重最高，因为它在多数危机里是唯一同时上涨的资产；用杠杆差距抵消波动差距。',
      unsuitable: '把「收益不够高」当成失败的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: false, valuation: false }
    },
    {
      code: 'GOLDEN_BUTTERFLY', name: '黄金蝴蝶', en: 'Golden Butterfly', tint: 't-gold',
      tagline: '兼顾长期增长与资产防御。',
      note: '五块各占两成，股票里拆出小盘价值，同时保留长短期国债和黄金做防御。',
      holdYears: 8,
      slots: [
        { key: 'LARGE', name: 'A股大盘', cls: 'STOCK', bp: 2000 },
        { key: 'SMALLV', name: 'A股小盘价值', cls: 'STOCK', bp: 2000 },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 2000 },
        { key: 'STB', name: '短期国债', cls: 'BOND', bp: 2000 },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 2000 }
      ],
      presets: null,
     rationale: '在永久组合基础上把股票拆成大小盘，牺牲一点稳定性换取更高的长期年化。',
      unsuitable: '不能接受组合里有 4 类以上资产的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: false, valuation: false }
    },
    {
      code: 'CORE_SATELLITE', name: '核心卫星', en: 'Core-Satellite', tint: 't-indigo',
      tagline: '长期配置为主，兼顾行业投资机会。',
      note: '大头放宽基和债券，两成留给行业主题；卫星越大，组合就越像单押一个行业。',
      holdYears: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 4000 },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 2000 },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 2000 },
        { key: 'THEME', name: '行业主题', cls: 'STOCK', bp: 2000 }
      ],
      presets: null,
      rationale: '卫星仓位的意义是让你有地方释放「想赌一把」的冲动，从而不去动核心仓位。',
      unsuitable: '会忍不住把卫星越加越大的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: true, valuation: false }
    },
    {
      code: 'DIVIDEND_INCOME', name: '红利收息', en: 'Dividend Income', tint: 't-orange',
      tagline: '关注长期分红与投资现金流。',
      note: '用高分红股票和债券换现金流，净值涨得慢，短期总回报可能落后。',
      holdYears: 6,
      slots: [
        { key: 'DIV', name: 'A股红利', cls: 'STOCK', bp: 4000 },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 5000 },
        { key: 'CASH', name: '现金', cls: 'CASH', bp: 1000 }
      ],
      presets: null,
      rationale: '把评价标准从「涨了多少」换成「分了多少」，用现金流对抗拿不住的问题。',
      unsuitable: '处在纯积累期、还不需要现金流的人',
      rules: { dca: true, rebalance: true, drawdownBuy: true, takeProfit: false, valuation: true }
    }
  ];

  /* ---------- 候选基金（演示数据） ---------- */
  // cls: 资产大类；vol: 年化波动率；div: 年化分红率(bp)；fee: 费率(bp)
  const FUNDS = {
    STOCK: [
      { code: '510300', name: '沪深300ETF',       cls: 'STOCK', vol: 0.19, div: 180, fee: 50,  tag: 'A股宽基' },
      { code: '159915', name: '创业板ETF',        cls: 'STOCK', vol: 0.29, div: 60,  fee: 50,  tag: '成长' },
      { code: '513100', name: '纳斯达克100ETF',   cls: 'STOCK', vol: 0.22, div: 70,  fee: 60,  tag: '海外' },
      { code: '513500', name: '标普500ETF',       cls: 'STOCK', vol: 0.17, div: 130, fee: 60,  tag: '海外' },
      { code: '159920', name: '恒生ETF',          cls: 'STOCK', vol: 0.24, div: 260, fee: 60,  tag: '港股' },
      { code: '512890', name: '红利低波ETF',      cls: 'STOCK', vol: 0.15, div: 420, fee: 50,  tag: '红利' },
      { code: '515180', name: '红利ETF',          cls: 'STOCK', vol: 0.16, div: 450, fee: 50,  tag: '红利' },
      { code: '512660', name: '军工ETF',          cls: 'STOCK', vol: 0.32, div: 30,  fee: 50,  tag: '主题' },
      { code: '512480', name: '半导体ETF',        cls: 'STOCK', vol: 0.36, div: 20,  fee: 50,  tag: '主题' },
      { code: '159949', name: '创业板50ETF',      cls: 'STOCK', vol: 0.30, div: 50,  fee: 50,  tag: '小盘成长' },
      { code: '512100', name: '中证1000ETF',      cls: 'STOCK', vol: 0.27, div: 80,  fee: 50,  tag: '小盘价值' }
    ],
    BOND: [
      { code: '511260', name: '十年国债ETF',      cls: 'BOND', vol: 0.05, div: 260, fee: 20, tag: '长久期' },
      { code: '511010', name: '国债ETF',          cls: 'BOND', vol: 0.03, div: 240, fee: 20, tag: '中久期' },
      { code: '511360', name: '短融ETF',          cls: 'BOND', vol: 0.01, div: 210, fee: 20, tag: '短久期' },
      { code: '511380', name: '可转债ETF',        cls: 'BOND', vol: 0.09, div: 120, fee: 30, tag: '含权' },
      { code: '000032', name: '易方达信用债A',    cls: 'BOND', vol: 0.02, div: 330, fee: 30, tag: '信用债' }
    ],
    CASH: [
      { code: '511990', name: '华宝添益',          cls: 'CASH', vol: 0.002, div: 160, fee: 0, tag: '货币ETF' },
      { code: '000198', name: '天弘余额宝',        cls: 'CASH', vol: 0.002, div: 150, fee: 0, tag: '货币' },
      { code: '511880', name: '银华日利',          cls: 'CASH', vol: 0.002, div: 165, fee: 0, tag: '货币ETF' }
    ],
    GOLD: [
      { code: '518880', name: '黄金ETF',           cls: 'GOLD', vol: 0.13, div: 0, fee: 50, tag: '实物金' },
      { code: '161226', name: '国投白银LOF',       cls: 'GOLD', vol: 0.24, div: 0, fee: 60, tag: '贵金属' }
    ],
    REIT: [
      { code: '508000', name: '华安张江REIT',      cls: 'REIT', vol: 0.14, div: 520, fee: 40, tag: '产业园' },
      { code: '180101', name: '蛇口产园REIT',      cls: 'REIT', vol: 0.15, div: 480, fee: 40, tag: '产业园' }
    ]
  };

  /* ---------- 规则矩阵（PRD 固定，不可自定义） ---------- */
  const RULES = {
    DCA: {
      code: 'DCA', name: '定期投入', icon: '📅', fixed: true,
      desc: '按固定周期买入固定金额，把择时交给日历',
      options: [
        { key: 'WEEKLY',  label: '每周',  days: 7 },
        { key: 'MONTHLY', label: '每月',  days: 30 },
        { key: 'QUARTERLY', label: '每季', days: 90 }
      ]
    },
    REBALANCE: {
      code: 'REBALANCE', name: '阈值再平衡', icon: '⚖️', fixed: true,
      desc: '任一资产偏离目标权重超过 5 个百分点，就调回目标',
      thresholdBp: 500,
      locked: true
    },
    DRAWDOWN_BUY: {
      code: 'DRAWDOWN_BUY', name: '回撤加仓', icon: '📉', fixed: true,
      desc: '组合从高点回撤达阈值时，动用现金按档位买入股票类',
      tiers: [
        { dd: 10, ratio: 1000, label: '回撤 10%' },
        { dd: 20, ratio: 2500, label: '回撤 20%' },
        { dd: 30, ratio: 4000, label: '回撤 30%' },
        { dd: 40, ratio: 2500, label: '回撤 40%' }
      ],
      note: '四档合计 100% 现金弹药，越跌越买、买完为止'
    },
    TAKE_PROFIT: {
      code: 'TAKE_PROFIT', name: '分批止盈', icon: '🌱', fixed: true,
      desc: '单类资产累计涨幅达阈值，卖出一部分剩余份额',
      tiers: [
        { gain: 30, sellRatio: 2000, label: '涨 30%，卖 20%' },
        { gain: 50, sellRatio: 3000, label: '涨 50%，再卖 30%' },
        { gain: 80, sellRatio: 5000, label: '涨 80%，再卖 50%' }
      ],
      note: '卖的是剩余份额的比例，越涨越少卖，留底仓不下车'
    },
    VALUATION: {
      code: 'VALUATION', name: '估值分位', icon: '📊', fixed: true,
      desc: '标的估值历史分位低于 20% 加倍投入，高于 80% 暂停投入并提示减仓',
      lowBp: 2000, highBp: 8000
    }
  };

  /* ---------- 任务状态机 ---------- */
  const TASK_STATUS = {
    PENDING:   { label: '待执行', badge: 'indigo' },
    BLOCKED:   { label: '资金不足', badge: 'warn' },
    PARTIAL:   { label: '部分执行', badge: 'gold' },
    EXECUTED:  { label: '已执行', badge: 'sage' },
    SKIPPED:   { label: '已跳过', badge: 'gray' },
    CANCELLED: { label: '已取消', badge: 'gray' },
    EXPIRED:   { label: '已过期', badge: 'gray' }
  };

  const RISK_ORDER = { '低': 1, '中低': 2, '中': 3, '中高': 4, '高': 5 };

  /* ===========================================================
     V1.2 家族 / 变体注册表
     8 个家族（TEMPLATES）+ 11 个可回测变体（VARIANTS）
     变体的 slots 权重合计必须为 10000bp，cls 决定风险归因
     =========================================================== */
  const F = {
    STOCK: '510300', SMALLV: '512100', THEME: '512480', DIV: '515180',
    BOND: '511260', LTB: '511260', MTB: '511010', STB: '511360',
    CASH: '511990', GOLD: '518880', COMMOD: '161226', OVERSEA: '513100',
    REIT: '508000', STOCK_SAT: '159915'
  };

  const VARIANTS = [
    {
      code: 'SB20', tpl: 'STOCK_BOND', preset: 2000, tint: 't-indigo',
      name: '经典股债 · 稳健 20/80', label: '股 20 / 债 80', holdYears: 3, simplicity: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 2000, fundCode: F.STOCK },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 8000, fundCode: F.BOND }
      ]
    },
    {
      code: 'SB40', tpl: 'STOCK_BOND', preset: 4000, tint: 't-indigo',
      name: '经典股债 · 平衡 40/60', label: '股 40 / 债 60', holdYears: 5, simplicity: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 4000, fundCode: F.STOCK },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 6000, fundCode: F.BOND }
      ]
    },
    {
      code: 'SB60', tpl: 'STOCK_BOND', preset: 6000, tint: 't-indigo',
      name: '经典股债 · 成长 60/40', label: '股 60 / 债 40', holdYears: 5, simplicity: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 6000, fundCode: F.STOCK },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 4000, fundCode: F.BOND }
      ]
    },
    {
      code: 'SB80', tpl: 'STOCK_BOND', preset: 8000, tint: 't-indigo',
      name: '经典股债 · 进取 80/20', label: '股 80 / 债 20', holdYears: 7, simplicity: 5,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 8000, fundCode: F.STOCK },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 2000, fundCode: F.BOND }
      ]
    },
    {
      code: 'GLOBAL_EQUITY', tpl: 'GLOBAL_EQUITY', tint: 't-sage',
      name: '全球宽基', label: 'A股 40 / 海外 60', holdYears: 7, simplicity: 3, oversea: true,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 4000, fundCode: F.STOCK },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 6000, fundCode: F.OVERSEA }
      ]
    },
    {
      code: 'THREE_FUND', tpl: 'THREE_FUND', tint: 't-teal',
      name: '全球三基金', label: 'A股 30 / 海外 40 / 债 30', holdYears: 5, simplicity: 4, oversea: true,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 3000, fundCode: F.STOCK },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 4000, fundCode: F.OVERSEA },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 3000, fundCode: F.BOND }
      ]
    },
    {
      code: 'PERMANENT', tpl: 'PERMANENT', tint: 't-gold',
      name: '永久投资', label: '股 25 / 长债 25 / 金 25 / 现金 25', holdYears: 10, simplicity: 4, gold: true,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 2500, fundCode: F.STOCK },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 2500, fundCode: F.LTB },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 2500, fundCode: F.GOLD },
        { key: 'CASH', name: '现金', cls: 'CASH', bp: 2500, fundCode: F.CASH }
      ]
    },
    {
      code: 'ALL_WEATHER', tpl: 'ALL_WEATHER', tint: 't-teal',
      name: '全天候', label: '股 30 / 债 55 / 金 7.5 / 商品 7.5', holdYears: 8, simplicity: 3, gold: true,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 1500, fundCode: F.STOCK },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 1500, fundCode: F.OVERSEA },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 4000, fundCode: F.LTB },
        { key: 'MTB', name: '中期国债', cls: 'BOND', bp: 1500, fundCode: F.MTB },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 750, fundCode: F.GOLD },
        { key: 'COMMOD', name: '商品', cls: 'REIT', bp: 750, fundCode: F.COMMOD }
      ]
    },
    {
      code: 'GOLDEN_BUTTERFLY', tpl: 'GOLDEN_BUTTERFLY', tint: 't-gold',
      name: '黄金蝴蝶', label: '大盘 20 / 小盘价值 20 / 债 40 / 金 20', holdYears: 8, simplicity: 4, gold: true,
      slots: [
        { key: 'LARGE', name: 'A股大盘', cls: 'STOCK', bp: 2000, fundCode: F.STOCK },
        { key: 'SMALLV', name: 'A股小盘价值', cls: 'STOCK', bp: 2000, fundCode: F.SMALLV },
        { key: 'LTB', name: '长期国债', cls: 'BOND', bp: 2000, fundCode: F.LTB },
        { key: 'STB', name: '短期国债', cls: 'BOND', bp: 2000, fundCode: F.STB },
        { key: 'GOLD', name: '黄金', cls: 'GOLD', bp: 2000, fundCode: F.GOLD }
      ]
    },
    {
      code: 'CORE_SATELLITE', tpl: 'CORE_SATELLITE', tint: 't-indigo',
      name: '核心卫星', label: 'A股 40 / 海外 20 / 债 20 / 行业主题 20', holdYears: 5, simplicity: 2, sat: true,
      slots: [
        { key: 'CN', name: 'A股宽基', cls: 'STOCK', bp: 4000, fundCode: F.STOCK },
        { key: 'OVERSEA', name: '海外宽基', cls: 'STOCK', bp: 2000, fundCode: F.OVERSEA },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 2000, fundCode: F.BOND },
        { key: 'THEME', name: '行业主题', cls: 'STOCK', bp: 2000, fundCode: F.THEME }
      ]
    },
    {
      code: 'DIVIDEND_INCOME', tpl: 'DIVIDEND_INCOME', tint: 't-orange',
      name: '红利收息', label: '红利 40 / 债 50 / 现金 10', holdYears: 6, simplicity: 4, income: true,
      slots: [
        { key: 'DIV', name: 'A股红利', cls: 'STOCK', bp: 4000, fundCode: F.DIV },
        { key: 'BOND', name: '人民币债券', cls: 'BOND', bp: 5000, fundCode: F.BOND },
        { key: 'CASH', name: '现金', cls: 'CASH', bp: 1000, fundCode: F.CASH }
      ]
    }
  ];

  /* 家族 = 模板 + 它下面的变体清单，库页与详情页都按这份表走 */
  const FAMILIES = TEMPLATES.map(t => {
    const vs = VARIANTS.filter(v => v.tpl === t.code);
    const def = vs.find(v => v.preset != null && v.preset === t.defaultPreset) || vs[0];
    return {
      code: t.code, name: t.name, en: t.en, tint: t.tint, tagline: t.tagline,
      note: t.note, holdYears: t.holdYears, rules: t.rules,
      tplVersion: TPL_VERSION,
      slots: slotsOf(t, t.defaultPreset),
      variants: vs.map(v => v.code),
      defaultVariant: def ? def.code : null
    };
  });

  function variantOf(code) { return VARIANTS.find(v => v.code === code) || null; }
  function variantsOf(familyCode) { return VARIANTS.filter(v => v.tpl === familyCode); }
  function familyOfVariant(code) {
    const v = variantOf(code);
    return v ? (FAMILIES.find(f => f.code === v.tpl) || null) : null;
  }
  function familyOf(code) { return FAMILIES.find(f => f.code === code) || null; }
  /* 变体 code 可能是家族 code（如库里点 STOCK_BOND），统一收敛到默认变体 */
  function resolveVariant(code) {
    if (variantOf(code)) return variantOf(code);
    const fam = familyOf(code);
    return fam && variantOf(fam.defaultVariant) ? variantOf(fam.defaultVariant) : null;
  }

  /* ---------- 工具：取模板槽位 ---------- */
  function slotsOf(tpl, presetStockBp) {
    if (!tpl) return [];
    // 经典股债：一个模板四档，槽位按档位生成，名称固定为 A股宽基 / 人民币债券
    if (!tpl.slots && tpl.presets) {
      const s = presetStockBp == null ? tpl.defaultPreset : presetStockBp;
      return [
        { key: 'CN',   name: 'A股宽基',   cls: 'STOCK', bp: s },
        { key: 'BOND', name: '人民币债券', cls: 'BOND',  bp: 10000 - s }
      ];
    }
    return (tpl.slots || []).map(s => ({ ...s }));
  }

  function templateOf(code) { return TEMPLATES.find(t => t.code === code) || TEMPLATES[0]; }

  function fundsOf(cls) { return (FUNDS[cls] || []).slice(); }

  function fundByCode(code) {
    for (const k in FUNDS) {
      const f = FUNDS[k].find(x => x.code === code);
      if (f) return f;
    }
    return null;
  }

  return {
    CLASSES, TEMPLATES, FUNDS, RULES, TASK_STATUS, RISK_ORDER,
    FAMILIES, VARIANTS, F, TPL_VERSION,
    slotsOf, templateOf, fundsOf, fundByCode,
    variantOf, variantsOf, familyOf, familyOfVariant, resolveVariant
  };
})();