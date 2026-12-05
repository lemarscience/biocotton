"use strict";

const get = id => document.getElementById("lab-" + id);
const baseUrl = "https://webr.r-wasm.org/v0.6.0/";
const choices = ["response", "treatment", "block", "stratum"];
const run = get("run");
let enginePromise;
let currentTable = false;
let imagePaths = [];
let previews = [];
let lastOutput = "";

function startR() {
  enginePromise ??= (async () => {
    const {WebR, ChannelType} = await import(baseUrl + "webr.mjs");
    const engine = new WebR({baseUrl, channelType: ChannelType.PostMessage});
    try {
      await engine.init();
      await engine.evalRVoid("imagenes <- character()");
      return engine;
    } catch (error) {
      engine.close();
      throw error;
    }
  })().catch(error => {
    enginePromise = undefined;
    throw new Error("No se pudo iniciar R. Si abriste el archivo directamente, probá desde el sitio o un servidor local. " + error.message);
  });
  return enginePromise;
}

async function task(message, action) {
  const controls = [...document.querySelectorAll(".lab-layout :is(input,select,button,textarea)")];
  const disabled = controls.map(control => control.disabled);
  controls.forEach(control => { control.disabled = true; });
  get("progress").hidden = false;
  get("status").textContent = enginePromise ? message : "Iniciando R en el navegador… La primera carga puede tardar unos segundos.";
  try {
    const engine = await startR();
    get("status").textContent = message;
    await action(engine);
    get("status").textContent = "Sesión de R activa.";
  } catch (error) {
    get("status").textContent = error.message;
  } finally {
    get("progress").hidden = true;
    controls.forEach((control, index) => { control.disabled = disabled[index]; });
    run.disabled = !currentTable || !get("response").options.length;
    get("download").disabled = !lastOutput;
  }
}

const rString = value => JSON.stringify(String(value));
const example = [
  "Suelo,Bloque,Tratamiento,Altura",
  ...["Pobre", "Rico"].flatMap((soil, s) =>
    [1,2,3].flatMap(block => ["Testigo","Hormonal","Aminoácidos","Trichoderma"].map((treatment, t) =>
      [soil,block,treatment,50 + s*8 + block + 4*t + ((t*block + s) % 5)].join(","))))
].join("\n");

async function loadTable(engine, bytes, format) {
  await engine.FS.writeFile("/tmp/lemarlab.csv", bytes);
  const csv = format === "semicolon" ? "read.csv2" : "read.csv";
  return importTable(engine, `${csv}("/tmp/lemarlab.csv", check.names = FALSE,
      fileEncoding = "UTF-8-BOM", na.strings = c("", "NA", "ND"))`);
}

async function importTable(engine, expression) {
  const info = await engine.evalR(`
    candidato <- ${expression}
    if (!nrow(candidato) || ncol(candidato) < 2L) stop("Se necesita una tabla con datos y al menos dos columnas.")
    if (anyDuplicated(names(candidato)) || any(!nzchar(names(candidato)))) stop("Cada columna necesita un encabezado único.")
    datos <- candidato
    c(as.character(nrow(datos)), names(datos), ifelse(vapply(datos, is.numeric, logical(1)), "numeric", "other"))
  `);
  let metadata;
  try { metadata = await info.toArray(); }
  finally { await engine.destroy(info); }
  const count = (metadata.length - 1) / 2;
  const columns = metadata.slice(1, 1 + count);
  for (const id of [...choices, "factor"]) {
    const select = get(id);
    select.replaceChildren();
    if (id === "factor") select.add(new Option("Elegí una columna", ""));
    if (id === "block" || id === "stratum") select.add(new Option(id === "block" ? "Sin bloque" : "Sin separar", ""));
    columns.forEach((column,index) => {
      if (id !== "response" || metadata[1+count+index] === "numeric") select.add(new Option(column, String(index+1)));
    });
    const suggested = {treatment:"tratamiento",block:"bloque",stratum:"suelo"}[id];
    const match = columns.findIndex(column => column.trim().toLowerCase() === suggested);
    if (match >= 0) select.value = String(match+1);
  }
  const reserved = new Set(choices.slice(1).map(id => get(id).value));
  const response = Array.from(get("response").options).find(option => !reserved.has(option.value));
  if (response) get("response").value = response.value;
  currentTable = true;
  get("data-status").textContent = metadata[0] + " filas · " + count + " columnas";
}

let workbook;
const isExcel = file => file && /\.xlsx?$/i.test(file.name);

async function prepareWorkbook(engine, file) {
  if (workbook?.file === file) return workbook.path;
  if (!await engine.evalRBoolean('requireNamespace("readxl", quietly = TRUE)')) {
    await engine.installPackages(["readxl"]);
  }
  const path = /\.xlsx$/i.test(file.name) ? "/tmp/tabla.xlsx" : "/tmp/tabla.xls";
  await engine.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()));
  const sheets = await engine.evalR(`readxl::excel_sheets(${rString(path)})`);
  try {
    const names = await sheets.toArray();
    if (!names.length) throw new Error("El libro no contiene hojas.");
    get("sheet").replaceChildren(...names.map(name => new Option(name, name)));
  } finally {
    await engine.destroy(sheets);
  }
  workbook = {file, path};
  get("sheet-field").hidden = false;
  return path;
}

get("file").onchange = () => {
  const file = get("file").files[0];
  workbook = undefined;
  get("sheet").replaceChildren();
  get("sheet-field").hidden = true;
  get("format-field").hidden = !!isExcel(file);
  if (isExcel(file)) task("Leyendo hojas de Excel…", engine => prepareWorkbook(engine, file));
};

get("load").onclick = () => {
  const file = get("file").files[0];
  if (!file) { get("status").textContent = "Elegí un archivo CSV o Excel."; return; }
  task("Cargando tabla en R…", async engine => {
    if (isExcel(file)) {
      const path = await prepareWorkbook(engine, file);
      const sheet = get("sheet").value;
      await importTable(engine, `as.data.frame(readxl::read_excel(${rString(path)}, sheet = ${rString(sheet)}, na = c("", "NA", "ND"), .name_repair = "minimal"))`);
      get("data-status").textContent += " · " + sheet;
    } else {
      await loadTable(engine, new Uint8Array(await file.arrayBuffer()), get("format").value);
    }
  });
};
get("example").onclick = () => task("Preparando datos de ejemplo…", async engine => {
  await loadTable(engine, new TextEncoder().encode(example), "comma");
  get("data-status").textContent += " · Datos simulados para practicar";
});

get("images").onchange = () => {
  const files = [...get("images").files];
  if (!files.length) return;
  task("Cargando imágenes…", async engine => {
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = "/tmp/lemarlab-" + (imagePaths.length + 1) + "-" + safeName;
      await engine.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()));
      await engine.evalRVoid("imagenes <- c(imagenes, " + rString(path) + ")");
      imagePaths.push(path);
      const url = URL.createObjectURL(file);
      previews.push(url);
      const figure = document.createElement("figure");
      const image = new Image();
      image.src = url;
      image.alt = file.name;
      const caption = document.createElement("figcaption");
      caption.textContent = file.name;
      figure.append(image, caption);
      get("gallery").append(figure);
    }
    get("image-status").textContent = imagePaths.length + " imágenes. Rutas disponibles en el vector imagenes.";
    get("images").value = "";
  });
};

get("method").onchange = () => {
  const factorial = get("method").value === "factorial";
  get("factor-field").hidden = !factorial;
  get("factor").required = factorial;
};

function analysisScript() {
  const indexes = choices.map(id => Number(get(id).value));
  const [response, treatment, block, stratum] = indexes;
  const method = get("method").value;
  const factor = method === "factorial" ? Number(get("factor").value) : 0;
  if (method === "factorial" && !factor) throw new Error("Elegí el segundo factor.");
  if (method === "kruskal" && block) throw new Error("Para Kruskal–Wallis, seleccioná «Sin bloque» si los grupos son independientes.");
  indexes.push(factor);
  const selected = indexes.filter(Boolean);
  if (new Set(selected).size !== selected.length) throw new Error("Elegí columnas diferentes para la variable, el tratamiento, el bloque y la condición.");
  const alpha = Number(get("alpha").value);
  const comparison = {
    duncan: ["duncan.test", "Duncan"],
    tukey: ["HSD.test", "Tukey"],
    lsd: ["LSD.test", "LSD de Fisher"]
  }[method];
  return `local({
  emitir <- function(tipo, ...) {
    campos <- vapply(list(...), function(x) utils::URLencode(as.character(x), reserved=TRUE, repeated=TRUE), "")
    cat(paste(c("@@lemarlab",tipo,campos),collapse="|"), "\\n", sep="")
  }
  cat("Variable:", names(datos)[${response}], "\\n")
  condicion <- ${stratum ? "factor(datos[[" + stratum + "]])" : 'factor(rep("Todos los registros", nrow(datos)))'}
  tabla <- data.frame(y = datos[[${response}]], tratamiento = factor(datos[[${treatment}]]),
    bloque = ${block ? "factor(datos[[" + block + "]])" : "1L"},
    factorB = ${factor ? "factor(datos[[" + factor + "]])" : "1L"}, condicion)
  tabla$fila <- seq_len(nrow(datos))
  tabla <- tabla[complete.cases(tabla) & is.finite(tabla$y), , drop = FALSE]
  if (!nrow(tabla)) stop("No quedan observaciones completas.")
  ajuste <- function(grupo) {
    grupo <- droplevels(grupo)
    variable <- names(datos)[${response}]
    agrupacion <- ${factor ? 'interaction(grupo$tratamiento, grupo$factorB, sep=" × ", drop=TRUE)' : 'grupo$tratamiento'}
    muestras <- split(grupo$y, agrupacion)
    if (nlevels(grupo$tratamiento) < 2) stop("Se requieren al menos dos tratamientos.")
    ${factor ? 'if (nlevels(grupo$factorB) < 2 || any(table(grupo$tratamiento,grupo$factorB)==0)) stop("El factorial requiere al menos dos niveles por factor y todas las combinaciones A × B.")' : ""}
    resumen <- t(vapply(muestras, function(x) c(n=length(x), media=mean(x),
      DE=sd(x), EE=sd(x)/sqrt(length(x)), mediana=median(x),
      min=min(x), max=max(x), RIC=IQR(x)), numeric(8)))
    print(round(resumen, 3))
    if (${method === "kruskal" ? "TRUE" : "FALSE"}) {
      if (length(unique(grupo$y)) < 2L) stop("Kruskal–Wallis requiere variación en la respuesta.")
      prueba <- kruskal.test(y ~ tratamiento, data=grupo)
      print(prueba)
      emitir("prueba",nivel,"Kruskal–Wallis",prueba$parameter,prueba$statistic,prueba$p.value,${alpha})
      boxplot(muestras, main=paste("Kruskal–Wallis ·", nivel), ylab=variable, col="#cae0ee")
      return(invisible(NULL))
    }
    boxplot(muestras, main=paste("Distribución ·", nivel), ylab=variable, col="#cae0ee")
    stripchart(muestras, vertical=TRUE, method="stack", main=paste("Observaciones ·", nivel),
      ylab=variable, pch=16, col="#19557a")
    hist(grupo$y, main=paste("Histograma ·", nivel), xlab=variable, col="#9bc6de")
    tonos <- hcl.colors(length(muestras), "Dark 3")
    plot(range(grupo$y), c(0,1), type="n", main=paste("Distribución acumulada ·", nivel),
      xlab=variable, ylab="Proporción acumulada")
    for (j in seq_along(muestras)) lines(ecdf(muestras[[j]]), col=tonos[j], lwd=2, do.points=FALSE)
    legend("bottomright", legend=names(muestras), col=tonos, lty=1, cex=.7)
    if (any(is.finite(resumen[,"DE"]))) {
      dotchart(resumen[,"DE"], labels=rownames(resumen), main=paste("Desvío por tratamiento ·", nivel),
        xlab=paste("Desvío estándar de", variable), pch=16, color="#19557a")
    }
    medias <- resumen[, "media"]
    ee <- resumen[, "EE"]
    plot(seq_along(muestras), medias, ylim=range(c(medias,medias-ee,medias+ee),finite=TRUE),
      xaxt="n", xlab="Tratamiento", ylab=variable, main=paste("Media ± EE ·", nivel), pch=19)
    axis(1, at=seq_along(muestras), labels=names(muestras))
    i <- which(is.finite(ee) & ee > 0)
    if (length(i)) arrows(i, medias[i]-ee[i], i, medias[i]+ee[i], angle=90, code=3, length=.05)

    titulo <- function(texto) paste(texto, "·", nivel)
    barplot(lengths(muestras), col=tonos, ylab="Observaciones válidas", main=titulo("Tamaño de muestra"))
    probs <- seq(0, 1, length.out=21)
    cuantiles <- vapply(muestras, quantile, numeric(length(probs)), probs=probs, names=FALSE)
    matplot(probs, cuantiles, type="l", lty=1, col=tonos, xlab="Probabilidad", ylab=variable,
      main=titulo("Cuantiles por tratamiento"))
    legend("topleft", names(muestras), lty=1, col=tonos, cex=.7)
    aptas <- which(vapply(muestras, function(x) length(unique(x)) > 1, logical(1)))
    if (length(aptas)) {
      dens <- lapply(muestras[aptas], density)
      plot(range(unlist(lapply(dens, "[[", "x"))), c(0,max(unlist(lapply(dens,"[[","y")))),
        type="n", main=titulo("Densidades"), xlab=variable, ylab="Densidad estimada")
      for (k in seq_along(dens)) lines(dens[[k]], col=tonos[aptas[k]], lwd=2)
      legend("topright",names(dens),col=tonos[aptas],lty=1,cex=.7)
      plot(seq_along(muestras), medias, type="n", axes=FALSE, xlim=c(.5,length(muestras)+.5),
        ylim=range(grupo$y), xlab="Tratamiento", ylab=variable, main=titulo("Violines y medianas"))
      axis(1, at=seq_along(muestras), labels=names(muestras)); axis(2); box()
      for (k in seq_along(dens)) {
        j <- aptas[k]; curva <- dens[[k]]; dentro <- curva$x >= min(muestras[[j]]) & curva$x <= max(muestras[[j]])
        ancho <- .35 * curva$y[dentro] / max(curva$y)
        polygon(c(j-ancho,rev(j+ancho)),c(curva$x[dentro],rev(curva$x[dentro])),col=tonos[j],border=NA)
      }
      points(seq_along(muestras), resumen[,"mediana"],pch=18)
    }
    if (length(unique(grupo$bloque)) > 1)
      interaction.plot(grupo$bloque, grupo$tratamiento, grupo$y, type="b", col=tonos,
        xlab="Bloque", ylab=paste("Media de", variable), trace.label="Tratamiento", main=titulo("Perfil por bloque"))
    otras <- setdiff(which(vapply(datos,is.numeric,logical(1))), c(${indexes.join(",")}))
    for (columna in otras) {
      x <- datos[[columna]][grupo$fila]
      ok <- is.finite(x)
      if (length(unique(x[ok])) < 2) next
      plot(x[ok], grupo$y[ok], col=tonos[as.integer(grupo$tratamiento[ok])], pch=16,
        main=titulo("Dispersión"), xlab=names(datos)[columna], ylab=variable)
      legend("topright",names(muestras),pch=16,col=tonos,cex=.7)
    }
    if (nlevels(grupo$tratamiento) < 2) stop("Se requieren al menos dos tratamientos.")
    ${block ? 'if (nlevels(grupo$bloque) < 2) stop("Se requieren al menos dos bloques.")' : ""}
    modelo <- aov(y ~ ${block ? "bloque + " : ""}tratamiento${factor ? " * factorB" : ""}, data = grupo)
    if (df.residual(modelo) < 1 || anyNA(coef(modelo))) stop("El diseño no permite estimar todos los efectos y el error residual.")
    cat("Observaciones:", nrow(grupo), "\\n")
    print(summary(modelo))
    tabla_anova <- anova(modelo)
    for (i in seq_len(nrow(tabla_anova))) {
      termino <- trimws(rownames(tabla_anova)[i])
      ${factor ? `termino <- switch(termino, tratamiento=names(datos)[${treatment}], factorB=names(datos)[${factor}],
        "tratamiento:factorB"=paste(names(datos)[${treatment}], "×", names(datos)[${factor}]), termino)` : ""}
      emitir("prueba",nivel,termino,tabla_anova[i,"Df"],tabla_anova[i,"F value"],tabla_anova[i,"Pr(>F)"],${alpha})
    }
    if (${factor ? 'length(unique(as.vector(table(grupo$bloque, grupo$tratamiento, grupo$factorB)))) > 1' : 'FALSE'}) {
      cat("Diseño desbalanceado: el ANOVA usa sumas de cuadrados secuenciales (tipo I).\\n")
      emitir("aviso",nivel,"Diseño desbalanceado. El ANOVA usa sumas de cuadrados secuenciales (tipo I).")
    }
    residuos <- residuals(modelo)
    cat("\\nSupuestos del ANOVA · alfa = ${alpha}\\n")
    informar <- function(nombre, estadistico, p) {
      emitir("supuesto",nivel,nombre,"",estadistico,p,${alpha})
      cat(nombre, " = ", signif(estadistico,4), " · p = ", format.pval(p,digits=4), " · ",
        if (p < ${alpha}) "se rechaza H0" else "sin evidencia para rechazar H0", "\\n", sep="")
    }
    if (length(residuos) >= 3L && length(residuos) <= 5000L && sd(residuos) > 0) {
      normalidad <- shapiro.test(residuos)
      informar("Shapiro-Wilk de residuos · W", normalidad$statistic, normalidad$p.value)
    } else {
      cat("Shapiro-Wilk: se requieren de 3 a 5000 residuos con variación.\\n")
      emitir("aviso",nivel,"Shapiro–Wilk requiere de 3 a 5000 residuos con variación.")
    }

    ${block ? 'base_levene <- residuos; cat("Levene sobre residuos con ajuste por bloque (p orientativo).\\n")' : 'base_levene <- grupo$y'}
    ${block ? 'emitir("aviso",nivel,"Levene sobre los residuos ajustados por bloque se interpreta como diagnóstico orientativo.")' : ""}
    desviacion <- abs(base_levene - ave(base_levene, agrupacion, FUN=median))
    homogeneidad <- anova(lm(desviacion ~ agrupacion))
    p_levene <- homogeneidad["agrupacion","Pr(>F)"]
    if (all(lengths(muestras) >= 2L) && is.finite(p_levene)) {
      informar("Levene centrado en la mediana · F", homogeneidad["agrupacion","F value"], p_levene)
    } else {
      cat("Levene: dispersión no estimable o menos de dos observaciones por grupo.\\n")
      emitir("aviso",nivel,"Levene no disponible. Revisá la dispersión y el tamaño de los grupos.")
    }

    ${comparison ? `
    cat("\\nComparación de medias · ${comparison[1]} · alfa = ${alpha}\\n")
    p_tratamiento <- anova(modelo)["tratamiento","Pr(>F)"]
    if (deviance(modelo) <= 0 || !is.finite(p_tratamiento)) {
      cat("La comparación requiere varianza residual positiva.\\n")
    } else if (${block ? 'length(unique(as.vector(table(grupo$bloque, grupo$tratamiento)))) != 1L' : 'FALSE'}) {
      cat("La comparación de estas medias requiere igual número de observaciones en cada combinación de bloque y tratamiento.\\n")
    } else if (${method === "lsd" ? `p_tratamiento > ${alpha}` : 'FALSE'}) {
      cat("LSD protegido: el ANOVA del tratamiento no es significativo.\\n")
    } else {
      grupos <- agricolae::${comparison[0]}(modelo, "tratamiento", alpha=${alpha}, group=TRUE)$groups
      if (!is.null(grupos)) {
        print(grupos)
        cat("Los tratamientos con alguna letra en común no difieren según esta prueba.\\n")
        letras <- as.character(grupos[rownames(resumen),"groups"])
        for (j in seq_along(medias))
          emitir("media",nivel,names(muestras)[j],medias[j],letras[j],variable,"${comparison[1]}",${alpha})
        limites <- range(c(0,medias))
        margen <- max(diff(limites)*.15, .Machine$double.eps)
        posiciones <- barplot(medias, col=tonos, names.arg=names(muestras),
          ylim=c(limites[1],limites[2]+margen), ylab=variable, main=titulo("Medias por tratamiento"),
          sub=paste("${comparison[1]} · alfa =", ${alpha}))
        text(posiciones, pmax(medias,0), labels=letras, pos=3, font=2)
      }
    }
    ` : ""}
    plot(fitted(modelo), residuos, main=paste("Residuos ·", nivel),
      xlab="Valores ajustados", ylab="Residuos", pch=16)
    abline(h=0, lty=2)
    plot(fitted(modelo), grupo$y, main=titulo("Observado y ajustado"), xlab="Valor ajustado", ylab=variable, pch=16)
    abline(a=0,b=1,lty=2)
    hist(residuos, main=titulo("Distribución de residuos"), xlab="Residuo", col="#9bc6de")
    boxplot(residuos ~ agrupacion, main=titulo("Residuos por grupo"), xlab="Grupo", ylab="Residuo", col=tonos)
    abline(h=0,lty=2)
    cook <- cooks.distance(modelo)
    if (any(is.finite(cook))) {
      plot(which(is.finite(cook)), cook[is.finite(cook)], type="h", main=paste("Influencia ·", nivel),
        xlab="Observación en el ajuste", ylab="Distancia de Cook")
    }
    qqnorm(residuos, main=paste("Q-Q normal ·", nivel))
    if (length(unique(residuos)) > 1L) qqline(residuos)
  }
  for (nivel in levels(droplevels(tabla$condicion))) {
    cat("\\n", nivel, "\\n", sep = "")
    tryCatch(ajuste(tabla[tabla$condicion == nivel, , drop = FALSE]),
      error = function(error) {
        cat("Análisis no disponible:", conditionMessage(error), "\\n")
        emitir("aviso",nivel,conditionMessage(error))
      })
  }
})`;
}

const formatResult = new Intl.NumberFormat("es-AR", {maximumSignificantDigits: 5});

function resultTable(headers, rows) {
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    head.append(th);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value;
  }
  return table;
}

function meansVector(rows, level) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  function draw(tag, attrs, label) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (label !== undefined) node.textContent = label;
    svg.append(node);
  }
  const width = Math.max(600, rows.length * 82 + 80);
  const values = rows.map(row => Number(row[1]));
  const min = Math.min(0,...values);
  const max = Math.max(0,...values);
  const range = max-min || 1;
  const y = value => 245 - (value-min)/range*165;
  svg.setAttribute("viewBox", "0 0 " + width + " 385");
  svg.setAttribute("font-family", "sans-serif");
  svg.setAttribute("font-size", "13");
  draw("rect",{width,height:385,fill:"white"});
  draw("text",{x:20,y:25,"font-size":16,"font-weight":"bold"}, "Medias · " + level);
  draw("text",{x:20,y:46}, rows[0][3] + " · " + rows[0][4] + " · α = " + formatResult.format(rows[0][5]));
  draw("line",{x1:45,x2:width-20,y1:y(0),y2:y(0),stroke:"#47606e"});
  const step = (width-72)/rows.length;
  rows.forEach(([label,,letters], i) => {
    const x = 46 + step*(i+.5);
    const top = y(Math.max(0,values[i]));
    draw("rect",{x:x-22,y:top,width:44,height:Math.abs(y(values[i])-y(0)),fill:"#24688a"});
    draw("text",{x,y:top-8,"text-anchor":"middle","font-weight":"bold"}, letters + " · " + formatResult.format(values[i]));
    draw("text",{x,y:260,transform:"rotate(38 "+x+" 260)"}, label.length > 24 ? label.slice(0,23)+"…" : label);
  });
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  const link = document.createElement("a");
  link.href = url;
  link.download = "medias-lemarlab.svg";
  link.textContent = "Descargar gráfico SVG";
  return link;
}

function renderSummary(records) {
  const output = get("summary");
  output.replaceChildren();
  const groups = new Map();
  for (const [type,level,...values] of records) {
    if (!groups.has(level)) groups.set(level, {prueba:[], supuesto:[], aviso:[], media:[]});
    groups.get(level)[type]?.push(values);
  }
  const number = value => value && Number.isFinite(Number(value)) ? formatResult.format(value) : "—";
  for (const [level, group] of groups) {
    const section = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = level;
    section.append(title);
    for (const [type,label] of [["prueba","Pruebas del modelo"],["supuesto","Diagnóstico de supuestos"]]) {
      const data = group[type];
      if (!data.length) continue;
      const table = resultTable(["Prueba o efecto","gl","Estadístico","p"], data.map(
        ([name,df,stat,p]) => [name,number(df),number(stat),number(p)]
      ));
      const caption = table.createCaption();
      caption.textContent = label;
      data.forEach((row,i) => {
        if (!Number.isFinite(Number(row[3])) || Number(row[3]) >= Number(row[4])) return;
        const cell = table.tBodies[0].rows[i].cells[3];
        cell.className = type === "supuesto" ? "lab-warning" : "lab-significant";
        cell.append(type === "supuesto" ? " · Revisar supuesto" : " · Significativo");
      });
      section.append(table);
    }
    for (const [message] of group.aviso) {
      const note = document.createElement("p");
      note.className = "lab-warning";
      note.textContent = message;
      section.append(note);
    }
    if (group.media.length) {
      const table = resultTable(["Tratamiento","Media","Grupo"], group.media.map(
        ([name,mean,letters]) => [name,number(mean),letters]
      ));
      const caption = table.createCaption();
      caption.textContent = group.media[0][4] + " · Letras de significancia";
      section.append(table, meansVector(group.media,level));
    }
    output.append(section);
  }
}

async function evaluate(engine, script, installPosthoc = false) {
  if (installPosthoc && !(await engine.evalRBoolean('requireNamespace("agricolae", quietly = TRUE)'))) {
    get("status").textContent = "Preparando las pruebas de comparación de medias…";
    await engine.installPackages(["agricolae"]);
    if (!(await engine.evalRBoolean('requireNamespace("agricolae", quietly = TRUE)'))) throw new Error("No se pudo instalar agricolae. Podés ejecutar ANOVA y volver a intentar la comparación.");
  }
  const shelter = await new engine.Shelter();
  try {
    const capture = await shelter.captureR(script, {withAutoprint: true, captureGraphics: true});
    const lines = capture.output.map(item => typeof item.data === "string" ? item.data : "").filter(Boolean).join("\n").split(/\r?\n/);
    const records = [];
    lastOutput = lines.filter(line => {
      if (!line.startsWith("@@lemarlab|")) return true;
      try { records.push(line.split("|").slice(1).map(decodeURIComponent)); }
      catch { return true; }
      return false;
    }).join("\n");
    renderSummary(records);
    get("console").open = !records.length;
    get("output").textContent = lastOutput || "La ejecución terminó sin salida de texto.";
    get("plots").replaceChildren(...capture.images.map((bitmap, index) => {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.setAttribute("aria-label", "Gráfico generado en R");
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      const title = "Gráfico " + (index + 1);
      const png = canvas.toDataURL("image/png");
      const figure = document.createElement("figure");
      const open = document.createElement("a");
      open.href = png;
      open.title = "Ampliar " + title.toLowerCase();
      const image = new Image();
      image.alt = title + " generado en R";
      image.src = png;
      open.append(image);
      const caption = document.createElement("figcaption");
      const download = document.createElement("a");
      download.href = png;
      download.download = "grafico-R-" + (index + 1) + ".png";
      download.textContent = "PNG ↓";
      download.setAttribute("aria-label", "Descargar " + title.toLowerCase() + " en PNG");
      caption.append(title, download);
      figure.append(open, caption);
      return figure;
    }));
  } finally {
    await shelter.purge();
  }
}

get("form").onsubmit = event => {
  event.preventDefault();
  task("Ejecutando el análisis…", async engine => {
    const script = analysisScript();
    get("code").value = script;
    await evaluate(engine, script, ["duncan","tukey","lsd"].includes(get("method").value));
  });
};
get("run-code").onclick = () => task("Ejecutando el código R…", engine => evaluate(engine, get("code").value));

function download(name, contents) {
  const url = URL.createObjectURL(new Blob([contents], {type:"text/plain;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
get("download").onclick = () => download("lemarlab-resultados.txt", lastOutput);
get("download-code").onclick = () => download("lemarlab-analisis.R", get("code").value);
window.addEventListener("pagehide", event => {
  if (!event.persisted) previews.forEach(url => URL.revokeObjectURL(url));
});
