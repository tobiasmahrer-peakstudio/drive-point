// VORSCHAU: Schalter zwischen heutigem Design und Variante «Blau». Vor dem Livegang entfernen.
(() => {
  const root = document.documentElement;
  let wahl = "blau";
  try { wahl = localStorage.getItem("dp-farben") === "neu" ? "neu" : "blau"; } catch (e) {}
  const logo = () => document.querySelectorAll(".logo img").forEach((img) => {
    img.dataset.neu = img.dataset.neu || img.getAttribute("src");
    const alt = img.closest(".site-footer") ? "assets/img/logo-drive-point-white.png" : "assets/img/logo-drive-point.png";
    img.src = root.dataset.farben === "blau" ? alt : img.dataset.neu;
  });
  root.dataset.farben = wahl;
  document.addEventListener("DOMContentLoaded", () => {
    const box = document.createElement("div");
    box.className = "farbschalter";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Farben vergleichen");
    const knopf = [["neu", "Heute"], ["blau", "Neu"]].map(([wert, text]) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = text;
      b.addEventListener("click", () => {
        root.dataset.farben = wert;
        try { localStorage.setItem("dp-farben", wert); } catch (e) {}
        zeigen();
      });
      box.append(b);
      return [wert, b];
    });
    const zeigen = () => { knopf.forEach(([w, b]) => b.setAttribute("aria-pressed", String(root.dataset.farben === w))); logo(); };
    document.body.append(box);
    zeigen();
  });
})();
