"use strict";
(() => {
 const dashboard = document.querySelector(".wrap");
 const nav = document.createElement("nav");
 nav.className = "graph-tabs";
 nav.setAttribute("role", "tablist");
 nav.setAttribute("aria-label", "Gráficas y análisis de crecimiento");
 dashboard.querySelector(".filters").after(nav);

 const chart = document.getElementById("chart");
 const main = document.createElement("section");
 main.className = "cards graph-main";
 chart.before(main);
 main.append(chart, document.getElementById("png"));

 const panels = [
  ["medias", "Gráfica principal", main],
  ["distribucion", "Distribución", document.getElementById("distribution").closest(".cards")],
  ["particion", "Biomasa", document.getElementById("partition").closest(".cards")],
  ["anillos", "Tortas", document.getElementById("biomassDonutSection")],
  ["asociacion", "Asociación", document.getElementById("association").closest(".cards")],
  ["duncan", "Duncan", document.getElementById("means").closest(".cards")],
  ["anova", "ANOVA", document.querySelector(".anovat")]
 ].filter(([, , panel]) => panel);

 function selectTab(index, moveFocus = false) {
  panels.forEach(([key, , panel], i) => {
   const active = i === index, button = document.getElementById("graph-tab-" + key);
   panel.hidden = !active;
   button.tabIndex = active ? 0 : -1;
   button.setAttribute("aria-selected", String(active));
   if (active && moveFocus) button.focus();
  });
 }

 panels.forEach(([key, label, panel], index) => {
  panel.id = "graph-panel-" + key;
  panel.classList.add("graph-panel");
  panel.setAttribute("role", "tabpanel");
  panel.setAttribute("aria-labelledby", "graph-tab-" + key);
  const button = document.createElement("button");
  button.type = "button";
  button.id = "graph-tab-" + key;
  button.textContent = label;
  button.setAttribute("role", "tab");
  button.setAttribute("aria-controls", panel.id);
  button.onclick = () => selectTab(index);
  nav.append(button);
 });

 nav.addEventListener("keydown", event => {
  const index = [...nav.children].indexOf(event.target);
  const last = nav.children.length - 1;
  const next = {ArrowRight: (index + 1) % nav.children.length,
   ArrowLeft: (index + last) % nav.children.length, Home: 0, End: last}[event.key];
  if (index < 0 || next === undefined) return;
  event.preventDefault();
  selectTab(next, true);
 });

 document.body.classList.add("graph-screen");
 selectTab(0);
})();
