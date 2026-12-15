/* Zustand und Aktionen – alles lokal im Browser (localStorage). */
(function (root) {
  "use strict";
  const C = root.Core;
  const KEY = "kassenklon.v1";
  const SESSION = "kassenklon.session";

  function uid(p) {
    return (p || "id") + "_" + Math.random().toString(36).slice(2, 9);
  }

  function emptyState() {
    const d = root.DEMO_DATA;
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      settings: {
        venue: d.venue, address: d.address, currency: d.currency,
        vat: 19, demoSeeded: false
      },
      users: d.users.map((u) => Object.assign({}, u)),
      tables: d.tables.map((t) => Object.assign({}, t)),
      menu: d.menu.map((m) => Object.assign({}, m)),
      inventory: d.menu.map((m) => ({ itemId: m.id, stock: 30, min: 8, unit: "Stk" })),
      bills: [],
      customers: [],
      shifts: [],
      currentShiftId: null,
      counter: { bill: 1000 }
    };
  }

  const Store = {
    state: null,
    listeners: [],
    currentUser: null,

    load() {
      let raw = null;
      try { raw = root.localStorage.getItem(KEY); } catch (e) { raw = null; }
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === 1 && Array.isArray(parsed.bills)) {
            this.state = parsed;
            this.ensure();
            return this.state;
          }
        } catch (e) { /* neu aufbauen */ }
      }
      this.state = emptyState();
      this.save();
      return this.state;
    },

    ensure() {
      const s = this.state;
      const d = root.DEMO_DATA;
      if (!Array.isArray(s.menu) || !s.menu.length) s.menu = d.menu.map((m) => Object.assign({}, m));
      if (!Array.isArray(s.inventory) || !s.inventory.length) {
        s.inventory = s.menu.map((m) => ({ itemId: m.id, stock: 30, min: 8, unit: "Stk" }));
      }
      if (!s.counter) s.counter = { bill: 1000 };
      if (!Array.isArray(s.shifts)) s.shifts = [];
      if (!Array.isArray(s.customers)) s.customers = [];
      if (!s.settings) s.settings = emptyState().settings;
    },

    save() {
      try { root.localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { /* Speicher voll */ }
      this.listeners.forEach((fn) => { try { fn(this.state); } catch (e) { /* Zuhörer ignorieren */ } });
    },

    reset() {
      this.state = emptyState();
      this.logout();
      this.save();
    },

    login(name, pin) {
      const u = this.state.users.find((x) =>
        x.name.toLowerCase() === String(name || "").trim().toLowerCase() && String(x.pin) === String(pin || "").trim()
      );
      if (!u) return { ok: false, error: "Name oder PIN ist falsch." };
      try { root.sessionStorage.setItem(SESSION, u.id); } catch (e) { /* ohne Session */ }
      this.currentUser = u;
      return { ok: true, user: u };
    },

    logout() {
      try { root.sessionStorage.removeItem(SESSION); } catch (e) { /* egal */ }
      this.currentUser = null;
    },

    restoreSession() {
      let id = null;
      try { id = root.sessionStorage.getItem(SESSION); } catch (e) { id = null; }
      if (!id) return null;
      this.currentUser = this.state.users.find((u) => u.id === id) || null;
      return this.currentUser;
    },

    can(action) {
      const role = this.currentUser ? this.currentUser.role : null;
      const m = {
        manager: ["start", "tische", "karte", "bestellen", "kueche", "lager", "kunden", "berichte", "schicht", "einstellungen", "zahlen", "storno", "rabatt"],
        cashier: ["start", "tische", "karte", "bestellen", "kueche", "zahlen", "rabatt"],
        service: ["start", "tische", "karte", "bestellen", "kueche", "zahlen", "rabatt"],
        kitchen: ["karte", "bestellen", "kueche", "lager"]
      };
      return !!(role && m[role] && m[role].indexOf(action) !== -1);
    },

    bill(id) { return this.state.bills.find((b) => b.id === id) || null; },
    openBillForTable(id) { return this.state.bills.find((b) => b.tableId === id && b.status === "open") || null; },
    openBills() { return this.state.bills.filter((b) => b.status === "open"); },

    openBill(tableId, guests) {
      const t = this.state.tables.find((x) => x.id === tableId);
      if (!t) return null;
      const existing = this.openBillForTable(tableId);
      if (existing) return existing;
      const b = {
        id: uid("b"), number: String(++this.state.counter.bill),
        tableId: t.id, tableName: t.name,
        waiter: this.currentUser ? this.currentUser.name : "Kasse",
        guests: Math.max(1, Number(guests) || 2),
        openedAt: new Date().toISOString(), paidAt: null, status: "open",
        items: [], discountPct: 0, tip: 0, payments: [], customerId: null, note: ""
      };
      this.state.bills.push(b);
      this.save();
      return b;
    },

    addItem(billId, item, qty) {
      const b = this.bill(billId);
      if (!b || !item) return null;
      const q = Math.max(1, Number(qty) || 1);
      const line = b.items.find((l) => l.itemId === item.id && !l.note);
      if (line) line.qty += q;
      else b.items.push({
        lineId: uid("l"), itemId: item.id, name: item.name, price: item.price,
        qty: q, station: item.station, note: "", guest: 1,
        addedAt: new Date().toISOString(), servedAt: null
      });
      this.save();
      return b;
    },

    changeQty(billId, lineId, delta) {
      const b = this.bill(billId);
      if (!b) return null;
      const l = b.items.find((x) => x.lineId === lineId);
      if (!l) return null;
      l.qty = Math.max(0, l.qty + Number(delta));
      if (!l.qty) b.items = b.items.filter((x) => x.lineId !== lineId);
      this.save();
      return b;
    },

    setLineNote(billId, lineId, note) {
      const b = this.bill(billId);
      const l = b && b.items.find((x) => x.lineId === lineId);
      if (l) l.note = String(note || "").slice(0, 120);
      this.save();
      return b;
    },

    removeLine(billId, lineId) {
      const b = this.bill(billId);
      if (b) { b.items = b.items.filter((x) => x.lineId !== lineId); this.save(); }
      return b;
    },

    setDiscount(billId, pct) {
      const b = this.bill(billId);
      if (b) { b.discountPct = Math.min(100, Math.max(0, Number(pct) || 0)); this.save(); }
      return b;
    },

    setTip(billId, amount) {
      const b = this.bill(billId);
      if (b) { b.tip = Math.max(0, C.round2(amount)); this.save(); }
      return b;
    },

    moveTable(billId, tableId) {
      const b = this.bill(billId);
      const t = this.state.tables.find((x) => x.id === tableId);
      if (!b || !t) return null;
      const other = this.openBillForTable(tableId);
      if (other && other.id !== b.id) {
        other.items = other.items.concat(b.items);
        other.guests += b.guests;
        other.payments = other.payments.concat(b.payments);
        this.state.bills = this.state.bills.filter((x) => x.id !== b.id);
        this.save();
        return other;
      }
      b.tableId = t.id; b.tableName = t.name;
      this.save();
      return b;
    },

    pay(billId, payments) {
      const b = this.bill(billId);
      if (!b) return null;
      b.payments = b.payments.concat(
        (payments || []).filter((p) => Number(p.amount) > 0).map((p) => ({
          method: p.method, amount: C.round2(p.amount), at: new Date().toISOString()
        }))
      );
      if (C.isPaid(b)) {
        b.status = "paid";
        b.paidAt = new Date().toISOString();
        this.state.inventory = C.inventoryAfterSale(this.state.inventory, b.items);
      }
      this.save();
      return b;
    },

    voidBill(billId) {
      const b = this.bill(billId);
      if (b) {
        b.status = "void"; b.paidAt = new Date().toISOString();
        b.voidedBy = this.currentUser ? this.currentUser.name : "";
        this.save();
      }
      return b;
    },

    addCustomer(data) {
      const name = String(data.name || "").trim();
      if (!name) return null;
      const c = {
        id: uid("c"), name, phone: String(data.phone || "").trim(),
        note: String(data.note || "").trim(), createdAt: new Date().toISOString()
      };
      this.state.customers.push(c);
      this.save();
      return c;
    },

    linkCustomer(billId, customerId) {
      const b = this.bill(billId);
      if (b) { b.customerId = customerId || null; this.save(); }
      return b;
    },

    restock(itemId, amount) {
      this.state.inventory = C.inventoryAfterRestock(this.state.inventory, itemId, amount);
      this.save();
    },

    setStock(itemId, stock) {
      this.state.inventory = this.state.inventory.map((r) =>
        r.itemId === itemId ? Object.assign({}, r, { stock: Math.max(0, C.round2(stock)) }) : r
      );
      this.save();
    },

    currentShift() {
      return this.state.shifts.find((s) => s.id === this.state.currentShiftId) || null;
    },

    openShift(float) {
      if (this.currentShift()) return this.currentShift();
      const s = {
        id: uid("s"), openedAt: new Date().toISOString(),
        openedBy: this.currentUser ? this.currentUser.name : "",
        openingFloat: C.round2(float), closedAt: null, countedCash: null
      };
      this.state.shifts.push(s);
      this.state.currentShiftId = s.id;
      this.save();
      return s;
    },

    setCountedCash(amount) {
      const s = this.currentShift();
      if (s) { s.countedCash = C.round2(amount); this.save(); }
      return s;
    },

    closeShift(counted) {
      const s = this.currentShift();
      if (!s) return null;
      if (counted != null) s.countedCash = C.round2(counted);
      s.closedAt = new Date().toISOString();
      s.closedBy = this.currentUser ? this.currentUser.name : "";
      this.state.currentShiftId = null;
      this.save();
      return s;
    },

    addUser(data) {
      const name = String(data.name || "").trim();
      if (!name || !String(data.pin || "").trim()) return { ok: false, error: "Name und PIN sind nötig." };
      if (this.state.users.some((u) => u.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: "Name ist bereits vergeben." };
      }
      this.state.users.push({ id: uid("u"), name, role: data.role || "cashier", pin: String(data.pin).trim() });
      this.save();
      return { ok: true };
    },

    setUserPin(id, pin) {
      const u = this.state.users.find((x) => x.id === id);
      if (!u || !String(pin || "").trim()) return false;
      u.pin = String(pin).trim();
      this.save();
      return true;
    },

    addTable(data) {
      const name = String(data.name || "").trim();
      if (!name) return null;
      const t = {
        id: uid("t"), name, zone: String(data.zone || "Innenraum").trim(),
        seats: Math.max(1, Number(data.seats) || 2)
      };
      this.state.tables.push(t);
      this.save();
      return t;
    },

    removeTable(id) {
      if (this.openBillForTable(id)) return false;
      this.state.tables = this.state.tables.filter((t) => t.id !== id);
      this.save();
      return true;
    },

    exportJson() { return JSON.stringify(this.state, null, 2); },

    importJson(text) {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.bills)) {
          return { ok: false, error: "Das ist keine gültige Sicherungsdatei." };
        }
        this.state = parsed;
        this.ensure();
        this.save();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: "Datei ist kein gültiges JSON." };
      }
    },

    zReport(shift) { return C.zReport(shift || this.currentShift(), this.state.bills); }
  };

  root.Store = Store;
})(window);
