"use strict";
(() => {
  const ns = "http://www.w3.org/2000/svg";
  const treatments = [
    ["BIO1", "Hormonal", "#b93840", "bio1"],
    ["BIO3", "Aminoácidos", "#2368aa", "bio3"],
    ["BIO2", "Trichoderma", "#24764e", "bio2"],
    ["TESTIGO", "Testigo", "#606c76", "testigo"]
  ];
  const organs = [
    ["Raiz peso seco(g)", "Raíz", "#4f8f66"],
    ["Hojas peso seco(g)", "Hojas", "#81bd78"],
    ["Tallo peso seco(g)", "Tallo", "#e4b45d"],
    ["Pimpollos/flor,Peso seco (g)", "Pimpollos y flores", "#d98068"]
  ];
  const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;

  function ring(value, color, label, restLabel = "resto") {
    const pct = Math.max(0, Math.min(100, num(value)));
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 120 120");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${label}: ${pct.toLocaleString("es-AR", {maximumFractionDigits: 1})} por ciento`);
    const base = document.createElementNS(ns, "circle");
    base.setAttribute("cx", "60"); base.setAttribute("cy", "60"); base.setAttribute("r", "43");
    base.setAttribute("fill", "none"); base.setAttribute("stroke", "#e8eeea"); base.setAttribute("stroke-width", "12");
    svg.append(base);
    const arc = document.createElementNS(ns, "circle");
    arc.classList.add("donut-progress");
    arc.setAttribute("cx", "60"); arc.setAttribute("cy", "60"); arc.setAttribute("r", "43");
    arc.setAttribute("fill", "none"); arc.setAttribute("stroke", color); arc.setAttribute("stroke-width", "12");
    arc.setAttribute("stroke-linecap", "round"); arc.setAttribute("pathLength", "100");
    arc.setAttribute("stroke-dasharray", `${pct} ${100 - pct}`); arc.setAttribute("transform", "rotate(-90 60 60)");
    svg.append(arc);
    const valueText = document.createElementNS(ns, "text");
    valueText.setAttribute("x", "60"); valueText.setAttribute("y", "58"); valueText.setAttribute("text-anchor", "middle"); valueText.setAttribute("class", "donut-value");
    valueText.textContent = pct.toLocaleString("es-AR", {maximumFractionDigits: 1}) + "%";
    const caption = document.createElementNS(ns, "text");
    caption.setAttribute("x", "60"); caption.setAttribute("y", "76"); caption.setAttribute("text-anchor", "middle"); caption.setAttribute("class", "donut-caption");
    caption.textContent = restLabel;
    svg.append(valueText, caption);
    return svg;
  }

  function card(title, subtitle, chart, color) {
    const article = document.createElement("article"); article.className = "donut-card";
    if (color) article.style.setProperty("--donut-color", color);
    const h = document.createElement("h5"); h.textContent = title;
    const p = document.createElement("p"); p.textContent = subtitle;
    const plot = document.createElement("div"); plot.className = "donut-plot"; plot.append(chart);
    article.append(h, p, plot); return article;
  }

  function renderBiomass(container, compact = false) {
    if (!container || !window.DATOS_BIOMASA?.medias) return;
    container.replaceChildren();
    container.classList.add("donut-dashboard", "donut-biomass");
    const colors = organs.map(x => x[2]);
    for (const soil of ["POBRE", "RICO"]) {
      const group = document.createElement("section"); group.className = "donut-soil-group";
      const title = document.createElement("h5"); title.textContent = `Suelo ${soil === "POBRE" ? "pobre" : "rico"}`; group.append(title);
      const grid = document.createElement("div"); grid.className = "donut-grid";
      for (const [key, name, color] of treatments) {
        const vals = organs.map(([variable]) => num(window.DATOS_BIOMASA.medias.find(row => row.variable === variable && row.suelo === soil && row.tratamiento === key)?.media));
        const total = vals.reduce((sum, x) => sum + x, 0);
        if (!total) continue;
        const svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", "0 0 120 120"); svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", `Composición de peso seco por órgano, ${name}, suelo ${soil.toLowerCase()}`);
        let offset = 0;
        vals.forEach((value, i) => {
          const circle = document.createElementNS(ns, "circle"); circle.setAttribute("cx", "60"); circle.setAttribute("cy", "60"); circle.setAttribute("r", "43");
          circle.setAttribute("fill", "none"); circle.setAttribute("stroke", colors[i]); circle.setAttribute("stroke-width", "12"); circle.setAttribute("pathLength", "100");
          const share = value / total * 100; circle.setAttribute("stroke-dasharray", `${share} ${100 - share}`); circle.setAttribute("stroke-dashoffset", String(-offset)); circle.setAttribute("transform", "rotate(-90 60 60)");
          const tip = document.createElementNS(ns, "title"); tip.textContent = `${organs[i][1]}: ${value.toLocaleString("es-AR", {maximumFractionDigits: 2})} g (${share.toLocaleString("es-AR", {maximumFractionDigits: 1})}%)`;
          circle.append(tip); svg.append(circle); offset += share;
        });
        const t = document.createElementNS(ns, "text"); t.setAttribute("x", "60"); t.setAttribute("y", "56"); t.setAttribute("text-anchor", "middle"); t.setAttribute("class", "donut-value"); t.textContent = total.toLocaleString("es-AR", {maximumFractionDigits: 1});
        const u = document.createElementNS(ns, "text"); u.setAttribute("x", "60"); u.setAttribute("y", "74"); u.setAttribute("text-anchor", "middle"); u.setAttribute("class", "donut-caption"); u.textContent = "g total"; svg.append(t, u);
        grid.append(card(name, "Peso seco medio por órgano", svg, color));
      }
      group.append(grid); container.append(group);
    }
    if (!compact) {
      const legend = document.createElement("div"); legend.className = "donut-legend";
      organs.forEach(([, label, color]) => { const item = document.createElement("span"); const dot = document.createElement("i"); dot.style.background = color; item.append(dot, document.createTextNode(label)); legend.append(item); });
      container.append(legend);
    }
  }

  function renderGermination(container) {
    if (!container || typeof GERMINACION === "undefined" || !GERMINACION["12"]) return;
    const inDocument = Boolean(container.closest(".doc-germ-donut-figure"));
    container.replaceChildren(); container.classList.add("donut-dashboard", "donut-germination");
    const records = GERMINACION["12"];
    for (const [, treatmentName, color, treatmentKey] of treatments) {
      const row = document.createElement("section"); row.className = "donut-germ-group";
      row.style.setProperty("--donut-color", color);
      const heading = document.createElement("h5"); heading.textContent = treatmentName; heading.style.setProperty("--donut-color", color); row.append(heading);
      const grid = document.createElement("div"); grid.className = "donut-grid donut-grid-two";
      for (const [state, label] of [["env", "Envejecidas"], ["sin", "Sin envejecer"]]) {
        const values = [1, 2, 3].map(rep => records[`${treatmentKey}-${state}-${rep}`]?.normalidad).filter(Number.isFinite);
        if (!values.length) continue;
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const sample = inDocument ? `n = ${values.length}` : `Plántulas de aspecto normal · n = ${values.length}`;
        grid.append(card(label, sample, ring(mean, color, `${treatmentName}, ${label}`, "normales"), color));
      }
      row.append(grid); container.append(row);
    }
    const note = document.createElement("p"); note.className = "donut-note"; note.textContent = "Día 12 · porcentaje de aspecto normal sobre las semillas sembradas; el anillo restante reúne plántulas dudosas y semillas sin emergencia."; container.append(note);
    if (inDocument) animateGerminationRings(container);
  }

  function animateGerminationRings(container) {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        target.querySelectorAll(".donut-progress").forEach((arc, index) => {
          arc.animate?.([
            { strokeDasharray: "0 100" },
            { strokeDasharray: arc.getAttribute("stroke-dasharray") }
          ], { duration: 680, delay: index * 100, easing: "cubic-bezier(.22,.72,.25,1)", fill: "backwards" });
        });
      }
    }, { threshold: 0.25 });
    container.querySelectorAll(".donut-germ-group").forEach(group => observer.observe(group));
  }

  window.renderBiomassDonuts = renderBiomass;
  window.renderGerminationDonuts = renderGermination;
  document.querySelectorAll("[data-donut-biomass]").forEach(node => renderBiomass(node, node.dataset.compact === "true"));
  document.querySelectorAll("[data-donut-germination]").forEach(renderGermination);
  const partition = document.getElementById("partition");
  if (partition && !document.getElementById("biomassDonutSection")) {
    const section = document.createElement("section"); section.className = "cards donut-section"; section.id = "biomassDonutSection";
    const heading = document.createElement("h2"); heading.textContent = "Composición circular de la biomasa seca";
    const note = document.createElement("p"); note.className = "note"; note.textContent = "Proporción de la media de peso seco de cada órgano dentro del peso seco total; se muestra por suelo y tratamiento.";
    const target = document.createElement("div"); target.dataset.donutBiomass = "true";
    section.append(heading, note, target); partition.closest(".cards")?.after(section); renderBiomass(target);
  }
})();
