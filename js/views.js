/* Ansichten – erzeugen HTML, ohne Zustand zu verändern. */
(function (root) {
  "use strict";
  const C = root.Core;
  const S = root.Store;
  const U = root.UI;

  const STATION = { bar: "Theke", kitchen: "Küche" };
  const METHODS = {
    cash: "Bar", card: "Karte", terminal: "Kartenterminal",
    applepay: "Apple Pay", googlepay: "Google Pay", handypay: "Handy-zu-Handy"
  };

  function icon(station) { return station === "kitchen" ? "🍳" : "☕"; }

  function kpi(label, value, hint) {
    return '<div class="kpi"><span>' + U.esc(label) + '</span><strong>' + U.esc(value) + '</strong>' +
      (hint ? '<em>' + U.esc(hint) + '</em>' : "") + '</div>';
  }
  function empty(title, text) {
    return '<div class="empty"><strong>' + U.esc(title) + '</strong><span>' + U.esc(text) + '</span></div>';
  }
  function row(label, value, cls) {
    return '<div class="kv-row ' + (cls || "") + '"><span>' + U.esc(label) + '</span><strong>' + U.esc(value) + '</strong></div>';
  }

  function dashboard(state) {
    const open = S.openBills();
    const sum = open.reduce((s, b) => s + C.billTotals(b).total, 0);
    const shift = S.currentShift();
    const today = C.groupByDay(state.bills).filter((d) => d.day === new Date().toISOString().slice(0, 10))[0];
    return '<section class="view">' +
      '<div class="page-title"><h1>Übersicht</h1><span class="muted">' + U.esc(state.settings.venue) + '</span></div>' +
      '<div class="kpis">' +
        kpi("Umsatz heute", U.money(today ? today.revenue : 0)) +
        kpi("Offene Rechnungen", String(open.length)) +
        kpi("Offener Betrag", U.money(sum)) +
        kpi("Schicht", shift ? "seit " + U.fmtTime(shift.openedAt) : "nicht gestartet") +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-head"><h2>Offene Tische</h2></div><div class="compact-list">' +
          (open.length ? open.slice().sort((a, b) => a.openedAt < b.openedAt ? -1 : 1).map((b) =>
            '<button type="button" class="list-item" data-act="goto-bill" data-id="' + U.esc(b.id) + '">' +
              '<span><strong>' + U.esc(b.tableName) + '</strong><em>#' + U.esc(b.number) + ' · ' + U.esc(b.waiter) + ' · ' + U.duration(b.openedAt) + '</em></span>' +
              '<b>' + U.money(C.billTotals(b).total) + '</b></button>'
          ).join("") : empty("Nichts offen", "Tisch antippen, um eine Rechnung zu öffnen.")) +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Schnellstart</h2></div>' +
          '<div class="quick-grid">' +
            '<button type="button" class="quick" data-act="nav" data-id="tische"><span>▦</span>Tische</button>' +
            '<button type="button" class="quick" data-act="nav" data-id="bestellen"><span>＋</span>Neue Bestellung</button>' +
            '<button type="button" class="quick" data-act="nav" data-id="berichte"><span>▥</span>Berichte</button>' +
            '<button type="button" class="quick" data-act="nav" data-id="schicht"><span>◷</span>Schicht</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function tische(state) {
    const zones = [];
    state.tables.forEach((t) => { if (zones.indexOf(t.zone) === -1) zones.push(t.zone); });
    const zone = state.ui.zone || "Alle";
    const cards = state.tables.filter((t) => zone === "Alle" || t.zone === zone).map((t) => {
      const b = S.openBillForTable(t.id);
      return '<button type="button" class="table ' + (b ? "busy" : "") + '" data-act="' + (b ? "goto-bill" : "open-bill") + '" data-id="' + U.esc(b ? b.id : t.id) + '">' +
        '<span class="table-name">' + U.esc(t.name) + '</span>' +
        '<span class="table-zone">' + U.esc(t.zone) + ' · ' + t.seats + ' Plätze</span>' +
        (b ? '<strong>' + U.money(C.billTotals(b).total) + '</strong><em>' + U.duration(b.openedAt) + '</em>' : '<em class="free">frei</em>') +
        '</button>';
    }).join("");
    return '<section class="view">' +
      '<div class="page-title"><h1>Tische</h1><div class="chips">' +
        ['Alle'].concat(zones).map((z) => '<button type="button" class="chip ' + (zone === z ? "on" : "") + '" data-act="zone" data-id="' + U.esc(z) + '">' + U.esc(z) + '</button>').join("") +
      '</div></div>' +
      '<div class="table-grid">' + cards + '</div>' +
    '</section>';
  }

  function karte(state) {
    const cats = [];
    state.menu.forEach((m) => { if (cats.indexOf(m.category) === -1) cats.push(m.category); });
    const cat = state.ui.cat || "Alle";
    const q = (state.ui.query || "").toLowerCase();
    const list = state.menu.filter((m) => (cat === "Alle" || m.category === cat) && (!q || m.name.toLowerCase().indexOf(q) !== -1));
    return '<section class="view">' +
      '<div class="page-title"><h1>Karte</h1><span class="muted">' + state.menu.length + ' Artikel</span></div>' +
      '<div class="toolbar"><div class="chips">' +
        ['Alle'].concat(cats).map((c) => '<button type="button" class="chip ' + (cat === c ? "on" : "") + '" data-act="cat" data-id="' + U.esc(c) + '">' + U.esc(c) + '</button>').join("") +
      '</div><input class="search" id="menuSearch" type="search" placeholder="Artikel suchen" value="' + U.esc(state.ui.query || "") + '"></div>' +
      '<div class="card"><table class="table"><thead><tr><th>Artikel</th><th>Kategorie</th><th>Station</th><th class="num">Preis</th></tr></thead><tbody>' +
        list.map((m) => '<tr><td><strong>' + U.esc(m.name) + '</strong><div class="muted small">' + U.esc(m.desc || "") + '</div></td>' +
          '<td>' + U.esc(m.category) + '</td><td>' + U.esc(STATION[m.station] || m.station) + '</td><td class="num">' + U.money(m.price) + '</td></tr>').join("") +
      '</tbody></table></div>' +
    '</section>';
  }

  function order(state, billId) {
    const b = S.bill(billId);
    if (!b) return '<section class="view">' + empty("Rechnung nicht gefunden", "Bitte einen Tisch auswählen.") + '</section>';
    const cust = b.customerId ? state.customers.find((c) => c.id === b.customerId) : null;
    const t = C.billTotals(b);
    const cats = [];
    state.menu.forEach((m) => { if (cats.indexOf(m.category) === -1) cats.push(m.category); });
    const cat = state.ui.cat || "Alle";
    const q = (state.ui.query || "").toLowerCase();
    const items = state.menu.filter((m) => (cat === "Alle" || m.category === cat) && (!q || m.name.toLowerCase().indexOf(q) !== -1));
    const lines = b.items.length ? b.items.map((l) =>
      '<div class="line"><div class="line-main"><strong>' + U.esc(l.name) + '</strong><em>' + icon(l.station) + ' ' + U.esc(STATION[l.station] || l.station) + (l.note ? ' · ' + U.esc(l.note) : '') + '</em></div>' +
        '<div class="qty"><button type="button" data-act="qty" data-id="' + U.esc(l.lineId) + '" data-delta="-1">−</button><span>' + l.qty + '</span><button type="button" data-act="qty" data-id="' + U.esc(l.lineId) + '" data-delta="1">+</button></div>' +
        '<strong>' + U.money(C.lineTotal(l)) + '</strong>' +
        '<button type="button" class="icon-btn" data-act="note" data-id="' + U.esc(l.lineId) + '" title="Notiz">✎</button>' +
        '<button type="button" class="icon-btn" data-act="remove-line" data-id="' + U.esc(l.lineId) + '" title="Entfernen">×</button>' +
      '</div>').join("") : empty("Noch nichts bestellt", "Artikel antippen.");

    return '<section class="view">' +
      '<div class="page-title"><button type="button" class="btn" data-act="nav" data-id="tische">← Tische</button>' +
        '<h1>' + U.esc(b.tableName) + '</h1><span class="muted">#' + U.esc(b.number) + '</span></div>' +
      '<div class="order-layout">' +
        '<div class="card"><div class="toolbar"><div class="chips">' +
          ['Alle'].concat(cats).map((c) => '<button type="button" class="chip ' + (cat === c ? "on" : "") + '" data-act="cat" data-id="' + U.esc(c) + '">' + U.esc(c) + '</button>').join("") +
        '</div><input class="search" id="menuSearch" type="search" placeholder="Suchen" value="' + U.esc(state.ui.query || "") + '"></div>' +
        '<div class="menu-grid">' + items.map((m) =>
          '<button type="button" class="menu-item" data-act="add-item" data-id="' + U.esc(m.id) + '">' +
            '<span>' + icon(m.station) + ' <strong>' + U.esc(m.name) + '</strong></span><b>' + U.money(m.price) + '</b></button>').join("") +
        '</div></div>' +
        '<aside class="card cart"><div class="card-head"><h2>Rechnung</h2><span class="muted">' + U.esc(b.waiter) + ' · ' + b.guests + ' Gäste</span></div>' +
          (cust ? '<div class="assigned">Kunde: <strong>' + U.esc(cust.name) + '</strong>' + (cust.phone ? ' · ' + U.esc(cust.phone) : '') + '</div>' : '') +
          '<div class="lines">' + lines + '</div>' +
          '<div class="sums">' + row("Zwischensumme", U.money(t.subtotal)) +
            (t.discount ? row("Rabatt " + t.discountPct + " %", "−" + U.money(t.discount)) : "") +
            (t.tip ? row("Trinkgeld", U.money(t.tip)) : "") +
            row("Gesamt", U.money(t.total), "total") + '</div>' +
          '<div class="cart-actions">' +
            '<button type="button" class="btn" data-act="link-customer" data-id="' + U.esc(b.id) + '">' + (cust ? "Kunde: " + U.esc(cust.name) : "Kunde wählen") + '</button>' +
            '<button type="button" class="btn" data-act="discount" data-id="' + U.esc(b.id) + '">Rabatt</button>' +
            '<button type="button" class="btn" data-act="move" data-id="' + U.esc(b.id) + '">Umbuchen</button>' +
            '<button type="button" class="btn danger" data-act="void" data-id="' + U.esc(b.id) + '">Storno</button>' +
            '<button type="button" class="btn primary pay" data-act="pay" data-id="' + U.esc(b.id) + '"' + (b.items.length ? "" : " disabled") + '>Zahlung ' + U.money(t.total) + '</button>' +
          '</div>' +
        '</aside>' +
      '</div>' +
    '</section>';
  }

  function kueche(state) {
    const station = state.ui.station || "kitchen";
    const tickets = [];
    S.openBills().forEach((b) => b.items.forEach((l) => {
      if (l.station === station && !l.servedAt) tickets.push({ b, l });
    }));
    return '<section class="view">' +
      '<div class="page-title"><h1>' + (station === "kitchen" ? "Küche" : "Theke") + '</h1><div class="chips">' +
        '<button type="button" class="chip ' + (station === "kitchen" ? "on" : "") + '" data-act="station" data-id="kitchen">Küche</button>' +
        '<button type="button" class="chip ' + (station === "bar" ? "on" : "") + '" data-act="station" data-id="bar">Theke</button>' +
      '</div></div>' +
      '<div class="ticket-grid">' + (tickets.length ? tickets.map((x) =>
        '<div class="ticket ' + (U.minutesSince(x.l.addedAt || x.b.openedAt) > 10 ? "late" : "") + '">' +
          '<div class="ticket-head"><strong>' + U.esc(x.b.tableName) + '</strong><span>#' + U.esc(x.b.number) + '</span></div>' +
          '<div class="ticket-body"><b>' + x.l.qty + '×</b> ' + U.esc(x.l.name) + (x.l.note ? '<em>' + U.esc(x.l.note) + '</em>' : '') + '</div>' +
          '<div class="ticket-foot"><span>' + U.duration(x.l.addedAt || x.b.openedAt) + '</span>' +
            '<button type="button" class="btn small" data-act="served" data-bill="' + U.esc(x.b.id) + '" data-line="' + U.esc(x.l.lineId) + '">Abgeholt</button></div>' +
        '</div>').join("") : empty("Nichts offen", "Aktuelle Positionen erscheinen hier.")) + '</div>' +
    '</section>';
  }

  function lager(state) {
    const low = state.inventory.filter((r) => C.stockState(r) !== "ok").length;
    return '<section class="view">' +
      '<div class="page-title"><h1>Lager</h1><span class="muted">' + low + ' knapp oder leer</span></div>' +
      '<div class="card"><table class="table"><thead><tr><th>Artikel</th><th class="num">Bestand</th><th class="num">Minimum</th><th>Status</th><th></th></tr></thead><tbody>' +
        state.menu.map((m) => {
          const r = state.inventory.find((x) => x.itemId === m.id) || { itemId: m.id, stock: 0, min: 0 };
          const st = C.stockState(r);
          return '<tr><td><strong>' + U.esc(m.name) + '</strong></td><td class="num">' + U.number(r.stock) + '</td><td class="num">' + U.number(r.min) + '</td>' +
            '<td><span class="badge ' + st + '">' + (st === "empty" ? "leer" : st === "low" ? "knapp" : "ok") + '</span></td>' +
            '<td class="tools"><button type="button" class="btn small" data-act="restock" data-id="' + U.esc(m.id) + '" data-amount="5">+5</button>' +
            '<button type="button" class="btn small" data-act="restock" data-id="' + U.esc(m.id) + '" data-amount="20">+20</button>' +
            '<button type="button" class="btn small" data-act="set-stock" data-id="' + U.esc(m.id) + '">setzen</button></td></tr>';
        }).join("") +
      '</tbody></table></div>' +
    '</section>';
  }

  function kunden(state) {
    const paid = C.paidBills(state.bills);
    return '<section class="view">' +
      '<div class="page-title"><h1>Kunden</h1><button type="button" class="btn primary" data-act="new-customer">Kunde anlegen</button></div>' +
      '<div class="card">' + (state.customers.length ?
        '<table class="table"><thead><tr><th>Name</th><th>Telefon</th><th class="num">Besuche</th><th class="num">Umsatz</th><th></th></tr></thead><tbody>' +
        state.customers.map((c) => {
          const list = paid.filter((b) => b.customerId === c.id);
          return '<tr><td><strong>' + U.esc(c.name) + '</strong><div class="muted small">' + U.esc(c.note || "") + '</div></td><td>' + U.esc(c.phone || "–") + '</td>' +
            '<td class="num">' + list.length + '</td><td class="num">' + U.money(list.reduce((s, b) => s + C.billTotals(b).net, 0)) + '</td>' +
            '<td class="tools"><button type="button" class="btn small primary" data-act="order-for-customer" data-id="' + U.esc(c.id) + '">Bestellen</button></td></tr>';
        }).join("") + '</tbody></table>' : empty("Noch keine Kunden", "Über „Kunde anlegen“ den ersten Eintrag erstellen.")) + '</div>' +
    '</section>';
  }

  function berichte(state) {
    const days = state.ui.range === "all" ? null : Number(state.ui.range || 7);
    const from = days ? new Date(Date.now() - days * 86400000).toISOString() : null;
    const bills = C.paidBills(state.bills).filter((b) => !from || (b.paidAt || "") >= from);
    const s = C.salesSummary(bills);
    const byDay = C.groupByDay(bills);
    const max = byDay.reduce((m, d) => Math.max(m, d.revenue), 0) || 1;
    const top = C.topItems(bills, 8);
    const users = C.byUser(bills);
    const range = state.ui.range || "7";
    return '<section class="view">' +
      '<div class="page-title"><h1>Berichte</h1><div class="chips">' +
        [["1", "Heute"], ["7", "7 Tage"], ["30", "30 Tage"], ["all", "Alles"]].map((r) =>
          '<button type="button" class="chip ' + (range === r[0] ? "on" : "") + '" data-act="range" data-id="' + r[0] + '">' + r[1] + '</button>').join("") +
      '</div></div>' +
      '<div class="kpis">' + kpi("Umsatz", U.money(s.revenue)) + kpi("Bons", String(s.count)) +
        kpi("Ø Bon", U.money(s.average)) + kpi("Trinkgeld", U.money(s.tips)) + '</div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-head"><h2>Umsatz pro Tag</h2></div><div class="chart">' +
          (byDay.length ? byDay.map((d) => '<div class="bar-col" title="' + U.esc(U.money(d.revenue)) + '">' +
            '<div class="bar" style="height:' + Math.max(3, Math.round(d.revenue / max * 100)) + '%"></div><span>' + U.fmtDay(d.day) + '</span></div>').join("") :
            '<p class="muted">Keine Daten im Zeitraum.</p>') +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Zahlungsarten</h2></div>' +
          (Object.keys(s.byMethod).length ? Object.keys(s.byMethod).map((m) => row(METHODS[m] || m, U.money(s.byMethod[m]))).join("") : '<p class="muted">–</p>') +
        '</div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-head"><h2>Top Artikel</h2></div><table class="table"><thead><tr><th>Artikel</th><th class="num">Menge</th><th class="num">Umsatz</th></tr></thead><tbody>' +
          (top.length ? top.map((t) => '<tr><td>' + U.esc(t.name) + '</td><td class="num">' + t.qty + '</td><td class="num">' + U.money(t.revenue) + '</td></tr>').join("") :
            '<tr><td colspan="3" class="muted">–</td></tr>') + '</tbody></table></div>' +
        '<div class="card"><div class="card-head"><h2>Bedienungen</h2></div>' +
          (users.length ? users.map((u) => row(u.name, U.money(u.revenue))).join("") : '<p class="muted">–</p>') + '</div>' +
      '</div>' +
    '</section>';
  }

  function schicht(state) {
    const shift = S.currentShift();
    if (!shift) {
      const history = state.shifts.filter((s) => s.closedAt).slice(-8).reverse();
      return '<section class="view"><div class="page-title"><h1>Schicht</h1></div>' +
        '<div class="card center"><p class="muted">Wechselgeld in die Kasse legen, dann die Schicht starten.</p>' +
          '<button type="button" class="btn primary" data-act="open-shift">Schicht starten</button></div>' +
        (history.length ? '<div class="card"><div class="card-head"><h2>Letzte Abschlüsse</h2></div><table class="table"><thead><tr><th>Von</th><th>Bis</th><th class="num">Bons</th><th class="num">Umsatz</th><th class="num">Differenz</th></tr></thead><tbody>' +
          history.map((s) => { const z = C.zReport(s, state.bills); return '<tr><td>' + U.fmtDateTime(s.openedAt) + '</td><td>' + U.fmtDateTime(s.closedAt) + '</td><td class="num">' + z.bills + '</td><td class="num">' + U.money(z.revenue) + '</td><td class="num">' + (z.difference == null ? "–" : U.money(z.difference)) + '</td></tr>'; }).join("") +
          '</tbody></table></div>' : "") + '</section>';
    }
    const z = S.zReport(shift);
    return '<section class="view"><div class="page-title"><h1>Schicht</h1><span class="muted">offen seit ' + U.fmtTime(shift.openedAt) + ' · ' + U.esc(shift.openedBy) + '</span></div>' +
      '<div class="kpis">' + kpi("Bons", String(z.bills)) + kpi("Umsatz", U.money(z.revenue)) + kpi("Bar", U.money(z.cash)) + kpi("Karte", U.money(z.card)) + '</div>' +
      '<div class="grid-2"><div class="card"><div class="card-head"><h2>Z-Bericht</h2><button type="button" class="btn small" data-act="print-z">Drucken</button></div>' +
        row("Wechselgeld", U.money(z.float)) + row("Barumsatz", U.money(z.cash)) + row("Kartenumsatz", U.money(z.card)) +
        row("Trinkgeld", U.money(z.tips)) + row("Rabatte", U.money(z.discounts)) + row("Soll-Bestand", U.money(z.expectedCash), "total") +
        row("Gezählt", z.counted == null ? "–" : U.money(z.counted)) + row("Differenz", z.difference == null ? "–" : U.money(z.difference), z.difference ? "warn" : "") +
      '</div><div class="card"><div class="card-head"><h2>Kassensturz</h2></div>' +
        '<label class="field"><span>Gezähltes Bargeld</span><input id="countedCash" type="number" step="0.01" min="0" value="' + (shift.countedCash == null ? "" : shift.countedCash) + '"></label>' +
        '<button type="button" class="btn" data-act="save-count">Zählen speichern</button> ' +
        '<button type="button" class="btn danger" data-act="close-shift">Schicht abschließen</button>' +
      '</div></div></section>';
  }

  function einstellungen(state) {
    return '<section class="view"><div class="page-title"><h1>Einstellungen</h1><span class="muted">lokal auf diesem Gerät</span></div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-head"><h2>Benutzer</h2><button type="button" class="btn small primary" data-act="new-user">Neu</button></div>' +
          '<table class="table"><thead><tr><th>Name</th><th>Rolle</th><th></th></tr></thead><tbody>' +
          state.users.map((u) => '<tr><td><strong>' + U.esc(u.name) + '</strong></td><td>' + U.esc(u.role) + '</td><td class="tools">' +
            '<button type="button" class="btn small" data-act="set-pin" data-id="' + U.esc(u.id) + '">PIN ändern</button></td></tr>').join("") +
          '</tbody></table></div>' +
        '<div class="card"><div class="card-head"><h2>Tische</h2><button type="button" class="btn small primary" data-act="new-table">Neu</button></div>' +
          '<table class="table"><thead><tr><th>Name</th><th>Bereich</th><th class="num">Plätze</th><th></th></tr></thead><tbody>' +
          state.tables.map((t) => '<tr><td>' + U.esc(t.name) + '</td><td>' + U.esc(t.zone) + '</td><td class="num">' + t.seats + '</td><td class="tools">' +
            '<button type="button" class="btn small danger" data-act="remove-table" data-id="' + U.esc(t.id) + '">löschen</button></td></tr>').join("") +
          '</tbody></table></div>' +
      '</div>' +
      '<div class="card"><div class="card-head"><h2>Daten</h2></div><div class="row-actions">' +
        '<button type="button" class="btn" data-act="export">Sicherung herunterladen</button>' +
        '<button type="button" class="btn" data-act="import">Sicherung laden</button>' +
        '<button type="button" class="btn danger" data-act="reset">Demodaten zurücksetzen</button>' +
      '</div><p class="muted small">Alle Daten liegen im Browser-Speicher dieses Geräts. Keine Cloud, kein Versand, keine echten Zahlungen.</p></div>' +
    '</section>';
  }

  function bon(state, bill) {
    const t = C.billTotals(bill);
    const lines = bill.items.map((l) => '<tr><td>' + l.qty + '× ' + U.esc(l.name) + (l.note ? ' (' + U.esc(l.note) + ')' : '') + '</td><td>' + U.money(C.lineTotal(l)) + '</td></tr>').join("");
    return '<div class="receipt"><div class="r-head"><strong>' + U.esc(state.settings.venue) + '</strong><br>' + U.esc(state.settings.address) +
      '<br>Bon #' + U.esc(bill.number) + '<br>' + U.fmtDateTime(bill.paidAt || bill.openedAt) + '</div><hr>' +
      '<div>Tisch: ' + U.esc(bill.tableName) + '<br>Bedienung: ' + U.esc(bill.waiter) + '</div><hr>' +
      '<table>' + lines + '</table><hr>' +
      '<table>' + row("Zwischensumme", U.money(t.subtotal)) +
        (t.discount ? row("Rabatt", "−" + U.money(t.discount)) : "") +
        (t.tip ? row("Trinkgeld", U.money(t.tip)) : "") +
        '<tr class="r-total"><td>GESAMT</td><td>' + U.money(t.total) + '</td></tr></table><hr>' +
      (bill.payments || []).map((p) => '<div>' + U.esc(METHODS[p.method] || p.method) + ': ' + U.money(p.amount) + '</div>').join("") +
      '<div class="r-foot">Vielen Dank!</div></div>';
  }

  function zBon(state, shift) {
    const z = C.zReport(shift, state.bills);
    return '<div class="receipt"><div class="r-head"><strong>' + U.esc(state.settings.venue) + '</strong><br>Z-Bericht<br>' +
      U.fmtDateTime(z.openedAt) + ' – ' + U.fmtDateTime(z.closedAt) + '</div><hr>' +
      row("Bons", String(z.bills)) + row("Umsatz", U.money(z.revenue)) + row("Bar", U.money(z.cash)) +
      row("Karte", U.money(z.card)) + row("Wechselgeld", U.money(z.float)) + row("Soll-Bestand", U.money(z.expectedCash)) +
      row("Gezählt", z.counted == null ? "–" : U.money(z.counted)) + row("Differenz", z.difference == null ? "–" : U.money(z.difference)) +
      '<div class="r-foot">Kassenabschluss</div></div>';
  }

  root.Views = { dashboard, tische, karte, order, kueche, lager, kunden, berichte, schicht, einstellungen, bon, zBon, METHODS };
})(window);
