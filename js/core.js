/* Reine Rechenlogik ohne DOM – im Browser und in Node nutzbar. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Core = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  function round2(n) {
    return Math.round(num(n) * 100) / 100;
  }
  function lineTotal(l) {
    return round2(num(l.price) * num(l.qty));
  }
  function billSubtotal(b) {
    return round2(((b && b.items) || []).reduce((s, l) => s + lineTotal(l), 0));
  }
  function clamp(v) {
    return Math.min(100, Math.max(0, num(v)));
  }
  function billTotals(b) {
    const sub = billSubtotal(b);
    const pct = clamp(b && b.discountPct);
    const discount = round2((sub * pct) / 100);
    const net = round2(sub - discount);
    const tip = round2(b && b.tip);
    return { subtotal: sub, discountPct: pct, discount, net, tip, total: round2(net + tip) };
  }
  function splitEven(total, people) {
    const n = Math.max(1, Math.floor(num(people)));
    const cents = Math.round(round2(total) * 100);
    const base = Math.floor(cents / n);
    const rest = cents - base * n;
    const out = [];
    for (let i = 0; i < n; i++) out.push((base + (i < rest ? 1 : 0)) / 100);
    return out;
  }
  function changeDue(total, given) {
    return round2(Math.max(0, num(given) - num(total)));
  }
  function paymentsTotal(b) {
    return round2(((b && b.payments) || []).reduce((s, p) => s + num(p.amount), 0));
  }
  function amountOpen(b) {
    return round2(billTotals(b).total - paymentsTotal(b));
  }
  function isPaid(b) {
    return amountOpen(b) <= 0.004;
  }
  function inventoryAfterSale(inv, lines) {
    const sold = {};
    (lines || []).forEach((l) => {
      if (l && l.itemId) sold[l.itemId] = (sold[l.itemId] || 0) + num(l.qty);
    });
    return (inv || []).map((r) =>
      sold[r.itemId] ? Object.assign({}, r, { stock: Math.max(0, round2(r.stock - sold[r.itemId])) }) : Object.assign({}, r)
    );
  }
  function inventoryAfterRestock(inv, itemId, amount) {
    return (inv || []).map((r) =>
      r.itemId === itemId ? Object.assign({}, r, { stock: Math.max(0, round2(num(r.stock) + num(amount))) }) : r
    );
  }
  function stockState(r) {
    if (!r) return "unknown";
    if (num(r.stock) <= 0) return "empty";
    if (num(r.stock) <= num(r.min)) return "low";
    return "ok";
  }
  function paidBills(bills) {
    return (bills || []).filter((b) => b && b.status === "paid");
  }
  function salesSummary(bills) {
    const list = paidBills(bills);
    let revenue = 0, tips = 0, discounts = 0, items = 0;
    const byMethod = {};
    list.forEach((b) => {
      const t = billTotals(b);
      revenue += t.net;
      tips += t.tip;
      discounts += t.discount;
      items += (b.items || []).reduce((s, l) => s + num(l.qty), 0);
      (b.payments || []).forEach((p) => {
        byMethod[p.method] = round2((byMethod[p.method] || 0) + num(p.amount));
      });
    });
    return {
      count: list.length, revenue: round2(revenue), tips: round2(tips),
      discounts: round2(discounts), items,
      average: list.length ? round2(revenue / list.length) : 0,
      byMethod
    };
  }
  function groupByDay(bills) {
    const out = {};
    paidBills(bills).forEach((b) => {
      if (!b.paidAt) return;
      const day = String(b.paidAt).slice(0, 10);
      const t = billTotals(b);
      if (!out[day]) out[day] = { day, revenue: 0, tips: 0, count: 0 };
      out[day].revenue = round2(out[day].revenue + t.net);
      out[day].tips = round2(out[day].tips + t.tip);
      out[day].count += 1;
    });
    return Object.keys(out).sort().map((k) => out[k]);
  }
  function topItems(bills, limit) {
    const map = {};
    paidBills(bills).forEach((b) => {
      (b.items || []).forEach((l) => {
        if (!map[l.itemId]) map[l.itemId] = { itemId: l.itemId, name: l.name, qty: 0, revenue: 0 };
        map[l.itemId].qty += num(l.qty);
        map[l.itemId].revenue = round2(map[l.itemId].revenue + lineTotal(l));
      });
    });
    return Object.keys(map).map((k) => map[k]).sort((a, b) => b.revenue - a.revenue).slice(0, Math.max(1, num(limit) || 10));
  }
  function byUser(bills) {
    const map = {};
    paidBills(bills).forEach((b) => {
      const key = b.waiter || "unbekannt";
      if (!map[key]) map[key] = { name: key, count: 0, revenue: 0 };
      map[key].count += 1;
      map[key].revenue = round2(map[key].revenue + billTotals(b).net);
    });
    return Object.keys(map).map((k) => map[k]).sort((a, b) => b.revenue - a.revenue);
  }
  function zReport(shift, bills) {
    const open = shift ? shift.openedAt : null;
    const close = shift && shift.closedAt ? shift.closedAt : new Date().toISOString();
    const list = paidBills(bills).filter((b) => {
      if (!b.paidAt) return false;
      if (!open) return true;
      return b.paidAt >= open && b.paidAt <= close;
    });
    const s = salesSummary(list);
    const cash = round2(s.byMethod.cash || 0);
    const card = round2(
      (s.byMethod.card || 0) + (s.byMethod.applepay || 0) + (s.byMethod.googlepay || 0) +
      (s.byMethod.terminal || 0) + (s.byMethod.handypay || 0)
    );
    const float = round2(shift && shift.openingFloat);
    return {
      id: shift ? shift.id : null, openedAt: open, closedAt: close,
      bills: s.count, revenue: s.revenue, tips: s.tips, discounts: s.discounts,
      items: s.items, byMethod: s.byMethod, cash, card, float,
      expectedCash: round2(float + cash),
      counted: shift && shift.countedCash != null ? round2(shift.countedCash) : null,
      difference: shift && shift.countedCash != null ? round2(num(shift.countedCash) - (float + cash)) : null
    };
  }

  return {
    num, round2, lineTotal, billSubtotal, billTotals, splitEven, changeDue,
    paymentsTotal, amountOpen, isPaid, inventoryAfterSale, inventoryAfterRestock,
    stockState, paidBills, salesSummary, groupByDay, topItems, byUser, zReport
  };
});
