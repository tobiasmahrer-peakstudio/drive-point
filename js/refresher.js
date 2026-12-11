// Nothilfe-Refresher: Termine laden, Platz reservieren
(() => {
  const form = document.getElementById("book-form");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const list = $("slots"), note = $("slots-note"), data = $("f-data"), persons = $("persons");
  const err = $("f-error"), submit = $("f-submit"), fallback = $("f-fallback"), done = $("f-done");
  const API = "/api/refresher";
  let state = { dates: [], max: 5, selected: null };

  const showFallback = () => {
    note.textContent = "";
    list.hidden = false;
    data.hidden = true;
    fallback.hidden = false;
  };

  const fillPersons = () => {
    const d = state.dates.find((x) => x.id === state.selected);
    const max = Math.max(1, Math.min(state.max, d ? d.left : 1));
    const prev = Number(persons.value) || 1;
    persons.innerHTML = "";
    for (let i = 1; i <= max; i++) persons.add(new Option(i === 1 ? "1 Person" : i + " Personen", i));
    persons.value = String(Math.min(prev, max));
  };

  const render = () => {
    list.innerHTML = "";
    state.dates.forEach((d) => {
      const full = d.left <= 0;
      const li = document.createElement("li");
      li.className = "slot" + (full ? " full" : "");
      const id = "slot-" + d.id;
      const left = full ? "Ausgebucht" : d.left <= 3 ? `Nur noch ${d.left} ${d.left === 1 ? "Platz" : "Plätze"}` : `${d.left} Plätze frei`;
      li.innerHTML = `<input type="radio" name="dateId" id="${id}" value="${d.id}" ${full ? "disabled" : ""}>
        <label for="${id}"><span class="slot-date"></span><span class="slot-time"></span><span class="slot-left ${d.left <= 3 ? "low" : ""}"></span></label>`;
      li.querySelector(".slot-date").textContent = d.label;
      li.querySelector(".slot-time").textContent = "08:00 – 13:00 Uhr";
      li.querySelector(".slot-left").textContent = left;
      list.appendChild(li);
    });
    const open = state.dates.filter((d) => d.left > 0);
    note.textContent = open.length ? "" : "Alle Termine sind ausgebucht. Schreib uns kurz auf WhatsApp, vielleicht gibt es einen weiteren Termin.";
    if (state.selected && open.some((d) => d.id === state.selected)) $("slot-" + state.selected).checked = true;
    else { state.selected = null; data.disabled = true; }
    fillPersons();
  };

  const load = async () => {
    try {
      const r = await fetch(API + "/slots", { headers: { accept: "application/json" } });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      state.dates = j.dates; state.max = j.maxPersons || 5;
      if (!state.dates.length) { note.textContent = "Aktuell sind keine Termine buchbar. Schreib uns kurz auf WhatsApp."; list.innerHTML = ""; return; }
      render();
    } catch (e) { showFallback(); }
  };

  list.addEventListener("change", (e) => {
    if (e.target.name !== "dateId") return;
    state.selected = e.target.value;
    data.disabled = false;
    fillPersons();
    err.hidden = true;
  });

  const setError = (msg) => { err.textContent = msg; err.hidden = false; };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.hidden = true;
    if (!state.selected) return setError("Bitte wähle zuerst einen Termin.");
    const fd = new FormData(form);
    const body = {
      dateId: state.selected, persons: fd.get("persons"), name: fd.get("name"), email: fd.get("email"),
      phone: fd.get("phone"), consent: fd.get("consent") === "on", website: fd.get("website"), turnstile: fd.get("cf-turnstile-response"),
    };
    if (String(body.name).trim().split(/\s+/).length < 2) return setError("Bitte gib Vor- und Nachname an.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) return setError("Bitte gib eine gültige E-Mail-Adresse an.");
    if ((String(body.phone).match(/\d/g) || []).length < 7) return setError("Bitte gib eine gültige Telefonnummer an.");
    if (!body.consent) return setError("Bitte bestätige die Hinweise unten.");

    submit.disabled = true; submit.classList.add("busy");
    try {
      const r = await fetch(API + "/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        form.querySelectorAll("fieldset").forEach((f) => (f.hidden = true));
        done.hidden = false; done.focus();
        return;
      }
      setError(j.message || "Das hat leider nicht geklappt. Schreib uns bitte auf WhatsApp.");
      if (j.error === "full" || j.error === "date") await load();
      if (window.turnstile) { try { window.turnstile.reset(); } catch (e3) {} }
    } catch (e2) {
      setError("Keine Verbindung. Versuch es bitte nochmals oder schreib uns auf WhatsApp.");
    } finally { submit.disabled = false; submit.classList.remove("busy"); }
  });

  load();
})();
