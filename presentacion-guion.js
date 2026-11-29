"use strict";
(() => {
  const stage = document.getElementById("filminas");
  const original = new Map([...stage.children].map(slide => [slide.id, slide]));
  const sequence = document.createDocumentFragment();
  const number = new Intl.NumberFormat("es-AR", {maximumFractionDigits: 2});
  const format = value => Number.isFinite(value) ? number.format(value) : "—";
  const treatments = [
    ["testigo", "TESTIGO", "Testigo"], ["bio1", "BIO1", "Hormonal"],
    ["bio2", "BIO2", "Trichoderma"], ["bio3", "BIO3", "Aminoácidos"]
  ];
  const seedStates = [["env", "Envejecidas"], ["sin", "Sin envejecer"]];
  const bio = window.DATOS_BIOMASA;
  let chapter;

  function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function keep(id) {
    const slide = original.get(id);
    slide.dataset.chapter = chapter;
    sequence.append(slide);
  }

  function slide(id, title, variant = "") {
    const article = element("article", "", "filmina deck-slide");
    article.id = id;
    article.hidden = true;
    article.dataset.chapter = chapter;
    if (variant) article.classList.add(variant);
    const interior = element("div", "", "deck-interior");
    interior.append(element("p", chapter, "eyebrow"), element("h2", title));
    article.append(interior);
    sequence.append(article);
    return interior;
  }

  function topics(items) {
    for (const [id, title, lead, ...points] of items) {
      const content = slide(id, title);
      content.append(element("p", lead, "deck-lead"));
      if (points.length) {
        const list = element("ul", "", "deck-points");
        points.forEach(point => list.append(element("li", point)));
        content.append(list);
      }
    }
  }

  function figure(src, label) {
    const frame = element("figure", "", "deck-figure");
    const image = element("img");
    image.src = src;
    image.alt = label;
    image.loading = "lazy";
    image.decoding = "async";
    frame.append(image, element("figcaption", label));
    return frame;
  }

  function imageSlides(items) {
    for (const [id, title, src, label, note] of items) {
      const content = slide(id, title, "deck-slide-visual");
      const layout = element("div", "", "deck-evidence");
      layout.append(figure(src, label), element("p", note, "deck-lead"));
      content.append(layout);
    }
  }

  function table(headers, rows) {
    const wrap = element("div", "", "germ-table-wrap deck-table");
    const dataTable = element("table");
    const heading = dataTable.createTHead().insertRow();
    for (const text of headers) {
      const cell = element("th", text);
      cell.scope = "col";
      heading.append(cell);
    }
    const body = dataTable.createTBody();
    for (const [label, ...values] of rows) {
      const row = body.insertRow();
      const cell = element("th", label);
      cell.scope = "row";
      row.append(cell);
      values.forEach(value => { row.insertCell().textContent = value; });
    }
    wrap.append(dataTable);
    return wrap;
  }

  chapter = "Apertura y antecedentes";
  keep("apertura");
  topics([
    ["resumen-estudio", "Dos ensayos de bioestimulantes en algodón", "El trabajo estudia la germinación y el crecimiento vegetativo bajo condiciones controladas.", "Germinación: semillas envejecidas y sin envejecer.", "Crecimiento vegetativo: suelo pobre y suelo rico.", "Cuatro tratamientos en cada ensayo, incluido el testigo."],
    ["contexto-algodon", "El algodón en la producción regional", "En el norte argentino, el algodón sostiene actividades ligadas a la producción de fibra y a sus subproductos.", "La implantación y el establecimiento vegetativo son etapas distintas del cultivo.", "El ensayo registra respuestas tempranas en condiciones controladas."],
    ["contexto-implantacion", "La implantación empieza en la semilla", "La condición de la semilla puede cambiar la emergencia y el desarrollo inicial.", "El ensayo compara semillas envejecidas y sin envejecer bajo los mismos tratamientos.", "Las bandejas son la unidad de comparación."],
    ["contexto-suelo", "El ambiente de la raíz cambia con el suelo", "El ensayo en macetas distingue dos condiciones de suelo.", "La respuesta se examina dentro de cada suelo.", "Se registran por separado el crecimiento aéreo y el radical."],
    ["contexto-bioestimulantes", "Tratamientos evaluados", "La comparación incluye un tratamiento hormonal, aminoácidos, Trichoderma y un testigo.", "Los nombres y códigos del análisis siguen las planillas de resultados.", "El testigo es la referencia dentro de cada condición."],
    ["contexto-hormonal", "Tratamiento hormonal", "La respuesta al tratamiento se observa en las mismas variables que las del testigo.", "En germinación, se compara dentro de cada condición de la semilla.", "En macetas, se compara dentro de cada suelo."],
    ["contexto-aminoacidos", "Tratamiento con aminoácidos", "La biomasa seca y el área foliar permiten observar dimensiones distintas del crecimiento.", "El área foliar mide superficie proyectada.", "El peso seco mide masa y se informa por órgano."],
    ["contexto-trichoderma", "Tratamiento con Trichoderma", "El volumen radical y el peso seco de raíces se estudian como variables distintas.", "La comparación con el testigo se realiza dentro de cada suelo.", "El registro individual se conserva por código de maceta."]
  ]);
  keep("objetivos");

  chapter = "Materiales, métodos y lugar";
  topics([
    ["lugar-trabajo", "Lugar de realización", "Facultad de Ciencias Agrarias de la Universidad Nacional del Nordeste, Corrientes.", "Cátedra de Terapéutica Vegetal.", "Invernadero y laboratorio de Sanidad Vegetal."],
    ["materiales-unidades", "Bandejas y macetas", "Cada ensayo tiene su propia unidad experimental.", "Germinación: una bandeja de 50 semillas.", "Crecimiento vegetativo: una maceta identificada por bloque, fila y columna."],
    ["metodo-control", "Testigo y tratamientos", "El testigo acompaña las tres alternativas de tratamiento en cada combinación experimental.", "La comparación se conserva por estado de la semilla o por suelo, según el ensayo."],
    ["metodo-envejecimiento", "Dos condiciones de la semilla", "El envejecimiento se trató como un factor del diseño.", "Se observa la respuesta de cada tratamiento dentro de las semillas envejecidas.", "La misma comparación se realiza dentro de las semillas sin envejecer."],
    ["metodo-repeticiones", "Repeticiones en germinación", "Cuatro tratamientos × dos condiciones de semilla × tres repeticiones.", "Se registraron 24 bandejas por día de evaluación.", "Las mediciones de cada bandeja conservan su código de tratamiento, condición y repetición."],
    ["metodo-dia5", "Criterio del día 5", "Se registra la emergencia visible y se mide el eje visible según el criterio del primer recuento.", "El porcentaje se calcula sobre las semillas sembradas."],
    ["metodo-dia12", "Criterio del día 12", "El recuento separa plántulas de aspecto normal, dudosas y semillas sin emergencia.", "La longitud de raíz principal se obtiene de la submuestra medida.", "La emergencia visible reúne las categorías normal y dudosa."],
    ["metodo-altura", "Cómo se midió la altura final", "La altura corresponde a la distancia desde la línea real del sustrato hasta el último nudo.", "El nivel del sustrato se distingue del borde de la maceta.", "Las fotos se calibran con los puntos de referencia de cada planta."],
    ["metodo-area", "Cómo se estimó el área foliar", "La medida corresponde al área proyectada de una cara de las hojas.", "Se vinculan la foto original y los contornos con la misma maceta.", "El visor distingue la medición total y los grupos de hojas."],
    ["metodo-biomasa", "Peso seco por órgano", "La biomasa se informa para raíz, hojas, tallo y estructuras reproductivas.", "Los pesos secos están expresados en gramos.", "El peso seco total se analiza como variable propia."],
    ["metodo-reproduccion", "Nudos, pimpollos y flores", "Los registros reproductivos ubican las observaciones por nudo.", "Los pimpollos y las flores se distinguen en la ficha de cada maceta.", "El peso seco de esas estructuras es independiente del recuento."]
  ]);
  keep("germinacion-diseno");
  keep("crecimiento-diseno");
  imageSlides([
    ["mesada-completa", "Los tres bloques en la mesada", "vista_bloques_1_2_3.png", "Reconstrucción fotográfica de los bloques 1, 2 y 3", "La vista ubica las macetas dentro de su bloque en el invernadero."],
    ["mesada-bloque-1", "Bloque 1", "vista_bloque1.png", "Reconstrucción fotográfica del bloque 1", "Se identifica cada planta por fila y columna dentro del bloque."],
    ["mesada-bloque-2", "Bloque 2", "vista_bloque2.png", "Reconstrucción fotográfica del bloque 2", "El bloque 2 ocupa la posición intermedia en la mesada."],
    ["mesada-bloque-3", "Bloque 3", "vista_bloque3.png", "Reconstrucción fotográfica del bloque 3", "Las fotografías calibradas conservan la escala de cada planta en el visor."]
  ]);
  keep("crecimiento-mediciones");
  keep("germinacion-fotos");

  chapter = "Análisis estadístico";
  topics([
    ["estad-unidad", "Qué representa cada observación", "La unidad experimental determina qué observaciones se comparan.", "Las semillas de una bandeja forman parte de una repetición.", "Las macetas se identifican individualmente y están agrupadas en bloques."],
    ["estad-media", "Media por combinación", "Las medias se calculan dentro de cada combinación de tratamiento y condición.", "En germinación, las medias provienen de las tres bandejas.", "En el análisis vegetativo, se presentan por suelo."],
    ["estad-desvio", "Desvío estándar entre repeticiones", "El desvío estándar describe la dispersión de las mediciones alrededor de su media.", "Las tablas muestran media ± DE.", "Las barras de error señalan desvío estándar cuando así se indica."],
    ["estad-anova", "ANOVA del crecimiento vegetativo", "El modelo incluye bloque, suelo, tratamiento y la interacción suelo × tratamiento.", "El análisis se presenta por variable.", "Se informa la probabilidad asociada a cada efecto."],
    ["estad-bloques", "El bloque en el modelo", "El bloque recoge diferencias ligadas a la posición experimental.", "Cada tratamiento aparece bajo las dos condiciones de suelo.", "Las observaciones conservan su bloque de origen."],
    ["estad-interaccion", "Interacción suelo × tratamiento", "Una interacción indica que la diferencia entre tratamientos depende del suelo.", "En ese caso se examinan las comparaciones dentro de cada suelo.", "El peso seco de hojas y el de pimpollos y flores mostraron interacción en el análisis."],
    ["estad-duncan", "Cómo leer las letras de Duncan", "Las letras resumen comparaciones de medias dentro de un suelo y una variable.", "Los grupos con una letra en común no se separan según la prueba informada.", "La letra no se compara entre dos variables ni entre suelos."],
    ["estad-diagnostico", "Diagnóstico de los modelos", "Las gráficas de diagnóstico permiten examinar los residuos del modelo.", "El patrón de residuos orienta la interpretación del ANOVA y sus supuestos.", "Los diagnósticos forman parte del informe de resultados."]
  ]);

  chapter = "Resultados de germinación";
  ["germinacion-dia5", "germinacion-dia12", "germinacion-normalidad", "germinacion-longitud", "germinacion-resultados"].forEach(keep);
  for (const [treatment, , label] of treatments) {
    const content = slide("germ-datos-" + treatment, label + " · recuentos al día 5 y al día 12");
    const rows = seedStates.flatMap(([state, stateLabel]) => [1, 2, 3].map(rep => {
      const id = [treatment, state, rep].join("-");
      const first = GERMINACION[5][id], last = GERMINACION[12][id];
      return [stateLabel + " · R" + rep, format(first?.emergidas), format(last?.normales), format(last?.dudosas), format(last?.ng)];
    }));
    content.append(table(["Semilla y repetición", "Emergidas · día 5", "Normales · día 12", "Dudosas · día 12", "Sin emergencia · día 12"], rows),
      element("p", "Recuentos por bandeja de 50 semillas.", "nota"));
  }
  for (const [treatment, , label] of treatments) {
    for (const [state, stateLabel] of seedStates) {
      const rep = treatment === "bio3" && state === "sin" ? 3 : 1;
      const id = [treatment, state, rep].join("-");
      const first = GERMINACION[5][id], last = GERMINACION[12][id];
      const content = slide("germ-foto-" + id, label + " · " + stateLabel.toLowerCase() + " · R" + rep, "deck-slide-visual");
      const pair = element("div", "", "deck-photo-pair");
      pair.append(
        figure(first.foto, "Día 5 · " + format(first.emergencia) + " % de emergencia visible"),
        figure(last.foto, "Día 12 · " + format(last.normalidad) + " % de aspecto normal")
      );
      content.append(pair);
      const link = element("a", "Abrir las bandejas en el visor");
      link.href = "index.html?tratamiento=" + treatment + "&semilla=" + state + "&rep=" + rep + "#germinacion";
      content.append(link);
    }
  }

  chapter = "Resultados de crecimiento vegetativo";
  ["crecimiento-altura", "crecimiento-area", "crecimiento-raices", "crecimiento-biomasa", "crecimiento-peso-total", "crecimiento-resultados"].forEach(keep);
  imageSlides([
    ["resultado-area-fig", "Área foliar por suelo y tratamiento", "figura_area_foliar.png", "Comparación del área foliar registrada", "La superficie foliar se expresa en centímetros cuadrados."],
    ["resultado-volumen-fig", "Volumen de raíces", "figura_volumen_raices.png", "Volumen radical por suelo y tratamiento", "En suelo rico, Trichoderma registró 7,2 mL de volumen medio."],
    ["resultado-raiz-seca-fig", "Peso seco de raíces", "figura_peso_seco_raices.png", "Peso seco de raíces por suelo y tratamiento", "El peso seco de raíces se expresa en gramos y complementa el volumen radical."],
    ["resultado-hojas-fig", "Peso seco de hojas", "figura_peso_seco_hojas.png", "Peso seco foliar por suelo y tratamiento", "La interacción suelo × tratamiento se evalúa con el ANOVA de esta variable."],
    ["resultado-tallo-fig", "Peso seco de tallo", "figura_peso_seco_tallo.png", "Peso seco de tallo por condición experimental", "La gráfica conserva las comparaciones de cada suelo."],
    ["resultado-pimpollos-fig", "Peso seco de pimpollos y flores", "figura_peso_seco_pimpollos_flores.png", "Peso seco de las estructuras reproductivas", "El registro integra el peso de las estructuras reproductivas, en gramos."],
    ["resultado-total-fig", "Comparación del peso seco total", "figura_peso_seco_total.png", "Peso seco total en los dos suelos", "En suelo rico, las medias de aminoácidos y hormonal fueron 8,02 g y 7,81 g."],
    ["resultado-particion-fig", "Distribución de biomasa por órgano", "figura_composicion_biomasa.png", "Composición del peso seco por tratamiento y suelo", "Los componentes se observan juntos para reconocer qué órgano aporta más a la biomasa registrada."],
    ["resultado-correlacion-fig", "Correlaciones de Spearman", "figura_correlaciones_spearman.png", "Matriz de correlaciones del ensayo", "La correlación resume asociaciones entre variables medidas en las macetas."],
    ["resultado-diagnostico-fig", "Residuos de los modelos", "figura_diagnostico_modelos.png", "Diagnóstico de los modelos del informe", "Las gráficas acompañan la interpretación de los resultados del ANOVA."]
  ]);
  const effects = {SUELO:"Suelo", TRATAMIENTO:"Tratamiento", BLOQUE:"Bloque", "SUELO:TRATAMIENTO":"Suelo × tratamiento", Residuals:"Residuos"};
  for (const [id, variable, label] of [
    ["volumen", "Volumen raices(mL)", "Volumen de raíces"], ["raiz", "Raiz peso seco(g)", "Peso seco de raíces"],
    ["hojas", "Hojas peso seco(g)", "Peso seco de hojas"], ["tallo", "Tallo peso seco(g)", "Peso seco de tallo"],
    ["pimpollos", "Pimpollos/flor,Peso seco (g)", "Peso seco de pimpollos y flores"], ["total", "TOTAL PS(g)", "Peso seco total"]
  ]) {
    const content = slide("resultado-anova-" + id, "ANOVA · " + label.toLowerCase());
    const rows = bio.anova.filter(row => row.variable === variable).map(row => [
      effects[row.fuente] || row.fuente, String(row.gl ?? "—"), format(row.f),
      Number.isFinite(row.p) ? (row.p < .0001 ? "< 0,0001" : row.p.toLocaleString("es-AR", {maximumFractionDigits: 4})) : "—"
    ]);
    content.append(table(["Fuente", "gl", "F", "p"], rows), element("p", "Modelo con bloque, suelo, tratamiento e interacción suelo × tratamiento.", "nota"));
  }
  keep("crecimiento-fichas");

  chapter = "Discusión y conclusiones";
  keep("discusion");
  topics([
    ["discusion-emergencia", "Dos indicadores al día 12", "Las plántulas normales y dudosas cuentan como emergencia visible en el criterio del ensayo.", "La proporción de aspecto normal se informa aparte.", "La comparación fotográfica ayuda a revisar la clasificación de cada bandeja."],
    ["discusion-bandejas", "Variación entre bandejas", "Las medias de germinación se interpretan junto con la dispersión entre las tres repeticiones.", "Las tablas mantienen separadas las condiciones de la semilla.", "Los recuentos individuales se pueden rastrear hasta sus fotografías."],
    ["discusion-suelo-pobre", "Comparaciones en suelo pobre", "Para volumen radical y peso seco total, los cuatro tratamientos comparten la letra de Duncan.", "Estas comparaciones corresponden a las variables y al suelo indicados."],
    ["discusion-suelo-rico", "Comparaciones en suelo rico", "Trichoderma obtuvo la mayor media de volumen radical, 7,2 mL.", "Los tratamientos aminoácidos y hormonal obtuvieron las mayores medias de peso seco total."],
    ["discusion-interaccion", "Resultados que dependen del suelo", "El peso seco de hojas y de pimpollos y flores mostró interacción suelo × tratamiento.", "Las medias de esas variables se interpretan dentro de cada tipo de suelo."],
    ["alcance-ensayo", "Alcance de los resultados", "Los resultados describen germinación en bandejas y crecimiento vegetativo en macetas.", "Las comparaciones preservan los tratamientos, los suelos y los criterios de medición del ensayo."],
    ["conclusion-ensayo", "Conclusión del trabajo", "La respuesta a los tratamientos cambia según la variable y la condición de cultivo.", "En germinación, la emergencia visible y el aspecto normal aportan lecturas complementarias.", "En macetas, el volumen de raíces y el peso seco total destacaron tratamientos distintos en suelo rico."]
  ]);
  keep("resumen-resultados");

  chapter = "Referencias bibliográficas";
  const references = document.querySelectorAll("#bibliografia-tesis li");
  const groupedReferences = Array.from({length: 4}, (_, index) => [...references].slice(index * 4, (index + 1) * 4));
  groupedReferences.forEach((rows, index) => {
    const content = slide("bibliografia-" + (index + 1), "Bibliografía · " + (index + 1) + " de 4");
    const list = element("ol", "", "deck-references");
    list.start = index * 4 + 1;
    list.append(...rows.map(row => row.cloneNode(true)));
    content.append(list);
  });
  stage.replaceChildren(sequence);
})();
