// E-Mail-Versand ueber Resend (https://resend.com).
// Noch nicht aktiv: ohne RESEND_API_KEY wird nur ins Log geschrieben, die Buchung funktioniert trotzdem.
// Spaeter in Cloudflare Pages als Secrets/Variablen setzen:
//   RESEND_API_KEY, MAIL_FROM (Absender an Teilnehmende, Standard: simon@drive-point.ch), MAIL_FROM_INTERNAL (Absender der Mail an Simon), MAIL_TO_SIMON, SITE_URL

import { COURSE, esc, formatDate } from "./refresher.js";

const FROM_PERSON = "Simon von Drive Point <simon@drive-point.ch>";
const FROM_INTERNAL = "Drive Point Buchungen <buchung@drive-point.ch>";

export async function sendMail(env, { to, subject, html, text, replyTo, from }) {
  if (!env.RESEND_API_KEY) {
    console.log("[mail übersprungen, kein RESEND_API_KEY]", to, subject);
    return { skipped: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: from || env.MAIL_FROM || FROM_PERSON,
      to: [to],
      subject,
      html,
      text,
      reply_to: replyTo,
    }),
  });
  if (!res.ok) console.error("[mail Fehler]", res.status, await res.text());
  return { ok: res.ok };
}

const wrap = (inner) =>
  `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#15171b;max-width:560px">${inner}</div>`;
const button = (href, label, bg = "#ff8a1f", fg = "#15171b") =>
  `<a href="${esc(href)}" style="display:inline-block;background:${bg};color:${fg};padding:13px 22px;text-decoration:none;font-weight:bold;margin:4px 8px 4px 0">${esc(label)}</a>`;

export async function mailNewBooking(env, b, dateIso, left) {
  const site = env.SITE_URL || "https://drive-point.ch";
  const link = (a) => `${site}/api/refresher/decision?id=${b.id}&t=${b.token}&a=${a}`;
  const when = formatDate(dateIso);
  const to = env.MAIL_TO_SIMON || "simon@drive-point.ch";

  // 1) Simon
  await sendMail(env, {
    to,
    from: env.MAIL_FROM_INTERNAL || FROM_INTERNAL,
    replyTo: b.email,
    subject: `Neue Refresher-Anfrage: ${b.name}, ${b.persons} Pers., ${when}`,
    html: wrap(`<p><b>Neue Anfrage für den ${esc(COURSE.title)}</b></p>
      <p>${esc(when)}, ${esc(COURSE.time)}<br>${esc(b.persons)} Person(en), noch ${esc(left)} Plätze frei</p>
      <p><b>${esc(b.name)}</b><br>${esc(b.email)}<br>${esc(b.phone)}</p>
      <p>Der Platz ist reserviert, bis du entscheidest:</p>
      <p>${button(link("confirm"), "Bestätigen")}${button(link("decline"), "Ablehnen", "#e8e8e8")}</p>`),
    text: `Neue Anfrage: ${b.name}, ${b.persons} Pers., ${when}\n${b.email} / ${b.phone}\nBestätigen: ${link("confirm")}\nAblehnen: ${link("decline")}`,
  });

  // 2) Eingangsbestaetigung an die Person
  await sendMail(env, {
    to: b.email,
    replyTo: to,
    subject: `Deine Anfrage für den Nothilfe-Refresher am ${when}`,
    html: wrap(`<p>Hoi ${esc(b.name)}</p>
      <p>Danke für deine Anfrage. Dein Platz für den ${esc(COURSE.title)} ist reserviert (${esc(b.persons)} Person/en). Simon bestätigt ihn persönlich und meldet sich bei dir.</p>
      <p><b>${esc(when)}</b>, ${esc(COURSE.time)}<br>${esc(COURSE.place)}</p>
      <p>Fragen? Schreib uns auf WhatsApp: 079 322 65 32</p><p>Drive Point Fahrschule</p>`),
    text: `Hoi ${b.name}\nDein Platz ist reserviert, Simon bestätigt ihn persönlich.\n${when}, ${COURSE.time}\n${COURSE.place}`,
  });
}

export async function mailDecision(env, b, dateIso, confirmed) {
  const when = formatDate(dateIso);
  const to = env.MAIL_TO_SIMON || "simon@drive-point.ch";
  await sendMail(env, {
    to: b.email,
    replyTo: to,
    subject: confirmed ? `Bestätigt: Nothilfe-Refresher am ${when}` : `Dein Platz im Nothilfe-Refresher am ${when}`,
    html: wrap(
      confirmed
        ? `<p>Hoi ${esc(b.name)}</p><p><b>Dein Platz ist bestätigt.</b> Wir sehen uns am:</p>
           <p><b>${esc(when)}</b>, ${esc(COURSE.time)}<br>${esc(COURSE.place)}<br>${esc(COURSE.price)}</p>
           <p>Bezahlt wird im Kurs, bar oder mit Twint.</p><p>Abmelden kannst du dich bis 7 Tage vor dem Kurs kostenlos, per WhatsApp: 079 322 65 32</p><p>Bis bald<br>Simon, Drive Point</p>`
        : `<p>Hoi ${esc(b.name)}</p><p>Leider können wir deinen Platz am ${esc(when)} nicht bestätigen. Schreib Simon kurz auf WhatsApp (079 322 65 32), dann finden wir einen anderen Termin.</p><p>Drive Point Fahrschule</p>`
    ),
    text: confirmed
      ? `Hoi ${b.name}\nDein Platz ist bestätigt: ${when}, ${COURSE.time}\n${COURSE.place}`
      : `Hoi ${b.name}\nLeider können wir deinen Platz am ${when} nicht bestätigen. Schreib Simon: 079 322 65 32`,
  });
}
