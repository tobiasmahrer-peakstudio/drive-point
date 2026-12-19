// GET /api/refresher/slots  ->  freie Plaetze pro Termin
import { json, todayCH, formatDate, COURSE, expirePending } from "../../_lib/refresher.js";

// Antwort 20 Sekunden zwischenspeichern: schuetzt die Datenbank bei vielen Aufrufen
export async function onRequestGet({ env, request, waitUntil }) {
  if (!env.DB) return json({ error: "not_configured" }, 503);
  const key = new Request(new URL("/api/refresher/slots", request.url));
  const hit = await caches.default.match(key);
  if (hit) return hit;
  await expirePending(env);
  const { results } = await env.DB
    .prepare("SELECT id, date, capacity, booked FROM refresher_dates WHERE date > ? ORDER BY date")
    .bind(todayCH())
    .all();
  const res = json({
    time: COURSE.time,
    maxPersons: COURSE.maxPersons,
    dates: results.map((d) => ({
      id: d.id,
      date: d.date,
      label: formatDate(d.date),
      capacity: d.capacity,
      left: Math.max(0, d.capacity - d.booked),
    })),
  });
  res.headers.set("Cache-Control", "public, max-age=20");
  waitUntil?.(caches.default.put(key, res.clone()));
  return res;
}
