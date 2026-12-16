/* ===========================================================
   engine.js —— 规则引擎：估值 / 判定 / 任务生成 / 执行记账
   五类规则：DCA · REBALANCE · DRAWDOWN_BUY · TAKE_PROFIT · VALUATION
   =========================================================== */
window.ENGINE = (function () {

  const DAY = 86400000;

  function nav(code) {
    const v = MARKET.nav(code);
    return v && isFinite(v) ? v : 1;
  }

  function bpOf(part, whole) {
    if (!whole) return 0;
    return Math.round(part / whole * 10000);
  }

  function weekKey(dstr) {
    const d = STORE.parseDate(dstr);
    const start = new Date(d.getFullYear(), 0, 1);
    const wk = Math.floor((d - start) / (7 * DAY));
    return d.getFullYear() + '-W' + (wk + 1);
  }

  /* ---------------- 估值 ---------------- */
  function valuation(plan) {
    const slots = plan.slots || [];
    const legs = slots.map(s => {
      const h = (plan.holdings || []).filter(x => x.slotKey === s.key);
      let value = 0, cost = 0;
      const items = h.map(x => {
        const v = Math.round(x.shares * nav(x.fundCode));
        value += v;
        cost += x.cost || 0;
        return { fundCode: x.fundCode, shares: x.shares, value: v, cost: x.cost || 0 };
      });
      return {
        key: s.key, name: s.name, cls: s.cls, targetBp: s.bp,
        value, cost, items,
        pnl: value - cost,
        pnlBp: cost ? Math.round((value - cost) / cost * 10000) : 0
      };
    });
    const cash = plan.cash || 0;
    /* 计划现金并入口径：优先记到模板自带的现金槽位，没有就补一条虚拟腿 */
    const cashSlot = legs.find(l => l.cls === 'CASH');
    if (cash > 0) {
      if (cashSlot) {
        cashSlot.value += cash;
        cashSlot.cost += cash;
        cashSlot.pnl = cashSlot.value - cashSlot.cost;
        cashSlot.pnlBp = cashSlot.cost ? Math.round(cashSlot.pnl / cashSlot.cost * 10000) : 0;
      } else {
        legs.push({
          key: '_CASH', name: '现金', cls: 'CASH', targetBp: 0,
          value: cash, cost: cash, items: [], pnl: 0, pnlBp: 0
        });
      }
    }
    const mv = legs.filter(l => l.key !== '_CASH').reduce((a, b) => a + b.value, 0);
    const total = legs.reduce((a, b) => a + b.value, 0);
    legs.forEach(l => { l.actualBp = bpOf(l.value, total); });
    const stockBp = total ? bpOf(legs.filter(l => l.cls === 'STOCK').reduce((a, b) => a + b.value, 0), total) : 0;
    const costTotal = legs.reduce((a, b) => a + b.cost, 0);
    return {
      legs, mv, cash, total, stockBp, costTotal,
      pnl: total - costTotal,
      pnlBp: costTotal ? Math.round((total - costTotal) / costTotal * 10000) : 0,
      drift: legs.filter(l => l.cls !== 'CASH').map(l => Math.abs(l.actualBp - l.targetBp))
        .concat([Math.abs(bpOf(cash, total) - targetCashBp(legs))]),
      maxDriftBp: Math.max(0, ...legs.filter(l => l.cls !== 'CASH')
        .map(l => Math.abs(l.actualBp - l.targetBp)))
    };
  }

  function targetCashBp(legs) {
    return legs.filter(l => l.cls === 'CASH').reduce((a, b) => a + b.targetBp, 0);
  }

  /* 按目标权重把一笔钱拆成买入腿 */
  function legsByWeight(plan, amount, fundOf) {
    /* 现金槽位不产生买入腿，现金留在 plan.cash 里当弹药 */
    const slots = (plan.slots || []).filter(s => s.cls !== 'CASH' && fundOf(s.key));
    const sum = slots.reduce((a, s) => a + s.bp, 0) || 1;
    let left = amount;
    const legs = [];
    slots.forEach((s, i) => {
      const isLast = i === slots.length - 1;
      const amt = isLast ? left : Math.round(amount * s.bp / sum);
      left -= amt;
      if (amt > 0) legs.push({ fundCode: fundOf(s.key), slotKey: s.key, side: 'BUY', amount: amt });
    });
    return legs;
  }

  /* 槽位 -> 默认基金（演示用固定映射，保证同一槽位每次都买同一只） */
  const SLOT_FUND = {
    /* 股票类 */
    STOCK: '510300', CN: '510300', CORE: '510300', LARGE: '510300',
    OVERSEA: '513100', SAT: '159915', STOCK_SAT: '159915',
    SMALLV: '512100', THEME: '512480', DIV: '515180',
    /* 债券类：长 / 中 / 短久期分别映射，避免同一只基金重复 */
    BOND: '511260', LTB: '511260', MTB: '511010', STB: '511360',
    /* 其他 */
    CASH: '511990', GOLD: '518880', COMMOD: '161226', REIT: '508000'
  };

  function fundFor(plan, slotKey) {
    const h = (plan.holdings || []).find(x => x.slotKey === slotKey && x.fundCode);
    if (h) return h.fundCode;
    if (SLOT_FUND[slotKey]) return SLOT_FUND[slotKey];
    /* 回退：同类基金里挑一只还没被其他槽位占用的，避免两个槽位买到同一只 */
    const list = DATA.fundsOf(slotCls(plan, slotKey));
    if (!list.length) return null;
    const used = {};
    (plan.slots || []).forEach(x => {
      if (x.key !== slotKey && SLOT_FUND[x.key]) used[SLOT_FUND[x.key]] = 1;
    });
    (plan.holdings || []).forEach(x => { if (x.slotKey !== slotKey && x.fundCode) used[x.fundCode] = 1; });
    const free = list.find(f => !used[f.code]);
    return (free || list[0]).code;
  }

  function slotCls(plan, slotKey) {
    const s = (plan.slots || []).find(x => x.key === slotKey);
    return s ? s.cls : null;
  }

  /* ---------------- 规则判定 ---------------- */
  function evaluate(plan) {
    const v = valuation(plan);
    const out = [];
    const R = plan.rules || {};
    const today = STORE.today();

    /* 1. 定投 */
    if (R.dca && R.dca.enabled && plan.status === 'ACTIVE' && plan.nextDcaDate && plan.nextDcaDate <= today) {
      const amt = R.dca.amount || plan.dcaAmount || 0;
      if (amt > 0) {
        out.push({
          type: 'DCA',
          amount: amt,
          dueDate: plan.nextDcaDate,
          triggerKey: 'DCA:' + plan.id + ':' + plan.nextDcaDate,
          title: '定投扣款',
          note: '按目标权重买入 ' + money0(amt),
          legs: legsByWeight(plan, amt, k => fundFor(plan, k))
        });
      }
    }

    /* 2. 再平衡 */
    if (R.rebalance && R.rebalance.enabled && v.total > 0 &&v.maxDriftBp >= (R.rebalance.thresholdBp || 500)) {
      const worst = v.legs.filter(l => l.cls !== 'CASH')
        .sort((a, b) => Math.abs(b.actualBp - b.targetBp) - Math.abs(a.actualBp - a.targetBp))[0];
      if (worst) {
        const target = Math.round(v.total * worst.targetBp / 10000);
        const diff = worst.value - target;
        const amt = Math.abs(diff);
        if (amt > 0) {
          /* diff>0：worst 是超配，卖它，买回最欠配的那一腿；diff<0 反过来 */
          const over = diff > 0 ? worst : pickOver(v, worst.key);
          const under = diff > 0 ? pickUnder(v, worst.key) : worst;
          const legs = [];
          if (over && under) {
            legs.push({ fundCode: fundFor(plan, over.key), slotKey: over.key, side: 'SELL', amount: amt });
            legs.push({ fundCode: fundFor(plan, under.key), slotKey: under.key, side: 'BUY', amount: amt });
          }
          if (legs.length === 2) {
            out.push({
              type: 'REBALANCE',
              amount: amt,
              dueDate: today,
              triggerKey: 'REBALANCE:' + plan.id + ':' + weekKey(today),
              title: '再平衡',
              note: (over.name || over.key) + ' 偏离目标 ' + pp(Math.abs(worst.actualBp - worst.targetBp)) + '，卖出转入' + (under.name || under.key),
              legs
            });
          }
        }
      }
    }

    /* 3. 回撤加仓 */
    if (R.drawdownBuy && R.drawdownBuy.enabled && plan.peakValue > 0) {
      const dd = (plan.peakValue - v.total) / plan.peakValue;
      const tiers = [
        { bp: 1000, share: 10 },
        { bp: 2000, share: 25 },
        { bp: 3000, share: 40 },
        { bp: 4000, share: 25 }
      ];
      const used = R.drawdownBuy.used || [];
      const hit = tiers.filter(t => dd * 10000 >= t.bp);
      const fresh = hit.filter(t => used.indexOf(t.bp) < 0);
      if (fresh.length) {
        const tier = fresh[fresh.length - 1];
        const pool = plan.drawdownPool || 3000000;
        const amt = Math.round(pool * tier.share / 100);
        out.push({
          type: 'DRAWDOWN_BUY',
          amount: amt,
          dueDate: today,
          triggerKey: 'DRAWDOWN_BUY:' + plan.id + ':' + tier.bp,
          tier: tier.bp,
          title: '回撤加仓',
          note: '净值从高点回撤 ' + pp(Math.round(dd * 10000)) + '，动用弹药 ' + tier.share + '%',
          legs: legsByWeight(plan, amt, k => fundFor(plan, k)).filter(l => true)
        });
      }
    }

    /* 4. 止盈：按单腿收益率判定，命中最高档 */
    if (R.takeProfit && R.takeProfit.enabled) {
      const tiers = [{ bp: 3000, sell: 2000 }, { bp: 5000, sell: 3000 }, { bp: 8000, sell: 5000 }];
      const used = R.takeProfit.used || {};
      const hot = v.legs.filter(l => l.cls !== 'CASH' && l.cost > 0)
        .sort((a, b) => b.pnlBp - a.pnlBp)[0];
      if (hot && hot.pnlBp > 0) {
        const hit = tiers.filter(t => hot.pnlBp >= t.bp && !used[t.bp]);
        if (hit.length) {
          const tier = hit[hit.length - 1];
          const amt = Math.round(hot.value * tier.sell / 10000);
          if (amt > 0) {
            out.push({
              type: 'TAKE_PROFIT',
              amount: amt,
              dueDate: today,
              triggerKey: 'TAKE_PROFIT:' + plan.id + ':' + hot.key + ':' + tier.bp,
              tier: tier.bp,
              title: '分批止盈',
              note: (hot.name || hot.key) + ' 收益 ' + pp(hot.pnlBp) + '，卖出该腿 ' + (tier.sell / 100).toFixed(0) + '%',
              legs: [{ fundCode: fundFor(plan, hot.key), slotKey: hot.key, side: 'SELL', amount: amt }]
            });
          }
        }
      }
    }

    /* 5. 估值分位：看股票腿对应基金的三年分位 */
    if (R.valuation && R.valuation.enabled) {
      const stockSlot = (plan.slots || []).find(s => s.cls === 'STOCK');
      const code = stockSlot ? fundFor(plan, stockSlot.key) : null;
      const pct = code ? MARKET.percentile(code) : 50;
      if (pct <= 20) {
        const amt = (R.dca && R.dca.amount) || plan.dcaAmount || 0;
        if (amt > 0) {
          out.push({
            type: 'VALUATION',
            amount: amt,
            dueDate: today,
            triggerKey: 'VALUATION:' + plan.id + ':LOW:' + today.slice(0, 7),
            title: '低估加投',
            note: '估值分位 ' + pct + '%，处在低估区，追加一笔等额买入',
            legs: legsByWeight(plan, amt, k => fundFor(plan, k))
          });
        }
      } else if (pct >= 80) {
        const sd = v.legs.find(l => l.cls === 'STOCK');
        const amt = sd ? Math.round(sd.value * 0.1) : 0;
        if (sd && amt > 0) {
          out.push({
            type: 'VALUATION',
            amount: amt,
            dueDate: today,
            triggerKey: 'VALUATION:' + plan.id + ':HIGH:' + today.slice(0, 7),
            title: '高估减仓',
            note: '估值分位 ' + pct + '%，处在高估区，减掉股票腿 10%',
            legs: [{ fundCode: fundFor(plan, sd.key), slotKey: sd.key, side: 'SELL', amount: amt }]
          });
        }
      }
    }

    return out.filter(c => c.legs && c.legs.length);
  }

  function pickUnder(v, except) {
    return v.legs.filter(l => l.cls !== 'CASH' && l.key !== except)
      .sort((a, b) => (a.actualBp - a.targetBp) - (b.actualBp - b.targetBp))[0];
  }

  function pickOver(v, except) {
    return v.legs.filter(l => l.cls !== 'CASH' && l.key !== except)
      .sort((a, b) => (b.actualBp - b.targetBp) - (a.actualBp - a.targetBp))[0];
  }

  /* ---------------- 小工具 ---------------- */
  function money0(fen) {
    return Math.round(fen / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pp(bp) {
    return (bp / 100).toFixed(1) + '%';
  }

  /* ---------------- 任务生成 ---------------- */
  function tick() {
    const s = STORE.get();
    let created = 0;
    s.plans.filter(p => p.status === 'ACTIVE').forEach(plan => {
      const seen = {};
      s.tasks.filter(t => t.planId === plan.id).forEach(t => { if (t.triggerKey) seen[t.triggerKey] = 1; });
      evaluate(plan).forEach(c => {
        if (seen[c.triggerKey]) return;
        STORE.newTask({
          planId: plan.id,
          type: c.type,
          dueDate: c.dueDate,
          amount: c.amount,
          legs: c.legs,
          note: c.note,
          triggerKey: c.triggerKey,
          tier: c.tier || null,
          status: 'PENDING'
        });
        created++;
      });
    });
    expireOld();
    return created;
  }

  function expireOld() {
    const t = STORE.today();
    STORE.get().tasks.forEach(task => {
      if (task.status !== 'PENDING' && task.status !== 'BLOCKED' && task.status !== 'PARTIAL') return;
      if (STORE.daysBetween(task.dueDate, t) > 14) {
        task.status = 'EXPIRED';
        task.closedAt = t;
        if (task.type === 'DCA') {
          const p = STORE.plan(task.planId);
          if (p) { p.nextDcaDate = advance(p.nextDcaDate || t, p.dcaCycle || 'MONTHLY'); }
        }
      }
    });
    STORE.save();
  }

  function advance(dateStr, cycle) {
    const d = STORE.parseDate(dateStr);
    if (cycle === 'WEEKLY') d.setDate(d.getDate() + 7);
    else if (cycle === 'BIWEEKLY') d.setDate(d.getDate() + 14);
    else if (cycle === 'QUARTERLY' || cycle === 'QUARTER') d.setMonth(d.getMonth() + 3);
    else d.setMonth(d.getMonth() + 1);
    return STORE.ymd(d);
  }

  /* ---------------- 预算 ---------------- */
  function budgetStatus() {
    const s = STORE.get();
    const monthly = (s.budget && s.budget.monthly) || 0;
    const m = STORE.today().slice(0, 7);
    let reserved = 0;
    s.tasks.forEach(t => {
      if (t.status !== 'PENDING' && t.status !== 'PARTIAL') return;
      if ((t.dueDate || '').slice(0, 7) !== m) return;
      reserved += Math.max(0, netBuy(t));
    });
    return { monthly, reserved, free: Math.max(0, monthly - reserved), usedBp: monthly ? Math.round(reserved / monthly * 10000) : 0 };
  }

  function netBuy(t) {
    return (t.legs || []).reduce((a, l) => a + (l.side === 'BUY' ? l.amount : -l.amount), 0);
  }

  /* ---------------- 执行 ---------------- */
  function execute(taskId) {
    const task = STORE.task(taskId);
    if (!task) return { ok: false, msg: '任务不存在' };
    if (['EXECUTED', 'SKIPPED', 'CANCELLED', 'EXPIRED'].indexOf(task.status) >= 0) {
      return { ok: false, msg: '任务已结束' };
    }
    const plan = STORE.plan(task.planId);
    if (!plan) return { ok: false, msg: '计划不存在' };

    const buys = (task.legs || []).filter(l => l.side === 'BUY').reduce((a, l) => a + l.amount, 0);
    const sells = (task.legs || []).filter(l => l.side === 'SELL').reduce((a, l) => a + l.amount, 0);
    const need = buys - sells;
    let scale = 1;
    let partial = false;

    /* 定投资金是本期新增资金（外部入金），不占用计划现金；其余任务只能用计划现金 */
    const newMoney = task.type === 'DCA';

    /* 现金不够：一分没有就挂起，有钱不够就按比例打折 */
    if (!newMoney && need > 0 && (plan.cash || 0) < need) {
      const avail = plan.cash || 0;
      task.required = need;
      task.available = avail;
      if (avail <= 0) {
        task.status = 'BLOCKED';
        STORE.save();
        return { ok: false, msg: '计划现金不足，已挂起待补' };
      }
      scale = avail / need;
      partial = true;
    }

    (task.legs || []).forEach(leg => {
      let amt = Math.round(leg.amount * scale);
      if (amt <= 0) return;
      const px = nav(leg.fundCode);
      const deltaShares = +(amt / px).toFixed(2);
      let h = (plan.holdings || []).find(x => x.fundCode === leg.fundCode && x.slotKey === leg.slotKey);
      if (leg.side === 'BUY') {
        if (!h) {
          h = { slotKey: leg.slotKey, fundCode: leg.fundCode, shares: 0, cost: 0 };
          plan.holdings.push(h);
        }
        h.shares = +(h.shares + deltaShares).toFixed(2);
        h.cost = (h.cost || 0) + amt;
        if (!newMoney) plan.cash = (plan.cash || 0) - amt;
      } else {
        if (!h) return;
        const cut = Math.min(h.shares, deltaShares);
        if (cut <= 0) return;
        amt = Math.round(cut * px);
        const ratio = cut / h.shares;
        h.cost = Math.round((h.cost || 0) * (1 - ratio));
        h.shares = +(h.shares - cut).toFixed(2);
        plan.cash = (plan.cash || 0) + amt;
      }
      STORE.addLedger({
        planId: plan.id, taskId: task.id, type: task.type,
        fundCode: leg.fundCode, side: leg.side, amount: amt, nav: px,
        note: task.title || ''
      });
    });

    /* 定投的入金来源单独记一条，账本上看得出本金从哪来 */
    if (newMoney && need > 0) {
      STORE.addLedger({
        planId: plan.id, taskId: task.id, type: 'DEPOSIT',
        fundCode: null, side: 'IN', amount: Math.round(need * scale), nav: 1,
        note: '本期定投新增资金'
      });
    }

    /* 规则状态推进 */
    const R = plan.rules || {};
    if (task.type === 'DCA') {
      plan.nextDcaDate = advance(plan.nextDcaDate || STORE.today(), plan.dcaCycle || 'MONTHLY');
    }
    if (task.type === 'DRAWDOWN_BUY' && task.tier) {
      R.drawdownBuy = R.drawdownBuy || { enabled: true, used: [] };
      R.drawdownBuy.used = (R.drawdownBuy.used || []).concat([task.tier]);
    }
    if (task.type === 'TAKE_PROFIT' && task.tier) {
      R.takeProfit = R.takeProfit || { enabled: true, used: {} };
      R.takeProfit.used = Object.assign({}, R.takeProfit.used, { [task.tier]: true });
    }
    plan.rules = R;

    const v = valuation(plan);
    plan.peakValue = Math.max(plan.peakValue || 0, v.total);

    task.status = partial ? 'PARTIAL' : 'EXECUTED';
    task.executedAt = STORE.today();
    task.executedAmount = Math.round(task.amount * scale);
    STORE.save();
    return { ok: true, partial, msg: partial ? '弹药不足，已按可用金额部分执行' : '已执行' };
  }

  function skip(taskId, reason) {
    const task = STORE.task(taskId);
    if (!task) return false;
    if (['EXECUTED', 'SKIPPED', 'CANCELLED', 'EXPIRED'].indexOf(task.status) >= 0) return false;
    task.status = 'SKIPPED';
    task.skipReason = reason || '按纪律放弃本次';
    task.closedAt = STORE.today();
    if (task.type === 'DCA') {
      const p = STORE.plan(task.planId);
      if (p) p.nextDcaDate = advance(p.nextDcaDate || STORE.today(), p.dcaCycle || 'MONTHLY');
    }
    STORE.save();
    return true;
  }

  function cancel(taskId) {
    const task = STORE.task(taskId);
    if (!task) return false;
    task.status = 'CANCELLED';
    task.closedAt = STORE.today();
    STORE.save();
    return true;
  }

  /* 计划总览指标（首页用） */
  function overview() {
    const s = STORE.get();
    let total = 0, cost = 0, cash = 0;
    s.plans.filter(p => p.status === 'ACTIVE').forEach(p => {
      const v = valuation(p);
      total += v.total; cost += v.costTotal; cash += v.cash;
    });
    const open = s.tasks.filter(t => ['PENDING', 'BLOCKED', 'PARTIAL'].indexOf(t.status) >= 0);
    return {
      total, cost, cash,
      pnl: total - cost,
      pnlBp: cost ? Math.round((total - cost) / cost * 10000) : 0,
      activeCount: s.plans.filter(p => p.status === 'ACTIVE').length,
      draftCount: s.plans.filter(p => p.status === 'DRAFT').length,
      openCount: open.length,
      openAmount: open.filter(t => t.type === 'DCA').reduce((a, t) => a + Math.max(0, netBuy(t)), 0)
    };
  }

  return {
    valuation, evaluate, tick, execute, skip, cancel,
    budgetStatus, netBuy, advance, overview,
    fundFor, money0, pp, weekKey
  };
})();