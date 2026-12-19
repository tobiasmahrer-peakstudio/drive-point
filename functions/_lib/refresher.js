// Gemeinsame Helfer fuer die Refresher-Buchung

export const COURSE = {
  title: "Nothilfe-Refresher",
  time: "08:00 – 12:00 Uhr",
  price: "CHF 100.– pro Person",
  place: "Fahrschulcenter Möhlin, Bachstrasse 15, 4313 Möhlin",
  maxPersons: 5,
};

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Heutiges Datum in der Schweiz (YYYY-MM-DD)
export const todayCH = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(new Date());

export const formatDate = (iso) =>
  new Intl.DateTimeFormat("de-CH", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .format(new Date(iso + "T12:00:00Z"));

export const randomToken = (bytes = 18) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");

// Vergleich in konstanter Zeit
export const safeEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
};

export const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120;
export const isPhone = (v) => /^[+0-9 ()\/.-]{7,25}$/.test(v) && (v.match(/\d/g) || []).length >= 7;

// Unbestaetigte Anfragen laufen nach PENDING_EXPIRY_DAYS Tagen ab und geben ihre Plaetze frei.
// Standard: aus (0). Erst einschalten, wenn Simon die Frist festgelegt hat (Variable PENDING_EXPIRY_DAYS).
export async function expirePending(env) {
  const days = Number.parseInt(env.PENDING_EXPIRY_DAYS, 10);
  if (!env.DB || !Number.isInteger(days) || days < 1) return;
  try {
    const { results } = await env.DB
      .prepare("SELECT id, date_id, persons FROM refresher_bookings WHERE status = 'pending' AND created_at < datetime('now', ?) LIMIT 50")
      .bind(`-${days} days`).all();
    for (const b of results) {
      const r = await env.DB
        .prepare("UPDATE refresher_bookings SET status = 'expired', decided_at = datetime('now') WHERE id = ? AND status = 'pending'")
        .bind(b.id).run();
      if (r.meta.changes)
        await env.DB.prepare("UPDATE refresher_dates SET booked = MAX(0, booked - ?) WHERE id = ?").bind(b.persons, b.date_id).run();
    }
  } catch (e) { console.error("expire failed", e); }
}
