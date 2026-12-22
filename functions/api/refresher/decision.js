// Simon bestaetigt oder lehnt ab. Der Link im Mail zeigt nur eine Seite mit Button (GET aendert nichts,
// damit Mail-Scanner nichts ausloesen). Erst der Klick auf den Button (POST) entscheidet.
import { html, esc, formatDate, safeEqual } from "../../_lib/refresher.js";
import { mailDecision } from "../../_lib/mail.js";

const page = (title, inner) => html(`<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>@font-face{font-family:Archivo;src:url(/assets/fonts/archivo-latin-var.woff2) format("woff2");font-weight:500 800;font-stretch:100% 125%;font-display:swap}
@font-face{font-family:"IBM Plex Sans";src:url(/assets/fonts/ibm-plex-sans-latin-var.woff2) format("woff2");font-weight:400 600;font-display:swap}
*{box-sizing:border-box}body{margin:0;background:linear-gradient(160deg,#0d3474,#0b2a5e);color:#0c2348;font:17px/1.55 "IBM Plex Sans",system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px}
main{max-width:460px;width:100%;background:#fff;padding:28px 26px 30px;border-radius:16px;box-shadow:0 18px 50px rgba(3,14,36,.35)}
.logo{display:block;width:170px;height:auto;margin:0 0 26px}h1{font:800 1.6rem/1.15 Archivo,system-ui,sans-serif;font-stretch:118%;margin:0 0 16px}
p{margin:0 0 12px;color:#4d5b75;overflow-wrap:anywhere}b{color:#0c2348}.info{background:#eef4fc;border-radius:12px;padding:14px 16px}.klein{margin:16px 0 0;font-size:.9rem}
button{font:inherit;font-weight:600;width:100%;background:#ff8a1f;color:#0c2348;border:0;border-radius:12px;padding:15px 26px;cursor:pointer;margin-top:10px}
button.no{background:#fff;box-shadow:inset 0 0 0 2px #0c2348}button:focus-visible{outline:3px solid #0d3474;outline-offset:3px}</style></head><body><main><img class="logo" src="/assets/img/logo-drive-point.png" alt="Drive Point" width="300" height="49">${inner}</main></body></html>`);

async function load(env, id, token) {
  const b = await env.DB
    .prepare(`SELECT b.*, d.date AS date FROM refresher_bookings b JOIN refresher_dates d ON d.id = b.date_id WHERE b.id = ?`)
    .bind(id).first();
  return b && safeEqual(b.token, token) ? b : null;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return page("Fehler", "<h1>Nicht eingerichtet</h1>");
  const u = new URL(request.url);
  const action = u.searchParams.get("a") === "decline" ? "decline" : "confirm";
  const b = await load(env, u.searchParams.get("id") || "", u.searchParams.get("t") || "");
  if (!b) return page("Link ungültig", "<h1>Link ungültig</h1><p>Diese Anfrage wurde nicht gefunden.</p>");
  if (b.status !== "pending")
    return page("Schon erledigt", `<h1>Schon erledigt</h1><p>Die Anfrage von <b>${esc(b.name)}</b> ist bereits <b>${b.status === "confirmed" ? "bestätigt" : b.status === "expired" ? "abgelaufen" : "abgelehnt"}</b>.</p>`);
  const label = action === "confirm" ? "Platz bestätigen" : "Anfrage ablehnen";
  return page(label, `<h1>${label}</h1>
    <p class="info"><b>${esc(b.name)}</b>, ${esc(b.persons)} Person(en)<br>${esc(formatDate(b.date))}</p>
    <p>${esc(b.email)}<br>${esc(b.phone)}</p>
    <form method="post"><input type="hidden" name="id" value="${esc(b.id)}"><input type="hidden" name="t" value="${esc(b.token)}"><input type="hidden" name="a" value="${action}">
    <button class="${action === "decline" ? "no" : ""}" type="submit">${label}</button></form>
    <p class="klein">${action === "confirm" ? "Die Person bekommt eine Bestätigung per E-Mail." : "Der Platz wird wieder frei und die Person wird informiert."}</p>`);
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return page("Fehler", "<h1>Nicht eingerichtet</h1>");
  const f = await request.formData();
  const action = f.get("a") === "decline" ? "decline" : "confirm";
  const b = await load(env, String(f.get("id") || ""), String(f.get("t") || ""));
  if (!b) return page("Link ungültig", "<h1>Link ungültig</h1>");

  // Nur eine Entscheidung moeglich: der Status wird atomar von 'pending' geaendert
  const upd = await env.DB
    .prepare("UPDATE refresher_bookings SET status = ?, decided_at = datetime('now') WHERE id = ? AND status = 'pending'")
    .bind(action === "confirm" ? "confirmed" : "declined", b.id).run();
  if (!upd.meta.changes) return page("Schon erledigt", "<h1>Schon erledigt</h1><p>Diese Anfrage wurde bereits entschieden.</p>");

  if (action === "decline")
    await env.DB.prepare("UPDATE refresher_dates SET booked = MAX(0, booked - ?) WHERE id = ?").bind(b.persons, b.date_id).run();

  waitUntil?.(mailDecision(env, b, b.date, action === "confirm").catch((e) => console.error("mail failed", e)));
  return page(action === "confirm" ? "Bestätigt" : "Abgelehnt",
    action === "confirm"
      ? `<h1>Bestätigt</h1><p><b>${esc(b.name)}</b> bekommt jetzt die Bestätigung per E-Mail.</p>`
      : `<h1>Abgelehnt</h1><p>Der Platz ist wieder frei. <b>${esc(b.name)}</b> wird informiert.</p>`);
}
