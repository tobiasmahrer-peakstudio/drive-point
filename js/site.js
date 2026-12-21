// Drive Point – Richtung «Asphalt»
document.addEventListener("DOMContentLoaded", () => {
  const body = document.body;

  // Handy-Menue
  const toggle = document.querySelector(".nav-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  if (toggle && mobileNav) {
    const setOpen = (open) => {
      body.classList.toggle("nav-open", open);
      document.querySelectorAll("main, .site-footer, .wa-bar").forEach((el) => { el.inert = open; });
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Menü schliessen" : "Menü öffnen");
    };
    toggle.addEventListener("click", () => setOpen(!body.classList.contains("nav-open")));
    mobileNav.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
    window.matchMedia("(min-width: 900px)").addEventListener("change", (e) => { if (e.matches) setOpen(false); });
  }

  // Akkordeon
  document.querySelectorAll(".acc-trigger").forEach((trigger) => {
    const item = trigger.closest(".acc-item");
    const panel = item.querySelector(".acc-panel");
    if (item.classList.contains("open")) panel.style.maxHeight = panel.scrollHeight + "px";
    trigger.setAttribute("aria-expanded", String(item.classList.contains("open")));
    trigger.addEventListener("click", () => {
      const open = !item.classList.contains("open");
      item.classList.toggle("open", open);
      panel.style.maxHeight = open ? panel.scrollHeight + "px" : null;
      trigger.setAttribute("aria-expanded", String(open));
    });
  });

  // Einblenden beim Scrollen (ohne JS bleibt alles sichtbar)
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add("in"); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    revealEls.forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add("pre"); io.observe(el); }
    });
  }

  // Jahr im Footer
  const yearEl = document.querySelector("[data-year]");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // WhatsApp-Leiste auf dem Handy, sobald der Hero-Button aus dem Bild ist
  const bar = document.querySelector(".wa-bar");
  if (bar) body.classList.add("has-wa-bar");
  const anchor = document.querySelector("[data-wa-anchor]");
  if (bar && anchor && "IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      bar.classList.toggle("show", !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(anchor);
  }

  // Karte erst auf Klick laden (Datenschutz)
  document.querySelectorAll("[data-map-load]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const box = btn.closest("[data-map-src]");
      const frame = document.createElement("iframe");
      frame.src = box.dataset.mapSrc;
      frame.title = "Standort Drive Point, Bachstrasse 15, Möhlin";
      frame.referrerPolicy = "no-referrer-when-downgrade";
      box.replaceChildren(frame);
    });
  });

  // Bestellfenster Passfoto: erst auf Klick laden, nur wenn eine Adresse eingetragen ist
  document.querySelectorAll("[data-embed-src]").forEach((box) => {
    const src = box.dataset.embedSrc;
    if (!src) return;
    const btn = box.querySelector("[data-embed-load]");
    box.querySelector("[data-embed-empty]").hidden = true;
    box.querySelector("[data-embed-ready]").hidden = false;
    btn.hidden = false;
    btn.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = src;
      frame.title = box.dataset.embedTitle;
      frame.allow = "payment";
      box.classList.add("loaded");
      box.replaceChildren(frame);
    });
  });

  // Regler «Formel»
  const preview = document.getElementById("formula-preview");
  const sliders = document.querySelectorAll(".slider-input");
  if (preview && sliders.length) {
    const labels = {
      verstaendnis: ["Ungeduldig", "Wird besser", "Fast geschafft", "Eingespielt", "Volles Verständnis"],
      ruhe: ["Angespannt", "Lockert sich", "Fast entspannt", "Sehr gelassen", "Absolute Ruhe"],
    };
    const root = preview.closest(".formula");
    const update = () => {
      let allFull = true;
      sliders.forEach((input) => {
        const key = input.dataset.key;
        const val = Number(input.value);
        const steps = labels[key];
        root.querySelector(`[data-fill-for="${key}"]`).style.width = val + "%";
        root.querySelector(`[data-thumb-for="${key}"]`).style.left = val + "%";
        root.querySelector(`[data-value-for="${key}"]`).textContent = val + "%";
        root.querySelector(`[data-status-for="${key}"]`).textContent = steps[Math.min(steps.length - 1, Math.floor(val / (100 / steps.length)))];
        if (val < 100) allFull = false;
      });
      if (allFull) preview.classList.add("unlocked");
    };
    sliders.forEach((input) => input.addEventListener("input", update));
    update();
  }
  const ann = document.getElementById("ann");
  const annX = ann && ann.querySelector(".ann-x");
  if (annX) annX.addEventListener("click", () => {
    ann.hidden = true;
    try { localStorage.setItem("dp-ann", "1"); } catch (e) {}
  });
});
