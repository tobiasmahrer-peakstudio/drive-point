// POST /api/refresher/book  ->  Platz reservieren (atomar), Mails an Simon und die Person
import { COURSE, json, todayCH, randomToken, clean, isEmail, isPhone } from "../../_lib/refresher.js";
import { expirePending } from "../../_lib/refresher.js";
import { mailNewBooking } from "../../_lib/mail.js";

const MAX_PER_HOUR = 3; // Buchungen pro Absender und Stunde
const MAX_BODY = 4096; // Zeichen pro Anfrage

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Cloudflare Turnstile: Token serverseitig pruefen.
// Fail closed: ohne TURNSTILE_SECRET wird NICHT durchgelassen. Nur lokal darf TURNSTILE_SKIP=1 die Pruefung ueberspringen
// (diese Variable nie in Cloudflare setzen).
async function turnstileOk(env, token, ip) {
  if (!env.TURNSTILE_SECRET) {
    if (env.TURNSTILE_SKIP === "1") return true;
    console.error("TURNSTILE_SECRET fehlt, Buchung blockiert");
    return false;
  }
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  try {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET);
    form.append("response", token);
    if (ip) form.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const j = await r.json();
    return j.success === true;
  } catch (e) {
    console.error("turnstile failed", e);
    return false;
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: "not_configured" }, 503);

  // Nur Anfragen von unserer eigenen Seite (Schutz gegen fremde Seiten)
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "forbidden" }, 403);
  if (request.headers.get("Sec-Fetch-Site") === "cross-site") return json({ error: "forbidden" }, 403);
  if (!(request.headers.get("Content-Type") || "").includes("application/json")) return json({ error: "bad_request" }, 400);

  // Anfrage maximal 4 KB gross
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("shape");
  } catch { return json({ error: "bad_request" }, 400); }

  // Spam-Falle: Feld bleibt fuer Menschen leer
  if (body.website) return json({ ok: true, left: 0 });

  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!(await turnstileOk(env, body.turnstile, ip)))
    return json({ error: "captcha", message: "Die Sicherheitsprüfung hat nicht geklappt. Lade die Seite bitte neu und versuch es nochmals." }, 400);

  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const phone = clean(body.phone, 25);
  const dateId = clean(body.dateId, 30);
  const persons = Number.parseInt(body.persons, 10);

  if (name.length < 3 || !name.includes(" ")) return json({ error: "name", message: "Bitte Vor- und Nachname angeben." }, 422);
  if (!isEmail(email)) return json({ error: "email", message: "Bitte eine gültige E-Mail-Adresse angeben." }, 422);
  if (!isPhone(phone)) return json({ error: "phone", message: "Bitte eine gültige Telefonnummer angeben." }, 422);
  if (!Number.isInteger(persons) || persons < 1 || persons > COURSE.maxPersons)
    return json({ error: "persons", message: `Online sind 1 bis ${COURSE.maxPersons} Personen möglich. Für Gruppen schreib uns kurz.` }, 422);
  if (!body.consent) return json({ error: "consent", message: "Bitte bestätige die Hinweise." }, 422);

  await expirePending(env);
  const date = await env.DB.prepare("SELECT id, date, capacity, booked FROM refresher_dates WHERE id = ?").bind(dateId).first();
  if (!date || date.date <= todayCH()) return json({ error: "date", message: "Dieser Termin ist nicht mehr buchbar." }, 409);

  // Doppelte Anfrage derselben Person fuer denselben Termin verhindern
  const dup = await env.DB
    .prepare("SELECT 1 FROM refresher_bookings WHERE date_id = ? AND email = ? AND status != 'declined'")
    .bind(dateId, email).first();
  if (dup) return json({ error: "duplicate", message: "Mit dieser E-Mail-Adresse gibt es schon eine Anfrage für diesen Termin." }, 409);

  // Pro Absender nur wenige Buchungen pro Stunde (IP wird nur als Hash gespeichert)
  let ipHash = "";
  try {
    ipHash = ip ? await sha256(ip + ":" + (env.RATE_SALT || "dp")) : "";
    if (ipHash) {
      const c = await env.DB
        .prepare("SELECT COUNT(*) AS n FROM refresher_attempts WHERE ip_hash = ? AND created_at > datetime('now','-1 hour')")
        .bind(ipHash).first();
      if ((c?.n ?? 0) >= MAX_PER_HOUR)
        return json({ error: "rate", message: "Das waren gerade viele Anfragen. Versuch es in einer Stunde nochmals oder schreib uns auf WhatsApp." }, 429);
    }
  } catch (e) { console.error("rate check failed", e); }

  // Platz atomar abziehen: gelingt nur, solange genug frei ist
  const upd = await env.DB
    .prepare("UPDATE refresher_dates SET booked = booked + ?1 WHERE id = ?2 AND booked + ?1 <= capacity")
    .bind(persons, dateId).run();
  if (!upd.meta.changes) {
    const now = await env.DB.prepare("SELECT capacity - booked AS left FROM refresher_dates WHERE id = ?").bind(dateId).first();
    return json({ error: "full", left: Math.max(0, now?.left ?? 0), message: "Dafür sind nicht mehr genug Plätze frei." }, 409);
  }

  const booking = { id: randomToken(8), token: randomToken(18), name, email, phone, persons };
  try {
    await env.DB
      .prepare("INSERT INTO refresher_bookings (id, date_id, name, email, phone, persons, token) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(booking.id, dateId, name, email, phone, persons, booking.token).run();
  } catch (e) {
    await env.DB.prepare("UPDATE refresher_dates SET booked = booked - ? WHERE id = ?").bind(persons, dateId).run();
    console.error("insert failed", e);
    return json({ error: "server", message: "Das hat leider nicht geklappt. Schreib uns bitte auf WhatsApp." }, 500);
  }

  if (ipHash) {
    waitUntil?.(
      env.DB.batch([
        env.DB.prepare("INSERT INTO refresher_attempts (ip_hash) VALUES (?)").bind(ipHash),
        env.DB.prepare("DELETE FROM refresher_attempts WHERE created_at < datetime('now','-1 day')"),
      ]).catch((e) => console.error("attempt log failed", e))
    );
  }

  const left = date.capacity - date.booked - persons;
  waitUntil?.(mailNewBooking(env, booking, date.date, left).catch((e) => console.error("mail failed", e)));
  waitUntil?.(caches.default.delete(new Request(new URL("/api/refresher/slots", request.url))).catch(() => {}));
  return json({ ok: true, left });
}
