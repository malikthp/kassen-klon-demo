/* Kleine UI-Helfer, kein Framework. */
(function (root) {
  "use strict";

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function money(v) {
    const n = Number(v) || 0;
    return n.toFixed(2).replace(".", ",") + " " + ((root.Store && root.Store.state && root.Store.state.settings.currency) || "€");
  }
  function number(v) { return String(Number(v) || 0).replace(".", ","); }
  function two(n) { return String(n).padStart(2, "0"); }
  function fmtTime(iso) {
    if (!iso) return "–";
    const d = new Date(iso);
    return two(d.getHours()) + ":" + two(d.getMinutes());
  }
  function fmtDateTime(iso) {
    if (!iso) return "–";
    const d = new Date(iso);
    return two(d.getDate()) + "." + two(d.getMonth() + 1) + "." + d.getFullYear() + " " + two(d.getHours()) + ":" + two(d.getMinutes());
  }
  function fmtDay(iso) {
    if (!iso) return "–";
    const d = new Date(iso);
    return two(d.getDate()) + "." + two(d.getMonth() + 1) + ".";
  }
  function minutesSince(iso) {
    if (!iso) return 0;
    return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  }
  function duration(iso) {
    const m = minutesSince(iso);
    if (m < 60) return m + " Min";
    return Math.floor(m / 60) + " Std" + (m % 60 ? " " + (m % 60) : "");
  }
  function $(s, scope) { return (scope || document).querySelector(s); }
  function $$(s, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(s)); }

  let toastTimer = null;
  function toast(msg, kind) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.className = "toast show " + (kind || "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = "toast"; }, 2600);
  }

  function modal(options) {
    const rootEl = document.getElementById("modalRoot");
    if (!rootEl) return null;
    const o = options || {};
    rootEl.innerHTML =
      '<div class="backdrop" data-close="1">' +
        '<div class="dialog ' + esc(o.size || "") + '" role="dialog" aria-modal="true">' +
          '<div class="dialog-head"><strong>' + esc(o.title || "") + '</strong>' +
          '<button type="button" class="icon-btn" data-close="1" aria-label="Schließen">×</button></div>' +
          '<div class="dialog-body">' + (o.body || "") + '</div>' +
          (o.actions ? '<div class="dialog-actions">' + o.actions + '</div>' : "") +
        '</div>' +
      '</div>';
    rootEl.querySelectorAll("[data-close]").forEach((el) => {
      el.addEventListener("click", (ev) => { if (ev.target === el) closeModal(); });
    });
    const first = rootEl.querySelector("input, select, button.primary");
    if (first && !o.noFocus) setTimeout(() => first.focus(), 30);
    return rootEl.firstElementChild;
  }

  function closeModal() {
    const rootEl = document.getElementById("modalRoot");
    if (rootEl) rootEl.innerHTML = "";
  }

  function confirmDialog(message, options) {
    const o = options || {};
    return new Promise((resolve) => {
      modal({
        title: o.title || "Bitte bestätigen",
        body: '<p class="dialog-text">' + esc(message) + '</p>',
        actions: '<button type="button" class="btn" data-answer="no">' + esc(o.cancel || "Abbrechen") + '</button>' +
          '<button type="button" class="btn ' + (o.danger ? "danger" : "primary") + '" data-answer="yes">' + esc(o.ok || "Ja") + '</button>'
      });
      $$("#modalRoot [data-answer]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const yes = btn.getAttribute("data-answer") === "yes";
          closeModal();
          resolve(yes);
        });
      });
    });
  }

  function inputDialog(options) {
    const o = options || {};
    return new Promise((resolve) => {
      modal({
        title: o.title || "Eingabe",
        body: '<label class="field"><span>' + esc(o.label || "Wert") + '</span>' +
          '<input id="dlgInput" type="' + esc(o.type || "text") + '" value="' + esc(o.value || "") + '"' +
          (o.inputmode ? ' inputmode="' + esc(o.inputmode) + '"' : "") + '></label>',
        actions: '<button type="button" class="btn" data-answer="no">Abbrechen</button>' +
          '<button type="button" class="btn primary" data-answer="yes">' + esc(o.ok || "Übernehmen") + '</button>'
      });
      const input = document.getElementById("dlgInput");
      function done(v) { closeModal(); resolve(v); }
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) done(input.value);
      });
      $('[data-answer="no"]', document.getElementById("modalRoot")).addEventListener("click", () => done(null));
      $('[data-answer="yes"]', document.getElementById("modalRoot")).addEventListener("click", () => done(input.value));
    });
  }

  root.UI = { esc, money, number, fmtTime, fmtDateTime, fmtDay, duration, minutesSince, $, $$, toast, modal, closeModal, confirmDialog, inputDialog };
})(window);
