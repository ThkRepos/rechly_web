import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/**
 * Invoice preview card for chat apps that support MCP Apps (Claude,
 * ChatGPT): a small self-contained HTML view shown next to invoice tool
 * results. Clients without UI support keep getting the plain text result.
 *
 * The view talks to the host with the MCP Apps postMessage JSON-RPC
 * protocol, written by hand so there is no bundle or external script.
 * Everything from tool results is untrusted text and is only ever set via
 * textContent, never as HTML.
 */

export const INVOICE_CARD_URI = "ui://rechly/invoice-card.html";
export const MCP_APP_MIME_TYPE = "text/html;profile=mcp-app";

/** Tool `_meta` that links a tool to the card (standard key plus the older aliases hosts still read). */
export const INVOICE_CARD_META = {
    ui: { resourceUri: INVOICE_CARD_URI },
    "ui/resourceUri": INVOICE_CARD_URI,
    "openai/outputTemplate": INVOICE_CARD_URI,
} as const;

export const INVOICE_CARD_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rechly Rechnung</title>
<style>
  :root { color-scheme: light dark; --fg:#0f1b2d; --muted:#5b6b82; --line:#e3e8ef; --bg:#ffffff; --soft:#f4f6fa; --accent:#2557d6; }
  :root[data-theme="dark"] { --fg:#e8edf5; --muted:#9aa8bc; --line:#2a3445; --bg:#141b26; --soft:#1b2433; --accent:#7aa2ff; }
  * { box-sizing: border-box; }
  body { margin:0; font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color:var(--fg); background:var(--bg); }
  .card { padding:16px; }
  .head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
  .kind { font-size:12px; color:var(--muted); text-transform:uppercase; letter-spacing:.06em; }
  .number { font-size:18px; font-weight:650; }
  .pill { font-size:12px; padding:2px 10px; border-radius:999px; background:var(--soft); border:1px solid var(--line); white-space:nowrap; }
  .pill.paid { color:#1a7f4b; } .pill.sent { color:#b26a00; } .pill.cancelled { color:#b3261e; }
  .meta { color:var(--muted); margin-top:4px; font-size:13px; }
  table { width:100%; border-collapse:collapse; margin-top:12px; font-size:13px; }
  td { padding:6px 0; border-top:1px solid var(--line); vertical-align:top; }
  td.num { text-align:right; white-space:nowrap; padding-left:12px; }
  .sub { color:var(--muted); font-size:12px; }
  .totals { margin-top:8px; border-top:1px solid var(--line); padding-top:8px; }
  .totals div { display:flex; justify-content:space-between; font-size:13px; color:var(--muted); }
  .totals .gross { color:var(--fg); font-weight:650; font-size:15px; margin-top:2px; }
  .actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:14px; }
  button { font:inherit; font-size:13px; padding:7px 12px; border-radius:8px; border:1px solid var(--line); background:var(--soft); color:var(--fg); cursor:pointer; }
  button.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
  button:disabled { opacity:.6; cursor:default; }
  .note { margin-top:10px; font-size:12px; color:var(--muted); }
  .hidden { display:none; }
</style>
</head>
<body>
<div class="card" id="card">
  <div class="meta" id="loading">Rechnung wird geladen …</div>
  <div id="content" class="hidden">
    <div class="head">
      <div><div class="kind" id="kind">Rechnung</div><div class="number" id="number"></div></div>
      <span class="pill" id="status"></span>
    </div>
    <div class="meta" id="client"></div>
    <div class="meta" id="dates"></div>
    <table><tbody id="lines"></tbody></table>
    <div class="totals">
      <div><span>Netto</span><span id="net"></span></div>
      <div><span>Umsatzsteuer</span><span id="vat"></span></div>
      <div class="gross"><span>Gesamt</span><span id="gross"></span></div>
    </div>
    <div class="actions">
      <button class="primary" id="pdf" type="button">PDF öffnen</button>
      <button id="open" type="button">In Rechly öffnen</button>
      <button id="save" type="button" class="hidden">Testdaten als Konto sichern</button>
    </div>
    <div class="note" id="note"></div>
  </div>
</div>
<script>
(function () {
  "use strict";
  var nextId = 1;
  var pending = {};
  var current = null;
  var guestChecked = false;
  var STATUS = { draft: "Entwurf", sent: "Versendet", paid: "Bezahlt", cancelled: "Storniert" };
  var eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

  function $(id) { return document.getElementById(id); }
  function text(id, value) { $(id).textContent = value == null ? "" : String(value); }
  function money(value) { var n = Number(value); return isFinite(n) ? eur.format(n) : ""; }
  function date(value) {
    if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}/.test(value)) return "";
    return value.slice(8, 10) + "." + value.slice(5, 7) + "." + value.slice(0, 4);
  }

  function send(message) { window.parent.postMessage(message, "*"); }
  function request(method, params) {
    var id = nextId++;
    send({ jsonrpc: "2.0", id: id, method: method, params: params || {} });
    return new Promise(function (resolve, reject) {
      pending[id] = { resolve: resolve, reject: reject };
      setTimeout(function () { if (pending[id]) { delete pending[id]; reject(new Error("timeout")); } }, 20000);
    });
  }
  function notify(method, params) { send({ jsonrpc: "2.0", method: method, params: params || {} }); }

  function parseResult(result) {
    if (!result) return null;
    if (result.structuredContent && typeof result.structuredContent === "object") return result.structuredContent;
    var content = Array.isArray(result.content) ? result.content : [];
    for (var i = 0; i < content.length; i++) {
      if (content[i] && content[i].type === "text") {
        try { return JSON.parse(content[i].text); } catch (e) { return null; }
      }
    }
    return null;
  }
  function callTool(name, args) {
    return request("tools/call", { name: name, arguments: args || {} }).then(function (result) {
      if (result && result.isError) throw new Error("tool error");
      return parseResult(result);
    });
  }

  function resize() {
    var el = document.documentElement;
    notify("ui/notifications/size-changed", { width: el.scrollWidth, height: el.scrollHeight });
  }

  function showMessage(message) {
    $("loading").classList.remove("hidden");
    text("loading", message);
    $("content").classList.add("hidden");
    resize();
  }

  function render(inv) {
    current = inv;
    // A preview was calculated without an account: nothing to open, no PDF yet.
    var preview = inv.preview === true;
    var number = String(inv.invoice_number || "");
    text("kind", preview ? "Vorschau" : /^GS-/.test(number) ? "Gutschrift" : /^KR-/.test(number) ? "Rechnungskorrektur" : "Rechnung");
    text("number", preview ? "Noch keine Rechnung" : number);
    var status = String(inv.status || "draft");
    text("status", preview ? "Nicht gespeichert" : STATUS[status] || status);
    $("status").className = "pill " + (!preview && STATUS[status] ? status : "");
    text("client", inv.client || "");
    var dates = [];
    if (inv.issue_date) dates.push("Datum " + date(inv.issue_date));
    if (inv.due_date) dates.push("fällig " + date(inv.due_date));
    text("dates", dates.join(" · "));

    var body = $("lines");
    while (body.firstChild) body.removeChild(body.firstChild);
    var items = Array.isArray(inv.items) ? inv.items : [];
    items.forEach(function (item) {
      var tr = document.createElement("tr");
      var left = document.createElement("td");
      var desc = document.createElement("div");
      desc.textContent = String(item.description || "");
      var sub = document.createElement("div");
      sub.className = "sub";
      sub.textContent = String(item.quantity) + " " + String(item.unit || "") + " × " + money(item.price) + " netto · " + String(item.tax_rate_percent) + " % USt";
      left.appendChild(desc);
      left.appendChild(sub);
      var right = document.createElement("td");
      right.className = "num";
      right.textContent = money(item.total);
      tr.appendChild(left);
      tr.appendChild(right);
      body.appendChild(tr);
    });
    text("net", money(inv.subtotal));
    text("vat", money(inv.total_vat));
    text("gross", money(inv.total_gross));
    $("pdf").classList.toggle("hidden", preview);
    $("open").classList.toggle("hidden", preview || typeof inv.url !== "string");
    if (preview) {
      $("save").classList.add("hidden");
      text("note", "Vorschau ohne Konto. Zum Speichern und für das PDF Rechly im Chat verbinden.");
    } else if (!guestChecked) {
      // Only for saved invoices: asking for the account on a preview would start a sign-in nobody asked for.
      guestChecked = true;
      text("note", "");
      checkGuest();
    }
    $("loading").classList.add("hidden");
    $("content").classList.remove("hidden");
    resize();
  }

  function loadInvoice(id) {
    showMessage("Rechnung wird geladen …");
    callTool("get_invoice", { invoice_id: id }).then(function (inv) {
      if (inv && Array.isArray(inv.items)) render(inv); else showMessage("Rechnung nicht gefunden.");
    }).catch(function () { showMessage("Rechnung konnte nicht geladen werden."); });
  }

  function handleToolResult(result) {
    var data = parseResult(result);
    if (!data) { showMessage(""); return; }
    // A question for the user: nothing was saved, so there is no invoice to show.
    if (data.status === "needs_input") { showMessage("Es fehlen noch Angaben. Es wurde nichts gespeichert."); return; }
    if (Array.isArray(data.items) && (data.invoice_number || data.preview === true)) { render(data); return; }
    var id = data.invoice_id || data.invoiceId || data.id;
    if (typeof id === "string" && id) loadInvoice(id); else showMessage("");
  }

  function checkGuest() {
    callTool("whoami", {}).then(function (me) {
      if (me && me.is_guest) {
        $("open").classList.add("hidden");
        $("save").classList.remove("hidden");
        text("note", "Testkonto: Die Daten werden gelöscht, wenn sie nicht als Konto gesichert werden.");
        resize();
      }
    }).catch(function () {});
  }

  function openLink(url) { return request("ui/open-link", { url: url }).catch(function () {}); }

  $("pdf").addEventListener("click", function () {
    if (!current) return;
    var button = $("pdf");
    button.disabled = true;
    text("note", "PDF wird erstellt …");
    callTool("get_invoice_pdf", { invoice_id: current.id }).then(function (res) {
      if (res && typeof res.download_url === "string") { text("note", ""); return openLink(res.download_url); }
      text("note", "Das PDF steht im Chat zum Download bereit.");
    }).catch(function () {
      text("note", "PDF konnte nicht erstellt werden. Fehlende Angaben nennt der Chat.");
    }).then(function () { button.disabled = false; resize(); });
  });
  $("open").addEventListener("click", function () { if (current && current.url) openLink(current.url); });
  $("save").addEventListener("click", function () {
    callTool("get_signup_link", {}).then(function (res) {
      if (res && typeof res.signup_url === "string") openLink(res.signup_url);
    }).catch(function () {});
  });

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var msg = event.data;
    if (!msg || msg.jsonrpc !== "2.0") return;
    if (msg.id != null && pending[msg.id] && (msg.result !== undefined || msg.error !== undefined)) {
      var handler = pending[msg.id];
      delete pending[msg.id];
      if (msg.error) handler.reject(msg.error); else handler.resolve(msg.result);
      return;
    }
    if (msg.method === "ui/notifications/tool-result") handleToolResult(msg.params);
    if (msg.method === "ui/notifications/host-context-changed" && msg.params && msg.params.theme) {
      document.documentElement.setAttribute("data-theme", msg.params.theme);
    }
  });

  request("ui/initialize", {
    appInfo: { name: "rechly-invoice-card", version: "1.0.0" },
    appCapabilities: {},
    protocolVersion: "2026-01-26"
  }).then(function (init) {
    var theme = init && init.hostContext && init.hostContext.theme;
    if (theme) document.documentElement.setAttribute("data-theme", theme);
    notify("ui/notifications/initialized", {});
    resize();
  }).catch(function () { showMessage(""); });
})();
</script>
</body>
</html>
`;

export function registerInvoiceCard(server: McpServer): void {
    server.registerResource(
        "invoice-card",
        INVOICE_CARD_URI,
        {
            title: "Rechly invoice card",
            description: "Preview of a Rechly invoice with PDF and open-in-Rechly buttons.",
            mimeType: MCP_APP_MIME_TYPE,
            _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } },
        },
        async () => ({
            contents: [{
                uri: INVOICE_CARD_URI,
                mimeType: MCP_APP_MIME_TYPE,
                text: INVOICE_CARD_HTML,
                _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } },
            }],
        }),
    );
}
