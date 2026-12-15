"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

function bill(o) {
  return Object.assign({ items: [], payments: [], discountPct: 0, tip: 0, status: "open", waiter: "Test", paidAt: null }, o || {});
}
function line(id, price, qty) { return { itemId: id, name: id, price, qty }; }

test("Runden und Zeilen summen", () => {
  assert.equal(C.round2(1.005), 1);
  assert.equal(C.num("x"), 0);
  assert.equal(C.lineTotal(line("a", 3.5, 4)), 14);
  assert.equal(C.billSubtotal(bill({ items: [line("a", 3.5, 4), line("b", 2.25, 2)] })), 18.5);
});

test("Rabatt und Trinkgeld", () => {
  const b = bill({ items: [line("a", 10, 3)], discountPct: 10, tip: 2 });
  const t = C.billTotals(b);
  assert.equal(t.subtotal, 30);
  assert.equal(t.discount, 3);
  assert.equal(t.net, 27);
  assert.equal(t.total, 29);
});

test("Split verteilt Cent-Reste exakt", () => {
  assert.deepEqual(C.splitEven(10, 3), [3.34, 3.33, 3.33]);
  assert.deepEqual(C.splitEven(0.05, 2), [0.03, 0.02]);
  assert.deepEqual(C.splitEven(12, 0), [12]);
});

test("Wechselgeld wird nie negativ", () => {
  assert.equal(C.changeDue(18.5, 20), 1.5);
  assert.equal(C.changeDue(20, 10), 0);
});

test("Teilzahlung und Bezahlt-Erkennung", () => {
  const b = bill({ items: [line("a", 10, 2)], tip: 1 });
  assert.equal(C.amountOpen(b), 21);
  assert.equal(C.isPaid(b), false);
  b.payments.push({ method: "cash", amount: 10 });
  assert.equal(C.amountOpen(b), 11);
  b.payments.push({ method: "card", amount: 11 });
  assert.equal(C.amountOpen(b), 0);
  assert.equal(C.isPaid(b), true);
});

test("Lager zieht ab und bleibt bei 0 stehen", () => {
  const inv = [{ itemId: "a", stock: 5, min: 2 }, { itemId: "b", stock: 1, min: 2 }];
  const after = C.inventoryAfterSale(inv, [line("a", 1, 3), line("b", 1, 9)]);
  assert.equal(after[0].stock, 2);
  assert.equal(after[1].stock, 0);
  assert.equal(inv[0].stock, 5);
  assert.equal(C.stockState(after[1]), "empty");
  assert.equal(C.stockState({ stock: 2, min: 2 }), "low");
  assert.equal(C.stockState({ stock: 3, min: 2 }), "ok");
});

test("Berichte zählen nur bezahlte Bons", () => {
  const bills = [
    bill({ status: "paid", paidAt: "2026-12-14T10:00:00.000Z", waiter: "A", items: [line("x", 5, 2)], payments: [{ method: "cash", amount: 10 }] }),
    bill({ status: "paid", paidAt: "2026-12-14T12:00:00.000Z", waiter: "B", items: [line("x", 5, 1)], payments: [{ method: "card", amount: 5 }] }),
    bill({ status: "open", items: [line("x", 5, 9)] })
  ];
  const s = C.salesSummary(bills);
  assert.equal(s.count, 2);
  assert.equal(s.revenue, 15);
  assert.equal(s.average, 7.5);
  assert.deepEqual(s.byMethod, { cash: 10, card: 5 });
  assert.deepEqual(C.groupByDay(bills).map((d) => [d.day, d.count]), [["2026-12-14", 2]]);
  assert.equal(C.topItems(bills, 1)[0].qty, 3);
  assert.equal(C.byUser(bills)[0].name, "A");
});

test("Z-Bericht mit Wechselgeld und Differenz", () => {
  const shift = { id: "s", openedAt: "2026-12-14T08:00:00.000Z", closedAt: "2026-12-14T18:00:00.000Z", openingFloat: 100, countedCash: 108 };
  const bills = [
    bill({ status: "paid", paidAt: "2026-12-14T10:00:00.000Z", items: [line("a", 8, 1)], payments: [{ method: "cash", amount: 8 }] }),
    bill({ status: "paid", paidAt: "2026-12-14T07:00:00.000Z", items: [line("a", 50, 1)], payments: [{ method: "cash", amount: 50 }] })
  ];
  const z = C.zReport(shift, bills);
  assert.equal(z.bills, 1);
  assert.equal(z.cash, 8);
  assert.equal(z.expectedCash, 108);
  assert.equal(z.counted, 108);
  assert.equal(z.difference, 0);
});
