/* Steuerung: Anmeldung, Navigation, Aktionen. */
(function (root) {
  "use strict";
  const C = root.Core;
  const S = root.Store;
  const U = root.UI;
  const V = root.Views;

  const NAV = [
    { id: "start", label: "Übersicht", roles: ["manager", "cashier", "service"] },
    { id: "tische", label: "Tische", roles: ["manager", "cashier", "service"] },
    { id: "bestellen", label: "Bestellen", roles: ["manager", "cashier", "service", "kitchen"] },
    { id: "karte", label: "Karte", roles: ["manager", "cashier", "service", "kitchen"] },
    { id: "kueche", label: "Küche/Theke", roles: ["manager", "cashier", "service", "kitchen"] },
    { id: "lager", label: "Lager", roles: ["manager", "kitchen"] },
    { id: "kunden", label: "Kunden", roles: ["manager", "cashier", "service"] },
    { id: "berichte", label: "Berichte", roles: ["manager"] },
    { id: "schicht", label: "Schicht", roles: ["manager", "cashier"] },
    { id: "einstellungen", label: "Einstellungen", roles: ["manager"] }
  ];

  const ui = { view: "start", billId: null, zone: "Alle", cat: "Alle", query: "", station: "kitchen", range: "7", focusSearch: false };

  function stateWithUi() { return Object.assign({}, S.state, { ui: ui }); }

  function themeDark() { return document.documentElement.dataset.theme === "dark"; }
  function themeIcon() { return themeDark() ? "☀" : "☾"; }
  function themeButton() {
    return '<button type="button" class="icon-btn theme-toggle" data-act="theme" title="' +
      (themeDark() ? "Helles Design" : "Dunkles Design") + '" aria-label="Design wechseln">' + themeIcon() + '</button>';
  }
  function applyTheme(next) {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("kassen-theme", next); } catch (e) { /* ohne Speicher */ }
    U.$$('[data-act="theme"]').forEach((btn) => {
      btn.textContent = next === "dark" ? "☀" : "☾";
      btn.title = next === "dark" ? "Helles Design" : "Dunkles Design";
    });
  }

  function seedDemo() {
    const s = S.state;
    if (s.settings.demoSeeded) return;
    s.settings.demoSeeded = true;
    const dayAt = (daysAgo, hour, min) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      d.setHours(hour, min || 0, 0, 0);
      return d.toISOString();
    };
    const pairs = [
      [0, 9, ["a02", "a11"], ["cash", "card"]],
      [0, 12, ["a21", "a08"], ["card"]],
      [0, 15, ["a03", "a13", "a06"], ["terminal"]],
      [1, 10, ["a01", "a12"], ["cash"]],
      [1, 13, ["a22", "a26"], ["card"]],
      [2, 11, ["a04", "a17"], ["googlepay"]]
    ];
    pairs.forEach((p, i) => {
      const table = s.tables[i % s.tables.length];
      const openedAt = dayAt(p[0], p[1], 5);
      const paidAt = dayAt(p[0], p[1] + 1, 20);
      const items = p[2].map((id, j) => {
        const m = s.menu.find((x) => x.id === id);
        return {
          lineId: "demo_" + i + "_" + j, itemId: m.id, name: m.name, price: m.price,
          qty: j === 0 ? 2 : 1, station: m.station, note: "", guest: 1,
          addedAt: openedAt, servedAt: paidAt
        };
      });
      const bill = {
        id: "demo_b_" + i, number: String(++s.counter.bill),
        tableId: table.id, tableName: table.name, waiter: "Demo",
        guests: 2, openedAt, paidAt, status: "paid", items,
        discountPct: 0, tip: 0, payments: [], customerId: null, note: "Beispieldaten"
      };
      const total = C.billTotals(bill).total;
      bill.payments = p[3].map((m, j) => ({ method: m, amount: j === 0 ? total : 0, at: paidAt })).filter((x) => x.amount > 0);
      s.bills.push(bill);
      s.inventory = C.inventoryAfterSale(s.inventory, items);
    });
    S.save();
  }

  function loginHtml() {
    return '<div class="login-wrap"><form class="login-card" id="loginForm">' +
      '<div class="logo"><span class="logo-mark">K</span><div><strong>Kasse</strong><small>Demo · lokal</small></div>' + themeButton() + '</div>' +
      '<h1>Willkommen zurück</h1><p class="muted">Melde dich mit einem Demo-Konto an.</p>' +
      '<label class="field"><span>Name</span><input id="loginName" autocomplete="username" required></label>' +
      '<label class="field"><span>PIN</span><input id="loginPin" type="password" inputmode="numeric" autocomplete="current-password" required></label>' +
      '<button type="submit" class="btn primary wide">Anmelden</button>' +
      '<div class="demo-users"><span class="muted small">Demo-Konten (Klick füllt aus)</span>' +
        S.state.users.map((u) => '<button type="button" class="chip" data-act="quick-login" data-id="' + U.esc(u.name) + '">' + U.esc(u.name) + '</button>').join("") +
      '</div><p class="muted small">Kein Upload. Keine echten Zahlungen. Alle Daten bleiben auf diesem Gerät.</p>' +
    '</form></div>';
  }

  function bindLogin() {
    const form = document.getElementById("loginForm");
    if (!form) return;
    const name = document.getElementById("loginName");
    const pin = document.getElementById("loginPin");
    form.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.isComposing || e.keyCode === 229)) e.preventDefault();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = S.login(name.value, pin.value);
      if (!res.ok) {
        U.toast(res.error, "error");
        pin.value = "";
        pin.focus();
        return;
      }
      ui.view = "start";
      ui.billId = null;
      render();
    });
  }

  function shellHtml(user) {
    const nav = NAV.filter((n) => n.roles.indexOf(user.role) !== -1).map((n) => {
      const active = ui.view === n.id || (n.id === "bestellen" && ui.view === "order") ||
        (n.id === "tische" && ui.view === "order");
      return '<button type="button" class="nav-btn' + (active ? " active" : "") + '" data-act="nav" data-id="' + n.id + '">' + U.esc(n.label) + '</button>';
    }).join("");
    const shift = S.currentShift();
    return '<header class="topbar"><div class="logo small"><span class="logo-mark">K</span><div><strong>Kasse</strong><small>Demo</small></div></div>' +
      '<nav class="nav">' + nav + '</nav>' +
      '<div class="top-right"><span class="user-pill">' + U.esc(user.name) + '</span>' +
      '<span class="shift-pill ' + (shift ? "on" : "") + '">' + (shift ? "Schicht aktiv" : "Keine Schicht") + '</span>' +
      '<button type="button" class="icon-btn" data-act="logout" title="Abmelden">↪</button>' + themeButton() + '</div></header>';
  }

  function viewHtml() {
    const state = stateWithUi();
    switch (ui.view) {
      case "tische": return V.tische(state);
      case "bestellen": return V.karte(state);
      case "order": return V.order(state, ui.billId);
      case "karte": return V.karte(state);
      case "kueche": return V.kueche(state);
      case "lager": return V.lager(state);
      case "kunden": return V.kunden(state);
      case "berichte": return V.berichte(state);
      case "schicht": return V.schicht(state);
      case "einstellungen": return V.einstellungen(state);
      default: return V.dashboard(state);
    }
  }

  function render() {
    const app = document.getElementById("app");
    if (!S.currentUser) {
      app.innerHTML = loginHtml();
      document.title = "Kasse · Anmeldung";
      bindLogin();
      const first = document.getElementById("loginName");
      if (first) first.focus();
      return;
    }
    app.innerHTML = shellHtml(S.currentUser) + '<main class="main">' + viewHtml() + '</main>';
    document.title = "Kasse · " + (NAV.find((n) => n.id === ui.view) || { label: "Kasse" }).label;
    const search = document.getElementById("menuSearch");
    if (search) {
      search.addEventListener("input", () => {
        ui.query = search.value;
        ui.focusSearch = true;
        render();
      });
      if (ui.focusSearch) {
        ui.focusSearch = false;
        search.focus();
        try { search.setSelectionRange(search.value.length, search.value.length); } catch (e) { /* egal */ }
      }
    }
  }

  function openPayment(billId) {
    const b = S.bill(billId);
    if (!b) return;
    let method = "cash";
    const open = C.amountOpen(b);
    U.modal({
      title: "Zahlung · " + b.tableName,
      size: "wide",
      body: '<div class="pay-sum"><span>Offen</span><strong>' + U.money(open) + '</strong></div>' +
        '<div class="pay-methods">' + Object.keys(V.METHODS).map((m, i) =>
          '<button type="button" class="chip ' + (i === 0 ? "on" : "") + '" data-method="' + m + '">' + U.esc(V.METHODS[m]) + '</button>').join("") + '</div>' +
        '<div class="pay-fields"><label class="field"><span>Betrag</span><input id="payAmount" type="number" step="0.01" min="0" value="' + open.toFixed(2) + '"></label>' +
        '<label class="field"><span>Trinkgeld</span><input id="payTip" type="number" step="0.01" min="0" value="' + Number(b.tip || 0).toFixed(2) + '"></label></div>' +
        '<div class="pay-quick"><button type="button" class="btn small" data-quick="open">Offener Betrag</button>' +
        '<button type="button" class="btn small" data-quick="round">Aufrunden</button>' +
        '<button type="button" class="btn small" data-quick="split">Gleich teilen (' + b.guests + ')</button></div>' +
        '<div class="pay-info" id="payInfo"></div>',
      actions: '<button type="button" class="btn" data-close="1">Abbrechen</button>' +
        '<button type="button" class="btn primary" id="payBook">Zahlung buchen</button>'
    });
    const amountEl = document.getElementById("payAmount");
    const tipEl = document.getElementById("payTip");
    const infoEl = document.getElementById("payInfo");
    function openNow() {
      return C.round2(C.amountOpen(b) + (Number(tipEl.value || 0) - Number(b.tip || 0)));
    }
    function refresh() {
      const rest = C.round2(openNow() - (Number(amountEl.value) || 0));
      infoEl.textContent = rest > 0.004 ? "Rest nach dieser Zahlung: " + U.money(rest) : "Wechselgeld: " + U.money(-rest);
    }
    U.$$("#modalRoot [data-method]").forEach((btn) => btn.addEventListener("click", () => {
      U.$$("#modalRoot [data-method]").forEach((x) => x.classList.remove("on"));
      btn.classList.add("on");
      method = btn.getAttribute("data-method");
    }));
    U.$$("#modalRoot [data-quick]").forEach((btn) => btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-quick");
      if (k === "open") amountEl.value = openNow().toFixed(2);
      if (k === "round") amountEl.value = Math.ceil(openNow()).toFixed(2);
      if (k === "split") {
        const parts = C.splitEven(openNow(), b.guests);
        amountEl.value = parts[0].toFixed(2);
        U.toast(b.guests + " × " + U.money(parts[0]));
      }
      refresh();
    }));
    amountEl.addEventListener("input", refresh);
    tipEl.addEventListener("input", refresh);
    refresh();
    document.getElementById("payBook").addEventListener("click", () => {
      S.setTip(billId, Number(tipEl.value) || 0);
      const amount = C.round2(Number(amountEl.value) || 0);
      if (amount <= 0) { U.toast("Betrag muss größer als 0 sein.", "error"); return; }
      S.pay(billId, [{ method, amount }]);
      U.closeModal();
      const after = S.bill(billId);
      if (after && after.status === "paid") {
        U.modal({
          title: "Zahlung abgeschlossen", size: "wide",
          body: V.bon(S.state, after),
          actions: '<button type="button" class="btn" data-close="1">Schließen</button><button type="button" class="btn primary" data-act="print">Drucken</button>'
        });
      } else {
        U.toast("Teilzahlung gebucht · offen: " + U.money(C.amountOpen(after)), "ok");
        render();
      }
    });
  }

  function moveDialog(billId) {
    const b = S.bill(billId);
    if (!b) return;
    U.modal({
      title: "Umbuchen · " + b.tableName,
      body: '<div class="move-list">' + S.state.tables.filter((t) => t.id !== b.tableId).map((t) =>
        '<button type="button" class="move-row" data-move="' + U.esc(t.id) + '"><span><strong>' + U.esc(t.name) + '</strong><em>' + U.esc(t.zone) + '</em></span>' +
        (S.openBillForTable(t.id) ? '<em>belegt · zusammenlegen</em>' : '<em>frei</em>') + '</button>').join("") + '</div>'
    });
    U.$$("#modalRoot [data-move]").forEach((btn) => btn.addEventListener("click", () => {
      const res = S.moveTable(billId, btn.getAttribute("data-move"));
      U.closeModal();
      if (res) {
        ui.billId = res.id;
        U.toast("Umgebucht auf " + res.tableName, "ok");
        render();
      }
    }));
  }

  function exportBackup() {
    const blob = new Blob([S.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const d = new Date();
    a.href = url;
    a.download = "kassen-sicherung-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    U.toast("Sicherung heruntergeladen.", "ok");
  }

  function importBackup() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = S.importJson(String(reader.result || ""));
        if (!res.ok) { U.toast(res.error, "error"); return; }
        ui.view = "start"; ui.billId = null;
        render();
        U.toast("Sicherung geladen.", "ok");
      };
      reader.readAsText(file);
    });
    input.click();
  }

  function handle(act, el, id) {
    switch (act) {
      case "nav":
        ui.view = id;
        ui.billId = null;
        ui.query = "";
        if (id === "bestellen") ui.view = "karte";
        render();
        break;
      case "theme":
        applyTheme(themeDark() ? "light" : "dark");
        break;
      case "logout":
        S.logout(); ui.view = "start"; ui.billId = null; render();
        break;
      case "quick-login": {
        const u = S.state.users.find((x) => x.name === id);
        const n = document.getElementById("loginName");
        const p = document.getElementById("loginPin");
        if (u && n && p) { n.value = u.name; p.value = u.pin; document.getElementById("loginForm").requestSubmit(); }
        break;
      }
      case "zone": ui.zone = id; render(); break;
      case "cat": ui.cat = id; render(); break;
      case "range": ui.range = id; render(); break;
      case "station": ui.station = id; render(); break;
      case "open-bill": {
        const b = S.openBill(id, 2);
        if (b) { ui.billId = b.id; ui.view = "order"; ui.cat = "Alle"; ui.query = ""; render(); }
        break;
      }
      case "goto-bill":
        ui.billId = id; ui.view = "order"; ui.cat = "Alle"; ui.query = ""; render();
        break;
      case "add-item": {
        const item = S.state.menu.find((m) => m.id === id);
        if (item && ui.billId) { S.addItem(ui.billId, item, 1); render(); }
        break;
      }
      case "qty":
        if (ui.billId) { S.changeQty(ui.billId, id, Number(el.getAttribute("data-delta")) || 0); render(); }
        break;
      case "note": {
        const b = S.bill(ui.billId);
        const line = b && b.items.find((l) => l.lineId === id);
        if (!line) break;
        U.inputDialog({ title: "Notiz", label: "Hinweis für die Küche", value: line.note, ok: "Speichern" }).then((v) => {
          if (v === null) return;
          S.setLineNote(ui.billId, id, v); render();
        });
        break;
      }
      case "remove-line":
        if (ui.billId) { S.removeLine(ui.billId, id); render(); }
        break;
      case "discount":
        U.inputDialog({ title: "Rabatt", label: "Prozent (0–100)", type: "number", inputmode: "decimal", value: String(S.bill(id).discountPct || 0), ok: "Übernehmen" }).then((v) => {
          if (v === null) return;
          S.setDiscount(id, Number(v) || 0); render();
        });
        break;
      case "move": moveDialog(id); break;
      case "void":
        U.confirmDialog("Diese Rechnung stornieren?", { title: "Storno", ok: "Stornieren", danger: true }).then((yes) => {
          if (!yes) return;
          S.voidBill(id); ui.view = "tische"; ui.billId = null; render();
          U.toast("Rechnung storniert.", "ok");
        });
        break;
      case "pay": openPayment(id); break;
      case "served": {
        const b = S.bill(el.getAttribute("data-bill"));
        const l = b && b.items.find((x) => x.lineId === el.getAttribute("data-line"));
        if (l) { l.servedAt = new Date().toISOString(); S.save(); render(); U.toast("Als abgeholt markiert.", "ok"); }
        break;
      }
      case "restock":
        S.restock(id, Number(el.getAttribute("data-amount")) || 1); render();
        break;
      case "set-stock": {
        const r = S.state.inventory.find((x) => x.itemId === id);
        U.inputDialog({ title: "Bestand setzen", label: "Neuer Bestand", type: "number", inputmode: "decimal", value: String(r ? r.stock : 0), ok: "Setzen" }).then((v) => {
          if (v === null) return;
          S.setStock(id, Number(v) || 0); render();
        });
        break;
      }
      case "link-customer": {
        const bill = S.bill(id);
        if (!bill) break;
        const list = S.state.customers.map((c) =>
          '<button type="button" class="move-row" data-pick-customer="' + U.esc(c.id) + '">' +
            '<span><strong>' + U.esc(c.name) + '</strong><em>' + U.esc(c.phone || "Ohne Telefon") + '</em></span>' +
            (bill.customerId === c.id ? '<em>✓ aktuell</em>' : '') + '</button>').join("");
        U.modal({
          title: "Kunde zuordnen · #" + bill.number,
          body: '<div class="move-list">' + (list || '<p class="muted">Noch keine Kunden angelegt.</p>') +
            '<button type="button" class="move-row" data-pick-customer=""><span><strong>Kein Kunde</strong></span></button></div>',
          actions: '<button type="button" class="btn" data-close="1">Abbrechen</button>'
        });
        U.$$("#modalRoot [data-pick-customer]").forEach((btn) => btn.addEventListener("click", () => {
          const picked = btn.getAttribute("data-pick-customer") || null;
          S.linkCustomer(id, picked);
          U.closeModal();
          render();
          U.toast(picked ? "Kunde zugeordnet." : "Zuordnung entfernt.", "ok");
        }));
        break;
      }
      case "order-for-customer": {
        const cust = S.state.customers.find((c) => c.id === id);
        if (!cust) break;
        const free = S.state.tables.filter((t) => !S.openBillForTable(t.id));
        if (!free.length) { U.toast("Kein freier Tisch verfügbar.", "error"); break; }
        U.modal({
          title: "Bestellung für " + cust.name,
          body: '<p class="dialog-text">Tisch auswählen:</p><div class="move-list">' +
            free.map((t) => '<button type="button" class="move-row" data-pick-table="' + U.esc(t.id) + '">' +
              '<span><strong>' + U.esc(t.name) + '</strong><em>' + U.esc(t.zone) + ' · ' + t.seats + ' Plätze</em></span></button>').join("") + '</div>',
          actions: '<button type="button" class="btn" data-close="1">Abbrechen</button>'
        });
        U.$$("#modalRoot [data-pick-table]").forEach((btn) => btn.addEventListener("click", () => {
          const bill = S.openBill(btn.getAttribute("data-pick-table"), 2);
          if (!bill) { U.closeModal(); U.toast("Tisch konnte nicht geöffnet werden.", "error"); return; }
          S.linkCustomer(bill.id, cust.id);
          U.closeModal();
          ui.billId = bill.id; ui.view = "order"; ui.cat = "Alle"; ui.query = "";
          render();
          U.toast("Rechnung für " + cust.name + " geöffnet.", "ok");
        }));
        break;
      }
      case "new-customer":
        U.modal({
          title: "Kunde anlegen",
          body: '<label class="field"><span>Name</span><input id="cName"></label>' +
            '<label class="field"><span>Telefon</span><input id="cPhone"></label>' +
            '<label class="field"><span>Notiz</span><input id="cNote"></label>',
          actions: '<button type="button" class="btn" data-close="1">Abbrechen</button><button type="button" class="btn primary" id="cSave">Speichern</button>'
        });
        document.getElementById("cSave").addEventListener("click", () => {
          if (!S.addCustomer({ name: document.getElementById("cName").value, phone: document.getElementById("cPhone").value, note: document.getElementById("cNote").value })) {
            U.toast("Name ist nötig.", "error"); return;
          }
          U.closeModal(); render(); U.toast("Kunde angelegt.", "ok");
        });
        break;
      case "open-shift":
        U.inputDialog({ title: "Schicht starten", label: "Wechselgeld", type: "number", inputmode: "decimal", value: "100", ok: "Starten" }).then((v) => {
          if (v === null) return;
          S.openShift(Number(v) || 0); render(); U.toast("Schicht gestartet.", "ok");
        });
        break;
      case "save-count": {
        const f = document.getElementById("countedCash");
        if (f) { S.setCountedCash(Number(f.value) || 0); render(); U.toast("Gezählter Betrag gespeichert.", "ok"); }
        break;
      }
      case "close-shift": {
        const f = document.getElementById("countedCash");
        const counted = f && f.value !== "" ? Number(f.value) : null;
        U.confirmDialog("Schicht abschließen?", { title: "Schicht abschließen", ok: "Abschließen", danger: true }).then((yes) => {
          if (!yes) return;
          const s = S.closeShift(counted);
          render();
          if (s) {
            const z = C.zReport(s, S.state.bills);
            U.toast("Schicht geschlossen · Differenz " + (z.difference == null ? "–" : U.money(z.difference)), "ok");
          }
        });
        break;
      }
      case "print-z": {
        const s = S.currentShift();
        if (s) U.modal({
          title: "Z-Bericht", size: "wide", body: V.zBon(S.state, s),
          actions: '<button type="button" class="btn" data-close="1">Schließen</button><button type="button" class="btn primary" data-act="print">Drucken</button>'
        });
        break;
      }
      case "new-user":
        U.modal({
          title: "Benutzer anlegen",
          body: '<label class="field"><span>Name</span><input id="uName"></label>' +
            '<label class="field"><span>Rolle</span><select id="uRole"><option value="cashier">Kasse</option><option value="service">Service</option><option value="kitchen">Küche</option><option value="manager">Leitung</option></select></label>' +
            '<label class="field"><span>PIN</span><input id="uPin" inputmode="numeric"></label>',
          actions: '<button type="button" class="btn" data-close="1">Abbrechen</button><button type="button" class="btn primary" id="uSave">Speichern</button>'
        });
        document.getElementById("uSave").addEventListener("click", () => {
          const res = S.addUser({ name: document.getElementById("uName").value, role: document.getElementById("uRole").value, pin: document.getElementById("uPin").value });
          if (!res.ok) { U.toast(res.error, "error"); return; }
          U.closeModal(); render(); U.toast("Benutzer angelegt.", "ok");
        });
        break;
      case "set-pin":
        U.inputDialog({ title: "PIN ändern", label: "Neue PIN", inputmode: "numeric", ok: "Speichern" }).then((v) => {
          if (v === null) return;
          if (!S.setUserPin(id, v)) { U.toast("PIN darf nicht leer sein.", "error"); return; }
          U.toast("PIN geändert.", "ok");
        });
        break;
      case "new-table":
        U.modal({
          title: "Tisch anlegen",
          body: '<label class="field"><span>Name</span><input id="tName"></label>' +
            '<label class="field"><span>Bereich</span><input id="tZone" value="Innenraum"></label>' +
            '<label class="field"><span>Plätze</span><input id="tSeats" type="number" min="1" value="2"></label>',
          actions: '<button type="button" class="btn" data-close="1">Abbrechen</button><button type="button" class="btn primary" id="tSave">Speichern</button>'
        });
        document.getElementById("tSave").addEventListener("click", () => {
          if (!S.addTable({ name: document.getElementById("tName").value, zone: document.getElementById("tZone").value, seats: document.getElementById("tSeats").value })) {
            U.toast("Name ist nötig.", "error"); return;
          }
          U.closeModal(); render();
        });
        break;
      case "remove-table":
        U.confirmDialog("Diesen Tisch löschen?", { title: "Tisch löschen", ok: "Löschen", danger: true }).then((yes) => {
          if (!yes) return;
          if (!S.removeTable(id)) { U.toast("Tisch hat eine offene Rechnung.", "error"); return; }
          render();
        });
        break;
      case "export": exportBackup(); break;
      case "import": importBackup(); break;
      case "reset":
        U.confirmDialog("Alle lokalen Daten löschen und mit Demodaten neu starten?", { title: "Zurücksetzen", ok: "Zurücksetzen", danger: true }).then((yes) => {
          if (!yes) return;
          S.reset(); seedDemo(); S.restoreSession(); ui.view = "start"; ui.billId = null; render();
          U.toast("Zurückgesetzt.", "ok");
        });
        break;
      case "print": window.print(); break;
      default: break;
    }
  }

  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    handle(el.getAttribute("data-act"), el, el.getAttribute("data-id"));
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      const rootEl = document.getElementById("modalRoot");
      if (rootEl && rootEl.innerHTML) U.closeModal();
    }
  });

  S.load();
  seedDemo();
  S.restoreSession();
  render();

  root.App = { ui, render, handle };
})(window);
