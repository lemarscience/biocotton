"use strict";
(() => {
  const root = document.getElementById("desarrollo");
  if (!root || root.dataset.tabsReady === "true") return;
  root.dataset.tabsReady = "true";

  const abstract = root.querySelector(":scope > .paper-abstract");
  const chapters = [...root.querySelectorAll(":scope > details.capitulo-plan")];
  const quickActions = root.querySelector(":scope > nav.actions");
  const header = root.querySelector(":scope > .paper-head");
  const shell = document.createElement("div");
  shell.className = "documento-shell";
  const tablist = document.createElement("nav");
  tablist.className = "documento-tabs";
  tablist.setAttribute("role", "tablist");
  tablist.setAttribute("aria-orientation", "vertical");
  tablist.setAttribute("aria-label", "Secciones del documento científico");
  const home = root.querySelector(":scope > .back");
  if (home) {
    home.classList.add("documento-home");
    tablist.append(home);
  }
  const panels = document.createElement("div");
  panels.className = "documento-panels";
  const content = document.createElement("div");
  content.className = "documento-content";
  content.tabIndex = 0;
  content.setAttribute("role", "region");
  content.setAttribute("aria-label", "Contenido del documento");
  const definitions = [];
  const panelMap = new Map();

  function addPanel(id, label, title = label) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `tab-documento-${id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", `panel-documento-${id}`);
    button.setAttribute("aria-selected", "false");
    button.tabIndex = -1;
    button.textContent = label;
    tablist.append(button);
    const panel = document.createElement("section");
    panel.className = "documento-panel";
    panel.id = `panel-documento-${id}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    panel.tabIndex = 0;
    panel.hidden = true;
    if (title) {
      const h = document.createElement("h3");
      h.textContent = title;
      panel.append(h);
    }
    panels.append(panel);
    definitions.push({ id, label, button, panel });
    panelMap.set(id, panel);
    button.addEventListener("click", () => activate(id));
    return panel;
  }

  const indexPanel = addPanel("indice", "Índice", "Índice del documento");
  const summaryPanel = addPanel("resumen", "Resumen", "Resumen");
  if (abstract) {
    abstract.querySelector("h3")?.remove();
    summaryPanel.append(abstract);
  }

  const idFor = (label, i) => {
    const known = { "1. Antecedentes": "antecedentes", "2. Objetivos": "objetivos", "3. Materiales y métodos": "metodos", "4. Análisis estadístico": "estadistica", "5. Resultados": "resultados", "9. Lugar de realización": "lugar", "10. Referencias bibliográficas": "referencias" };
    return known[label] || `seccion-${i + 1}`;
  };
  let resultsPanel = null;
  chapters.forEach((chapter, i) => {
    const summary = chapter.querySelector(":scope > summary");
    const label = (summary?.textContent || `Sección ${i + 1}`).trim();
    const id = idFor(label, i);
    const panel = addPanel(id, label.replace(/^\d+\.\s*/, ""), label);
    const content = chapter.querySelector(":scope > div");
    if (content) panel.append(content);
    chapter.remove();
    if (id === "resultados") resultsPanel = panel;
  });

  const discussionText = "En crecimiento, los resúmenes por maceta describen las mediciones observadas. El análisis preliminar por fila está disponible en Consultas. La discusión se actualizará con los datos definitivos.";
  const discussionPanel = addPanel("discusion", "Discusión", "6. Discusión");
  const discussionP = document.createElement("p"); discussionP.textContent = discussionText; discussionPanel.append(discussionP);
  const conclusionPanel = addPanel("conclusion", "Conclusión", "7. Conclusión");
  const conclusionP = document.createElement("p"); conclusionP.textContent = "Los resultados de crecimiento y germinación son preliminares. Las medias observadas no establecen diferencias significativas entre los tratamientos."; conclusionPanel.append(conclusionP);
  const placePanel = panelMap.get("lugar");
  const referencesPanel = panelMap.get("referencias");
  const glossaryPanel = addPanel("abreviaturas", "Abreviaturas", "8. Abreviaturas y términos");
  const glossary = [
    ["ANOVA", "análisis de la varianza"], ["BIO1", "tratamiento hormonal"], ["BIO2", "tratamiento con Trichoderma"], ["BIO3", "tratamiento con aminoácidos"],
    ["cm²", "centímetro cuadrado"], ["CV", "coeficiente de variación"], ["DBCA", "diseño en bloques completos al azar"], ["DE", "desvío estándar"],
    ["Duncan", "prueba de comparación múltiple de medias, α = 0,05"], ["FCA", "Facultad de Ciencias Agrarias"], ["gl", "grados de libertad"], ["mL", "mililitro"],
    ["n", "número de unidades experimentales"], ["p", "valor de probabilidad"], ["PS", "peso seco"], ["UNNE", "Universidad Nacional del Nordeste"],
    ["2.5D", "disposición espacial con planos fotográficos, sin reconstrucción volumétrica de las plantas"]
  ];
  const glossList = document.createElement("ul"); glossList.className = "doc-abbr-list";
  glossary.forEach(([term, meaning]) => { const li = document.createElement("li"); const strong = document.createElement("strong"); strong.textContent = `${term}: `; li.append(strong, document.createTextNode(meaning)); glossList.append(li); });
  glossaryPanel.append(glossList);

  if (quickActions && resultsPanel) resultsPanel.append(quickActions);
  content.append(panels);
  shell.append(tablist, content);
  if (header) header.after(shell); else root.append(shell);

  function tableSection(panel, id, title, note, columns, rows) {
    const section = document.createElement("section"); section.className = "doc-result-table"; section.id = id;
    const h = document.createElement("h4"); h.textContent = title; section.append(h);
    if (note) { const p = document.createElement("p"); p.textContent = note; section.append(p); }
    const scroll = document.createElement("div"); scroll.className = "doc-table-scroll";
    const table = document.createElement("table");
    const thead = document.createElement("thead"), hr = document.createElement("tr");
    columns.forEach(text => { const th = document.createElement("th"); th.scope = "col"; th.textContent = text; hr.append(th); });
    thead.append(hr); table.append(thead);
    const tbody = document.createElement("tbody");
    rows.forEach(row => { const tr = document.createElement("tr"); row.forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); }); tbody.append(tr); });
    table.append(tbody); scroll.append(table); section.append(scroll); panel.append(section); return section;
  }

  const bio = window.DATOS_BIOMASA;
  let curvasDocs = null;
  if (resultsPanel) {
    const curvesSection = document.createElement("section");
    curvesSection.className = "documento-curvas-fotograficas";
    curvesSection.id = "doc-curvas-fotograficas";
    const title = document.createElement("h4");
    title.textContent = "Curvas por variable con fotografías originales";
    const note = document.createElement("p");
    note.className = "doc-curvas-note";
    note.textContent = "Cada imagen conserva la escala de altura calibrada desde el sustrato hasta el último nudo. Las plantas se ordenan según la variable elegida y la curva usa su propio eje; se muestran separadas por suelo y tratamiento.";
    const controls = document.createElement("div");
    controls.className = "doc-curvas-controls";
    const variableLabel = document.createElement("label");
    variableLabel.textContent = "Variable";
    const variable = document.createElement("select");
    variable.setAttribute("aria-label", "Variable para la curva fotográfica");
    variableLabel.append(variable);
    const soilLabel = document.createElement("label");
    soilLabel.textContent = "Suelo";
    const soil = document.createElement("select");
    soil.setAttribute("aria-label", "Tipo de suelo para la curva fotográfica");
    [["Pobre", "Suelo pobre"], ["Rico", "Suelo rico"]].forEach(([value, label]) => { const option = document.createElement("option"); option.value = value; option.textContent = label; soil.append(option); });
    soilLabel.append(soil);
    const treatmentLabel = document.createElement("label");
    treatmentLabel.textContent = "Tratamiento";
    const treatment = document.createElement("select");
    treatment.setAttribute("aria-label", "Tratamiento para la curva fotográfica");
    [["all", "Todos"], ["Hormonal", "Hormonal"], ["Aminoácidos", "Aminoácidos"], ["Trichoderma", "Trichoderma"], ["Testigo", "Testigo"], ["medias", "Comparación de medias"]].forEach(([value, label]) => { const option = document.createElement("option"); option.value = value; option.textContent = label; treatment.append(option); });
    treatmentLabel.append(treatment);
    controls.append(variableLabel, soilLabel, treatmentLabel);
    const status = document.createElement("p");
    status.className = "doc-curvas-status";
    status.setAttribute("aria-live", "polite");
    status.textContent = "Seleccioná una planta en la gráfica para ver sus datos.";
    const chart = document.createElement("div");
    chart.className = "doc-curvas-chart";
    chart.id = "doc-curvas-chart";
    curvesSection.append(title, note, controls, chart, status);
    const chapterContent = resultsPanel.querySelector(":scope > div");
    const growthHeading = chapterContent?.querySelector("h3:nth-of-type(2)");
    if (growthHeading && typeof window.renderGerminationDonuts === "function") {
      const germFigure = document.createElement("figure");
      germFigure.className = "doc-biomass-donut-figure doc-germ-donut-figure";
      const heading = document.createElement("h4");
      heading.textContent = "Plántulas de aspecto normal al día 12";
      const rings = document.createElement("div");
      const caption = document.createElement("figcaption");
      caption.textContent = "Media porcentual por tratamiento y condición de la semilla en el ensayo de germinación.";
      germFigure.append(heading, rings, caption);
      growthHeading.before(germFigure);
      window.renderGerminationDonuts(rings);
    }
    if (chapterContent) chapterContent.insertBefore(curvesSection, chapterContent.querySelector("h3:nth-of-type(2)")?.nextSibling || chapterContent.firstChild);
    else resultsPanel.append(curvesSection);
    const biomassFigure = document.createElement("figure");
    biomassFigure.className = "doc-biomass-donut-figure";
    biomassFigure.id = "doc-composicion-circular";
    const biomassHeading = document.createElement("h4"); biomassHeading.textContent = "Composición de la biomasa seca por órgano";
    const biomassNote = document.createElement("p"); biomassNote.textContent = "Cada torta circular representa la proporción de raíz, hojas, tallo y pimpollos/flores dentro del peso seco medio total; se informa por separado para cada suelo y tratamiento.";
    const biomassDonuts = document.createElement("div"); biomassDonuts.dataset.donutBiomass = "true";
    const biomassCaption = document.createElement("figcaption"); biomassCaption.textContent = "Composición porcentual del peso seco por órgano, suelo y tratamiento.";
    biomassFigure.append(biomassHeading, biomassNote, biomassDonuts, biomassCaption);
    curvesSection.after(biomassFigure);
    if (typeof window.renderBiomassDonuts === "function") window.renderBiomassDonuts(biomassDonuts);
    curvasDocs = { variable, soil, treatment, chart, status, ready: false };
    function drawPhotoCurves() {
      if (!curvasDocs || typeof PLANTAS === "undefined" || typeof renderCurvaAltura !== "function") {
        curvasDocs.chart.innerHTML = "<p class=\"hint\">No se pudo iniciar el visor de fotografías. Recargá la página para volver a intentarlo.</p>";
        return;
      }
      const filter = curvasDocs.treatment.value === "all" ? null : curvasDocs.treatment.value;
      curvasDocs.status.textContent = "Seleccioná una planta en la gráfica para ver sus datos.";
      renderCurvaAltura(curvasDocs.chart, PLANTAS, {
        variableKey: curvasDocs.variable.value || "altura",
        soilFilter: curvasDocs.soil.value,
        treatmentFilter: filter,
        onSelect: p => {
          const metric = CURVA_VARIABLES[curvasDocs.variable.value] || CURVA_VARIABLES.altura;
          const value = metric.value(p);
          curvasDocs.status.textContent = `${p.id} · ${p.tratamiento} · suelo ${p.sueloTipo.toLowerCase()} · ${metric.label}: ${Number.isFinite(value) ? value.toLocaleString("es-AR", { maximumFractionDigits: metric.digits }) : "sin dato"} ${metric.unit} · altura real: ${p.altura} cm`;
        }
      });
      curvasDocs.ready = true;
    }
    curvesSection.addEventListener("change", drawPhotoCurves);
    const ensureVariables = () => {
      if (typeof CURVA_VARIABLES !== "undefined" && !variable.options.length) {
        Object.entries(CURVA_VARIABLES).forEach(([key, metric]) => { const option = document.createElement("option"); option.value = key; option.textContent = `${metric.label}${metric.unit ? ` · ${metric.unit}` : ""}`; variable.append(option); });
      }
      if (!curvasDocs.ready) drawPhotoCurves();
    };
    curvasDocs.ensure = ensureVariables;
    window.addEventListener("resize", () => { if (curvasDocs.ready && !resultsPanel.hidden) drawPhotoCurves(); });
  }
  if (resultsPanel && bio) {
    const variableNames = { "Volumen raices(mL)": "Volumen de raíces (mL)", "Raiz peso seco(g)": "Peso seco de raíces (g)", "Hojas peso seco(g)": "Peso seco de hojas (g)", "Tallo peso seco(g)": "Peso seco de tallo (g)", "Pimpollos/flor,Peso seco (g)": "Peso seco de pimpollos/flor (g)", "TOTAL PS(g)": "Peso seco total (g)" };
    const treatmentNames = { BIO1: "Hormonal", BIO2: "Trichoderma", BIO3: "Aminoácidos", TESTIGO: "Testigo" };
    const fmt = (x, digits = 2) => x == null || !Number.isFinite(Number(x)) ? "—" : Number(x).toLocaleString("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
    const analysisNote = document.createElement("p");
    const analysisLink = document.createElement("a");
    analysisLink.href = "consultas.html?ensayo=crecimiento&q=ANOVA%20de%20peso%20seco%20total";
    analysisLink.textContent = "Ver el análisis preliminar por fila en R";
    analysisNote.append(analysisLink);
    resultsPanel.append(analysisNote);
    const meanRows = (bio.medias || []).map(r => [variableNames[r.variable] || r.variable, r.suelo === "POBRE" ? "Pobre" : "Rico", treatmentNames[r.tratamiento] || r.tratamiento, r.n, `${fmt(r.media)} ± ${fmt(r.desvio)}`, fmt(100 * r.desvio / r.media, 1)]);
    tableSection(resultsPanel, "doc-tabla-medias", "Medias descriptivas por tratamiento", "Media ± DE, 30 macetas por combinación; las macetas no son réplicas independientes del tratamiento.", ["Variable", "Suelo", "Tratamiento", "n", "Media ± DE", "CV (%)"], meanRows);
    const areaRows = [["Pobre","Hormonal","30","688,2","203,1"],["Pobre","Aminoácidos","30","639,9","153,4"],["Pobre","Trichoderma","30","721,2","176,9"],["Pobre","Testigo","30","660,7","208,5"],["Rico","Hormonal","30","967,8","197,2"],["Rico","Aminoácidos","30","1042,1","196,4"],["Rico","Trichoderma","30","896,5","182,8"],["Rico","Testigo","30","884,2","211,2"]];
    tableSection(resultsPanel, "doc-tabla-area-foliar", "Tabla 3 · Área foliar", "Resumen descriptivo por tipo de suelo y tratamiento; cm². No se presenta prueba inferencial para esta variable.", ["Suelo", "Tratamiento", "n", "Media (cm²)", "DE (cm²)"], areaRows);
  }

  const imageFigures = [...root.querySelectorAll("figure")];
  imageFigures.forEach((figure, i) => {
    figure.id = `doc-figura-${String(i + 1).padStart(2, "0")}`;
    const caption = figure.querySelector("figcaption");
    if (caption) {
      const label = caption.textContent.trim().replace(/^Figura\s+\d+\.\s*/i, "").replace(/\s*[·-]\s*Tocá la figura para ampliarla\s*$/i, "");
      caption.textContent = `Figura ${i + 1}. ${label}`;
    }
  });
  const tabOrder = ["indice", "resumen", "antecedentes", "objetivos", "metodos", "lugar", "estadistica", "resultados", "discusion", "conclusion", "referencias", "abreviaturas"];
  definitions.sort((a, b) => tabOrder.indexOf(a.id) - tabOrder.indexOf(b.id));
  definitions.forEach(item => { tablist.append(item.button); panels.append(item.panel); });
  const tabLabels = definitions.filter(x => x.id !== "indice");
  const group = (title, items) => {
    const card = document.createElement("section"); card.className = "doc-index-group";
    const h = document.createElement("h4"); h.textContent = title; card.append(h);
    const ul = document.createElement("ul"); ul.className = "doc-index-list";
    items.forEach(({ label, tab, target }) => { const li = document.createElement("li"); const a = document.createElement("a"); a.href = `#${target || "desarrollo"}`; a.textContent = label; a.dataset.openTab = tab; if (target) a.dataset.scrollTarget = target; li.append(a); ul.append(li); });
    card.append(ul); return card;
  };
  const indexIntro = document.createElement("p"); indexIntro.className = "doc-index-intro"; indexIntro.textContent = "Elegí una sección o abrí directamente una figura o tabla."; indexPanel.append(indexIntro);
  const groups = document.createElement("div"); groups.className = "doc-index-groups";
  groups.append(group("Índice general", tabLabels.map(x => ({ label: x.label, tab: x.id }))));
  groups.append(group("Índice de imágenes", imageFigures.map((figure, i) => {
    const panel = figure.closest(".documento-panel");
    const ownerTab = definitions.find(item => item.panel === panel)?.id || "resultados";
    return { label: figure.querySelector("figcaption")?.textContent?.trim() || `Figura ${i + 1}`, tab: ownerTab, target: figure.id };
  })));
  const tableTargets = [...root.querySelectorAll(".doc-result-table")];
  groups.append(group("Índice de tablas", tableTargets.map(table => ({ label: table.querySelector("h4")?.textContent || "Tabla", tab: "resultados", target: table.id }))));
  indexPanel.append(groups);

  function activate(id, focus = false) {
    definitions.forEach(item => { const on = item.id === id; item.button.setAttribute("aria-selected", String(on)); item.button.tabIndex = on ? 0 : -1; item.panel.hidden = !on; });
    content.scrollTop = 0;
    if (id === "resultados") curvasDocs?.ensure();
    if (focus) definitions.find(x => x.id === id)?.button.focus();
  }
  tablist.addEventListener("keydown", event => {
    const current = definitions.findIndex(x => x.button === event.target); if (current < 0) return;
    const forward = (current + 1) % definitions.length;
    const backward = (current + definitions.length - 1) % definitions.length;
    const next = { ArrowRight: forward, ArrowDown: forward, ArrowLeft: backward, ArrowUp: backward, Home: 0, End: definitions.length - 1 }[event.key];
    if (next === undefined) return; event.preventDefault(); activate(definitions[next].id, true);
  });
  indexPanel.addEventListener("click", event => {
    const link = event.target.closest("a[data-open-tab]"); if (!link) return;
    event.preventDefault(); activate(link.dataset.openTab);
    const target = link.dataset.scrollTarget && document.getElementById(link.dataset.scrollTarget);
    if (target) requestAnimationFrame(() => {
      const top = content.scrollTop + target.getBoundingClientRect().top - content.getBoundingClientRect().top;
      content.scrollTo({top: Math.max(0, top - 8), behavior: "smooth"});
    });
  });
  activate("resumen");
  window.addEventListener("hashchange", () => {
    if (location.hash === "#desarrollo") activate("resumen");
  });
})();
