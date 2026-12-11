// GET /api/refresher/slots  ->  freie Plaetze pro Termin
import { json, todayCH, formatDate, COURSE } from "../../_lib/refresher.js";

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "not_configured" }, 503);
  const { results } = await env.DB
    .prepare("SELECT id, date, capacity, booked FROM refresher_dates WHERE date > ? ORDER BY date")
    .bind(todayCH())
    .all();
  return json({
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
}
