"use strict";

const get = id => document.getElementById("lab-" + id);
const baseUrl = "https://webr.r-wasm.org/v0.6.0/";
const choices = ["response", "treatment", "block", "stratum"];
const run = get("run");
let enginePromise;
let currentTable = false;
let taskBusy = false;
let tableColumns = [], tableClasses = [];
let tableRows = 0, sheetPage = 0;
const sheetSize = 20, sheetEdits = new Map();
let imagePaths = [];
let previews = [];
let lastOutput = "";

function startR() {
  enginePromise ??= (async () => {
    const {WebR, ChannelType} = await import(baseUrl + "webr.mjs");
    const engine = new WebR({baseUrl, channelType: ChannelType.PostMessage});
    let initializationTimeout;
    try {
      await Promise.race([
        engine.init(),
        new Promise((_, reject) => {
          initializationTimeout = setTimeout(() => reject(new Error("Se agotó la espera del motor de R. Revisá la conexión y volvé a intentar.")),60000);
        })
      ]);
      await engine.evalRVoid("imagenes <- character()");
      return engine;
    } catch (error) {
      engine.close();
      throw error;
    } finally {
      clearTimeout(initializationTimeout);
    }
  })().catch(error => {
    enginePromise = undefined;
    throw new Error("No se pudo iniciar R. Si abriste el archivo directamente, probá desde el sitio o un servidor local. " + error.message);
  });
  return enginePromise;
}

async function task(message, action) {
  taskBusy = true;
  cancelSheetDeletion();
  scheduleUnitPreview();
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
    run.disabled = !currentTable || !get("response").options.length || sheetEdits.size > 0;
    syncSheetButtons();
    get("download").disabled = !lastOutput;
    taskBusy = false;
    syncStructureButtons();
    scheduleUnitPreview();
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
  await engine.FS.writeFile("/tmp/tagolab.csv", bytes);
  const csv = format === "semicolon" ? "read.csv2" : "read.csv";
  return importTable(engine, `${csv}("/tmp/tagolab.csv", check.names = FALSE,
      fileEncoding = "UTF-8-BOM", na.strings = c("", "NA", "ND"))`);
}

async function importTable(engine, expression, structure) {
  const info = await engine.evalR(`
    candidato <- ${expression}
    if (!nrow(candidato) || ncol(candidato) < 2L) stop("Se necesita una tabla con datos y al menos dos columnas.")
    if (anyDuplicated(names(candidato)) || any(!nzchar(names(candidato)))) stop("Cada columna necesita un encabezado único.")
    datos <- candidato
    c(as.character(nrow(datos)), names(datos), ifelse(vapply(datos, is.numeric, logical(1)), "numeric", "other"),
      vapply(datos, function(x) class(x)[1], ""))
  `);
  let metadata;
  try { metadata = await info.toArray(); }
  finally { await engine.destroy(info); }
  const count = (metadata.length - 1) / 3;
  const columns = metadata.slice(1, 1 + count);
  tableColumns = columns;
  tableClasses = metadata.slice(1 + 2 * count);
  tableRows = Number(metadata[0]);
  sheetPage = structure ? Math.max(0, Math.min(structure.page, Math.ceil(tableRows / sheetSize) - 1)) : 0;
  sheetEdits.clear();
  for (const id of [...choices, "factor", "plot-id", "unit-column"]) {
    const select = get(id);
    select.replaceChildren();
    if (["factor", "plot-id", "unit-column"].includes(id)) select.add(new Option("Elegí una columna", ""));
    if (id === "block" || id === "stratum") select.add(new Option(id === "block" ? "Sin bloque" : "Sin separar", ""));
    columns.forEach((column,index) => {
      if (id !== "response" || metadata[1+count+index] === "numeric") select.add(new Option(column, String(index+1)));
    });
    const suggested = {treatment:"tratamiento",block:"bloque"}[id];
    const match = columns.findIndex(column => column.trim().toLowerCase() === suggested);
    if (match >= 0) select.value = String(match+1);
  }
  get("unit-mode").value = "";
  get("unit-aggregate").checked = false;
  get("method").onchange();
  const reserved = new Set(choices.slice(1).map(id => get(id).value));
  const response = Array.from(get("response").options).find(option => !reserved.has(option.value));
  if (response) get("response").value = response.value;
  get("batch").replaceChildren(...Array.from(get("response").options, option => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = option.value;
    label.append(input,option.text);
    return label;
  }));
  get("batch-count").textContent = "";
  get("batch").closest("details").open = false;
  if (structure) restoreSheetAnalysis(structure.state);
  currentTable = true;
  get("data-status").textContent = metadata[0] + " filas · " + count + " columnas";
  get("sheet-preview").hidden = false;
  get("sheet-status").textContent = "";
  await renderSheet(engine);
}

function syncSheetButtons() {
  get("sheet-prev").disabled = sheetPage === 0;
  get("sheet-next").disabled = (sheetPage + 1) * sheetSize >= tableRows;
  get("sheet-apply").disabled = get("sheet-reset").disabled = !sheetEdits.size;
  get("sheet-export").disabled = !currentTable || !!sheetEdits.size;
  syncStructureButtons();
}

async function renderSheet(engine) {
  const first = sheetPage * sheetSize + 1;
  const last = Math.min(first + sheetSize - 1, tableRows);
  const cols = tableColumns.length;
  const vector = await engine.evalR(`unlist(lapply(seq.int(${first},${last}), function(i)
    vapply(datos, function(x) if (is.na(x[i])) "" else as.character(x[i]), "")), use.names=FALSE)`);
  let cells;
  try { cells = await vector.toArray(); } finally { await engine.destroy(vector); }
  const table = get("sheet-table");
  table.replaceChildren();
  const header = table.createTHead().insertRow();
  for (const name of ["Registro", ...tableColumns]) {
    const th = document.createElement("th"); th.scope = "col"; th.textContent = name; header.append(th);
  }
  const body = table.createTBody();
  for (let row = first; row <= last; row++) {
    const tr = body.insertRow();
    const th = document.createElement("th"); th.scope = "row"; th.textContent = row; tr.append(th);
    for (let j = 0; j < cols; j++) {
      const col = j + 1, key = row + ":" + col, cls = tableClasses[j];
      const value = cells[(row - first) * cols + j], cell = tr.insertCell();
      if (!["numeric","integer","character","logical"].includes(cls)) {
        cell.textContent = value;
        cell.title = "Solo lectura (" + cls + ")";
        continue;
      }
      const input = document.createElement("input");
      input.type = "text";
      input.value = sheetEdits.get(key)?.value ?? value;
      input.spellcheck = false;
      if (["numeric","integer"].includes(cls)) input.inputMode = "decimal";
      input.setAttribute("aria-label", tableColumns[j] + ", registro " + row);
      input.oninput = () => {
        if (input.value === value) sheetEdits.delete(key);
        else sheetEdits.set(key, {row, col, value:input.value});
        get("sheet-status").textContent = sheetEdits.size ? sheetEdits.size + " cambios pendientes." : "";
        run.disabled = !!sheetEdits.size || !get("response").options.length;
        syncSheetButtons();
        scheduleUnitPreview();
      };
      cell.append(input);
    }
  }
  get("sheet-page").textContent = first + "–" + last + " de " + tableRows;
  populateStructureSelectors(first,last);
}
function navigateSheet(step) {
  task("Mostrando registros…", async engine => {
    const next = sheetPage + step;
    if (next < 0 || next * sheetSize >= tableRows) return;
    const previous = sheetPage;
    sheetPage = next;
    try { await renderSheet(engine); } catch (e) { sheetPage = previous; throw e; }
  });
}
get("sheet-prev").onclick = () => navigateSheet(-1);
get("sheet-next").onclick = () => navigateSheet(1);
get("sheet-reset").onclick = () => task("Descartando cambios pendientes…", async engine => {
  sheetEdits.clear();
  await renderSheet(engine);
  get("sheet-status").textContent = "No quedan cambios pendientes.";
});
get("sheet-apply").onclick = () => task("Validando cambios de la tabla…", async engine => {
  const values = Array.from(sheetEdits.values(), ({row,col,value}) => {
    const cls = tableClasses[col-1], clean = value.trim();
    let literal = "NA";
    if (clean) {
      if (["numeric","integer"].includes(cls)) {
        const normalized = clean.replace(",", ".");
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized) || !Number.isFinite(Number(normalized)))
          throw new Error("Registro " + row + ", " + tableColumns[col-1] + ": ingresá un número válido.");
        literal = String(Number(normalized));
      } else if (cls === "logical") {
        if (!/^(?:true|false|verdadero|falso)$/i.test(clean)) throw new Error("Registro " + row + ", " + tableColumns[col-1] + ": ingresá Verdadero o Falso.");
        literal = /^(true|verdadero)$/i.test(clean) ? "TRUE" : "FALSE";
      } else literal = rString(value);
    }
    return `copia[[${col}]][${row}] <- ${literal}`;
  });
  await engine.evalRVoid('datos <- local({ copia <- datos;\n' + values.join('\n') + '\ncopia })');
  sheetEdits.clear();
  await renderSheet(engine);
  get("sheet-status").textContent = "Cambios aplicados a la tabla de esta sesión.";
  get("data-status").textContent = tableRows + " filas · " + tableColumns.length + " columnas · editada en sesión";
});


const sheetSelectionFields = [...choices,"factor","plot-id","unit-column"];
function rememberSheetAnalysis() {
  return {
    fields: Object.fromEntries(sheetSelectionFields.map(id => [id,tableColumns[Number(get(id).value)-1]])),
    mode: get("unit-mode").value,
    aggregate: get("unit-aggregate").checked,
    batch: Array.from(get("batch").querySelectorAll(":checked"), input => tableColumns[Number(input.value)-1]),
    batchOpen: get("batch").closest("details").open
  };
}
function restoreSheetAnalysis(state) {
  get("unit-mode").value = state.mode;
  get("unit-aggregate").checked = state.aggregate;
  const assign = () => sheetSelectionFields.forEach(id => {
    const col = tableColumns.indexOf(state.fields[id]);
    get(id).value = col >= 0 ? String(col+1) : "";
  });
  assign();
  get("method").onchange();
  assign(); // No sustituir en silencio una columna que se acaba de borrar.
  for (const input of get("batch").querySelectorAll("input")) input.checked = state.batch.includes(tableColumns[Number(input.value)-1]);
  get("batch").closest("details").open = state.batchOpen;
  get("batch").onchange();
}

function populateStructureSelectors(first,last) {
  const rows = get("sheet-row"), cols = get("sheet-col");
  const previous = rows.value, previousCol = cols.value;
  rows.replaceChildren(...Array.from({length: last-first+1}, (_,i) => new Option("Fila " + (first+i), String(first+i))),new Option("Al final","end"));
  cols.replaceChildren(...tableColumns.map(name => new Option(name,name)),new Option("Al final",""));
  if ([...rows.options].some(option => option.value === previous)) rows.value = previous;
  cols.value = tableColumns.includes(previousCol) ? previousCol : "";
}
function syncStructureButtons() {
  const unavailable = !currentTable || !!sheetEdits.size || taskBusy;
  for (const id of ["sheet-row","sheet-col","sheet-col-name","sheet-col-type","sheet-row-add","sheet-col-add"]) get(id).disabled = unavailable;
  get("sheet-row-del").disabled = unavailable || tableRows <= 1 || !/^[0-9]+$/.test(get("sheet-row").value);
  get("sheet-col-del").disabled = unavailable || tableColumns.length <= 2 || !tableColumns.includes(get("sheet-col").value);
}

function editSheetStructure(expression, message, page = sheetPage, after) {
  if (sheetEdits.size || taskBusy || !currentTable) return;
  const state = rememberSheetAnalysis();
  task("Actualizando la tabla…", async engine => {
    try { await importTable(engine,expression,{state,page}); }
    catch (error) { get("sheet-status").textContent = error.message; throw error; }
    after?.();
    get("data-status").textContent += " · editada en sesión";
    get("sheet-status").textContent = message;
  });
}
let pendingSheetDeletion;
function cancelSheetDeletion() {
  pendingSheetDeletion = undefined;
  get("sheet-delete-confirm").hidden = true;
}
function confirmSheetDeletion(question, action) {
  pendingSheetDeletion = action;
  get("sheet-delete-prompt").textContent = question + " El archivo original no cambia.";
  get("sheet-delete-confirm").hidden = false;
  get("sheet-delete-yes").focus();
}
get("sheet-delete-no").onclick = cancelSheetDeletion;
get("sheet-delete-yes").onclick = () => {
  const action = pendingSheetDeletion;
  cancelSheetDeletion();
  action?.();
};
get("sheet-row").onchange = get("sheet-col").onchange = () => {
  cancelSheetDeletion();
  syncStructureButtons();
};
get("sheet-row-add").onclick = () => {
  const row = get("sheet-row").value === "end" ? tableRows+1 : Number(get("sheet-row").value);
  if (!Number.isSafeInteger(row) || row < 1 || row > tableRows+1) return;
  const expr = 'local({ i <- seq_len(nrow(datos)); d <- datos[c(i[i < ' + row + '], NA_integer_, i[i >= ' + row + ']),,drop=FALSE]; rownames(d)<-NULL; d })';
  editSheetStructure(expr,"Se insertó una fila vacía en la posición " + row + ".",Math.floor((row-1)/sheetSize), () => { get("sheet-row").value = String(row); });
};
get("sheet-row-del").onclick = () => {
  const row = Number(get("sheet-row").value);
  if (!Number.isSafeInteger(row) || row < 1 || row > tableRows || tableRows <= 1) return;
  confirmSheetDeletion("¿Borrar la fila " + row + " de esta sesión?", () =>
    editSheetStructure('datos[-' + row + ',,drop=FALSE]',"Se borró la fila " + row + "."));
};
get("sheet-col-add").onclick = () => {
  const field = get("sheet-col-name");
  const name = field.value.trim();
  if (!name) { get("sheet-status").textContent = "Escribí el nombre de la nueva columna."; field.focus(); return; }
  if (tableColumns.includes(name)) { get("sheet-status").textContent = "Ya existe una columna con ese nombre."; field.focus(); return; }
  const selected = tableColumns.indexOf(get("sheet-col").value);
  const index = selected < 0 ? tableColumns.length : selected;
  const n = tableColumns.length;
  const seq = Array.from({length:n},(_,i)=>i+1);
  seq.splice(index,0,n+1);
  const blank = get("sheet-col-type").value === "numeric" ? "NA_real_" : "NA_character_";
  const expr = 'local({ d<-datos; d[[ncol(d)+1L]] <- rep(' + blank + ',nrow(d)); names(d)[ncol(d)] <- ' + rString(name) + '; d[,c(' + seq.join(",") + '),drop=FALSE] })';
  editSheetStructure(expr,"Se insertó la columna «" + name + "».",sheetPage, () => { field.value = ""; get("sheet-col").value = name; });
};
get("sheet-col-del").onclick = () => {
  const name = get("sheet-col").value;
  const col = tableColumns.indexOf(name)+1;
  if (!col || tableColumns.length <= 2) return;
  confirmSheetDeletion("¿Borrar la columna «" + name + "» de esta sesión?", () =>
    editSheetStructure('datos[,-' + col + ',drop=FALSE]',"Se borró la columna «" + name + "»."));
};

get("sheet-export").onclick = () => task("Preparando la copia de la tabla…", async engine => {
  const dest = "/tmp/tagolab-export.csv";
  await engine.evalRVoid(`local({
    copia <- datos
    proteger <- function(x) ifelse(!is.na(x) & grepl("^[[:space:]]*[=+@-]|^[\\\\t\\\\r\\\\n]", x), paste0("'", x), x)
    names(copia) <- proteger(names(copia))
    copia[] <- lapply(copia, function(x) if (is.character(x)) proteger(x) else x)
    write.csv2(copia, "${dest}", row.names=FALSE, na="", fileEncoding="UTF-8")
  })`);
  try {
    const bytes = await engine.FS.readFile(dest);
    const url = URL.createObjectURL(new Blob(["\uFEFF", bytes], {type:"text/csv;charset=utf-8"}));
    const a = document.createElement("a"); a.href = url; a.download = "TagoLab-tabla.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  } finally { await engine.FS.unlink(dest); }
});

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
  get("unit-mode").value = "independent";
  get("unit-mode").onchange();
});

get("images").onchange = () => {
  const files = [...get("images").files];
  if (!files.length) return;
  task("Cargando imágenes…", async engine => {
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = "/tmp/tagolab-" + (imagePaths.length + 1) + "-" + safeName;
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

const matchColumn = (...aliases) => tableColumns.findIndex(column =>
  aliases.includes(column.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/_/g," "))) + 1;

function syncUnit() {
  const special = ["split", "repeated"].includes(get("method").value);
  const mode = get("unit-mode").value;
  const chooseId = !special && ["column","row"].includes(mode);
  get("unit-mode-field").hidden = special;
  get("unit-mode").required = !special;
  get("unit-column-field").hidden = !chooseId;
  get("unit-column").required = chooseId;
  get("unit-options").hidden = !(chooseId || special);
  get("unit-column-label").textContent = mode === "row" ? "Columna de posición" : "Columna con ID de unidad experimental";
  get("unit-description").textContent = special
    ? "Si hay submuestras, el promedio se calcula por unidad y momento, o por parcela principal y nivel del factor B."
    : mode === "row"
    ? "Ejemplo: con Bloque 3, F1 a F10 se agrupan en 3F. Si no elegís Bloque, usá códigos completos como 3F1. Para una columna que ya dice Fila, elegí «Identificar por columna»."
    : "Elegí la columna que identifica qué unidad recibió el tratamiento. Si hay bloques, los IDs se distinguen dentro de cada bloque.";
}
get("unit-mode").onchange = () => {
  const mode = get("unit-mode").value;
  const suggested = mode === "row" ? matchColumn("posicion", "posicion maceta", "codigo maceta")
    : matchColumn("unidad experimental", "id unidad", "unidad", "fila");
  get("unit-column").value = suggested ? String(suggested) : "";
  get("unit-aggregate").checked = mode === "row";
  syncUnit();
};

get("method").onchange = () => {
  const split = get("method").value === "split";
  const repeated = get("method").value === "repeated";
  const factorial = split || repeated || get("method").value === "factorial";
  get("factor-field").hidden = !factorial;
  get("factor").required = factorial;
  if (!split && !repeated && factorial && !get("factor").value) {
    const soil = matchColumn("suelo", "sustrato");
    if (soil && soil !== Number(get("stratum").value)) get("factor").value = String(soil);
  }
  get("plot-id-field").hidden = !(split || repeated);
  get("plot-id").required = split || repeated;
  get("factor-label").textContent = repeated ? "Momento de medición" : "Segundo factor (B)";
  get("plot-id-label").textContent = repeated ? "Identificador de la unidad medida" : "Identificador de parcela principal";
  get("unit-help").textContent = repeated ? "Una fila por unidad y momento. El momento se modela como categoría." :
    "El tratamiento es el factor de parcela principal. El factor B se aplica en las subparcelas.";
  get("assumption-note").hidden = split || repeated || get("method").value === "kruskal";
  syncUnit();
};

get("batch").onchange = () => {
  const total = get("batch").querySelectorAll(":checked").length;
  get("batch-count").textContent = total ? "(" + total + ")" : "";
};

function analysisScript(response, batch, preview = false) {
  const indexes = choices.map(id => Number(get(id).value));
  indexes[0] = response;
  const [, treatment, block, stratum] = indexes;
  const method = get("method").value;
  const split = method === "split";
  const repeated = method === "repeated";
  const factorial = split || repeated || method === "factorial";
  const factor = factorial ? Number(get("factor").value) : 0;
  const plotId = split || repeated ? Number(get("plot-id").value) : 0;
  const unitMode = split || repeated ? "" : get("unit-mode").value;
  const unitColumn = split || repeated ? plotId : ["column","row"].includes(unitMode) ? Number(get("unit-column").value) : 0;
  const aggregateUnits = unitColumn && get("unit-aggregate").checked;
  if (!(split || repeated) && !unitMode) throw new Error("Elegí la unidad experimental o confirmá que cada registro es independiente.");
  if (["column","row"].includes(unitMode) && !unitColumn) throw new Error("Elegí la columna que identifica la unidad experimental.");
  if (factorial && !factor) throw new Error("Elegí el segundo factor.");
  if ((split || repeated) && !plotId) throw new Error("Elegí el identificador de la unidad experimental.");
  if (method === "kruskal" && block) throw new Error("Para Kruskal–Wallis, seleccioná «Sin bloque» si los grupos son independientes.");
  if (factor && factor === stratum) throw new Error("No uses la misma columna como segundo factor y para separar los análisis.");
  indexes.push(factor, plotId, plotId ? 0 : unitColumn);
  const selected = indexes.filter(Boolean);
  if (new Set(selected).size !== selected.length) throw new Error("Elegí columnas diferentes para la variable, el tratamiento, el bloque y la condición.");
  const preparation = `
  condicion <- ${stratum ? "factor(datos[[" + stratum + "]])" : 'factor(rep("Todos los registros", nrow(datos)))'}
  tabla <- data.frame(y = datos[[${response}]], tratamiento = factor(datos[[${treatment}]]),
    bloque = ${block ? "factor(datos[[" + block + "]])" : "1L"},
    factorB = ${factor ? "factor(datos[[" + factor + "]])" : "1L"},
    parcela = ${plotId ? "factor(datos[[" + plotId + "]])" : "1L"}, condicion)
  tabla$fila <- seq_len(nrow(datos))
  tabla <- tabla[complete.cases(tabla) & is.finite(tabla$y), , drop = FALSE]
  n_registros_validos <- nrow(tabla)
  ${unitColumn ? `
  origen <- trimws(as.character(datos[[${unitColumn}]]))
  ${unitMode === "row" ? `
  origen <- toupper(origen)
  patron <- ${block ? '"^([0-9]*)([A-Z]+)[0-9]+$"' : '"^([0-9]+)([A-Z]+)[0-9]+$"'}
  if (any(!grepl(patron, origen[tabla$fila]) | is.na(origen[tabla$fila])))
    stop("La posición debe tener formato F6 con Bloque seleccionado, o 3F6 con el bloque incluido. Si tu columna ya indica la fila, elegí Identificar por columna.")
  ${block ? `
  prefijo <- sub(patron, "\\\\1", origen[tabla$fila])
  bloque_texto <- trimws(as.character(tabla$bloque))
  if (any(nzchar(prefijo) & grepl("^[0-9]+$", bloque_texto) & suppressWarnings(as.integer(prefijo)) != suppressWarnings(as.integer(bloque_texto)), na.rm=TRUE))
    stop("El bloque del código de posición no coincide con la columna Bloque.")
  origen <- sub(patron, "\\\\2", origen)
  ` : `origen <- sub(patron, "\\\\1\\\\2", origen)`}
  ` : ""}
  id <- origen[tabla$fila]
  if (any(is.na(id) | !nzchar(id))) stop("Hay registros válidos sin ID de unidad experimental.")
  bloque_id <- as.character(tabla$bloque)
  clave <- paste0(nchar(bloque_id), ":", bloque_id, id)
  n_unidades <- length(unique(clave))
  ${split || repeated ? `
  unidades <- unique(data.frame(clave, tratamiento=tabla$tratamiento, condicion=tabla$condicion))
  if (anyDuplicated(unidades$clave)) stop("La unidad debe mantener el mismo tratamiento y estrato.")
  clave <- paste0(nchar(clave), ":", clave, as.character(tabla$factorB))
  ` : ""}
  miembros <- unname(split(seq_len(nrow(tabla)), clave))
  compatibles <- vapply(miembros, function(i)
    nrow(unique(tabla[i, c("tratamiento","factorB","condicion"), drop=FALSE])) == 1L, logical(1))
  if (any(!compatibles)) stop("Una misma unidad tiene tratamientos, factores o estratos distintos. Revisá el ID o el tipo de diseño.")
  ${preview ? "" : `
  if (any(lengths(miembros)>1L) && !${aggregateUnits ? "TRUE" : "FALSE"})
    stop("Hay submuestras con el mismo ID. Confirmá el promedio o elegí la unidad correcta.")
  tabla$n_submuestras <- rep(1L, nrow(tabla))
  tabla$origen <- as.list(tabla$fila)
  if (length(miembros)) {
    original <- tabla
    tabla <- original[vapply(miembros, function(i) i[1L], integer(1)), , drop=FALSE]
    tabla$y <- vapply(miembros, function(i) mean(original$y[i]), numeric(1))
    tabla$n_submuestras <- lengths(miembros)
    tabla$origen <- lapply(miembros, function(i) original$fila[i])
  }
  `}
  ` : ""}
  ${preview ? (unitColumn ? "c(n_registros_validos, n_unidades, length(miembros), as.integer(any(lengths(miembros)>1L)))" : "c(n_registros_validos, n_registros_validos, n_registros_validos, 0L)") : ""}
`;
  if (preview) return `local({${preparation}})`;
  const alpha = Number(get("alpha").value);
  const transformation = {
    sqrt: ["sqrt(x + 0.5)", "x < -0.5"],
    log: ["log(x + 1)", "x <= -1"],
    asin: ["asin(sqrt(x))", "x < 0 | x > 1"],
    percent: ["asin(sqrt(x / 100))", "x < 0 | x > 100"]
  }[get("transform").value];
  const comparison = {
    duncan: ["duncan.test", "Duncan"],
    tukey: ["HSD.test", "Tukey"],
    lsd: ["LSD.test", "LSD de Fisher"]
  }[method];
  return `local({
  variable <- names(datos)[${response}]
  ${transformation ? `variable <- paste(variable, "· ${transformation[0]}")` : ""}
  nivel <- variable
  emitir <- function(tipo, ...) {
    campos <- vapply(list(...), function(x) utils::URLencode(as.character(x), reserved=TRUE, repeated=TRUE), "")
    cat(paste(c("@@tagolab",tipo,campos),collapse="|"), "\\n", sep="")
  }
  cat("Variable:", variable, "\\n")
  registrar_anova <- function(tabla, grupo, estrato="") {
    for (i in seq_len(nrow(tabla))) {
      termino <- trimws(rownames(tabla)[i])
      termino <- switch(termino, tratamiento=names(datos)[${treatment}],
        ${factor ? `factorB=names(datos)[${factor}], "tratamiento:factorB"=paste(names(datos)[${treatment}], "×", names(datos)[${factor}]),` : ""}
        bloque=${block ? `names(datos)[${block}]` : '"Bloque"'}, Residuals="Residuos", termino)
      if (nzchar(estrato)) termino <- paste(estrato, "·", termino)
      emitir("anova",grupo,termino,tabla[i,"Sum Sq"],tabla[i,"Df"],tabla[i,"Mean Sq"],
        if ("F value" %in% names(tabla)) tabla[i,"F value"] else NA,
        if ("Pr(>F)" %in% names(tabla)) tabla[i,"Pr(>F)"] else NA,${alpha})
    }
  }
  exportar_grafico <- function(grafico, nombre, grupo) {
    destino <- tempfile(fileext=".svg")
    tryCatch({
      dispositivo <- if (requireNamespace("svglite",quietly=TRUE)) svglite::svglite else grDevices::svg
      ggplot2::ggsave(destino, grafico, device=dispositivo, width=8, height=5, bg="white")
      emitir("grafico",grupo,nombre,destino)
    }, error=function(error) {
      unlink(destino)
      emitir("aviso",grupo,paste("Exportación vectorial:",conditionMessage(error)))
    })
  }
  graficos_publicables <- requireNamespace("ggplot2", quietly=TRUE) &&
    (requireNamespace("svglite", quietly=TRUE) || capabilities("cairo"))
  ${preparation}
  ajuste <- function(grupo) {
    grupo <- droplevels(grupo)
    ${unitMode || unitColumn ? `
    n_registros <- ${unitColumn ? "sum(grupo$n_submuestras)" : "nrow(grupo)"}
    nota_unidades <- sprintf("%d registros válidos · %d ${split || repeated ? "observaciones por unidad y nivel" : "unidades experimentales"}${unitColumn ? "" : " (cada registro es independiente)"}", n_registros, nrow(grupo))
    cat(nota_unidades, "\\n")
    emitir("aviso", nivel, nota_unidades)
    ` : ""}
    ${transformation ? `x <- grupo$y
    if (any(${transformation[1]})) stop("Hay valores fuera del dominio de la transformación elegida.")
    grupo$y <- ${transformation[0]}` : ""}
    agrupacion <- ${factor ? 'interaction(grupo$tratamiento, grupo$factorB, sep=" × ", drop=TRUE)' : 'grupo$tratamiento'}
    muestras <- split(grupo$y, agrupacion)
    ${method === "descriptive" ? "" : 'if (nlevels(grupo$tratamiento) < 2) stop("Se requieren al menos dos tratamientos.")'}
    ${factor ? 'if (nlevels(grupo$factorB) < 2 || any(table(grupo$tratamiento,grupo$factorB)==0)) stop("El factorial requiere al menos dos niveles por factor y todas las combinaciones A × B.")' : ""}
    resumen <- t(vapply(muestras, function(x) c(n=length(x), media=mean(x),
      DE=sd(x), EE=sd(x)/sqrt(length(x)), mediana=median(x),
      min=min(x), max=max(x), RIC=IQR(x)), numeric(8)))
    print(round(resumen, 3))
    for (j in seq_len(nrow(resumen)))
      emitir("descriptivo",nivel,rownames(resumen)[j],resumen[j,"n"],resumen[j,"media"],resumen[j,"DE"])
    if (graficos_publicables) {
      distribucion <- ggplot2::ggplot(data.frame(grupo=agrupacion, valor=grupo$y),
        ggplot2::aes(grupo, valor)) +
        ggplot2::geom_boxplot(fill="#c9e3ed",width=.55,outlier.shape=NA) +
        ggplot2::geom_point(position=ggplot2::position_jitter(width=.14,height=0,seed=1),
          color="#215b73",alpha=.72) +
        ggplot2::labs(title="Distribución por grupo",subtitle=nivel,x=NULL,y=variable) +
        ggplot2::theme_minimal(base_size=12) +
        ggplot2::theme(axis.text.x=ggplot2::element_text(angle=30,hjust=1))
      exportar_grafico(distribucion,"Diagrama de caja con observaciones",nivel)
    }
    ${method === "descriptive" ? "return(invisible(NULL))" : ""}
    ${repeated ? `
    grupo$unidad <- interaction(grupo$bloque,grupo$parcela,drop=TRUE)
    unidades <- unique(grupo[c("unidad","tratamiento")])
    if (anyDuplicated(unidades$unidad)) stop("Cada unidad debe mantener el mismo tratamiento a lo largo del tiempo.")
    if (any(table(grupo$unidad,grupo$factorB)>1L))
      stop("Se requiere una única observación por unidad y momento.")
    if (any(table(unidades$tratamiento)<2L) || !any(table(grupo$unidad)>1L))
      stop("Se necesitan al menos dos unidades por tratamiento y mediciones repetidas dentro de las unidades.")
    contrasts(grupo$tratamiento) <- contr.sum(nlevels(grupo$tratamiento))
    contrasts(grupo$factorB) <- contr.sum(nlevels(grupo$factorB))
    mixto <- nlme::lme(y ~ ${block ? "bloque + " : ""}tratamiento * factorB, random=~1|unidad, data=grupo)
    pruebas <- anova(mixto,type="marginal")
    print(pruebas)
    print(nlme::VarCorr(mixto))
    for (efecto in setdiff(rownames(pruebas),"(Intercept)")) {
      etiqueta <- switch(efecto, tratamiento=names(datos)[${treatment}], factorB=names(datos)[${factor}],
        "tratamiento:factorB"=paste(names(datos)[${treatment}], "×", names(datos)[${factor}]), efecto)
      emitir("mixto",nivel,etiqueta,pruebas[efecto,"numDF"],pruebas[efecto,"denDF"],
        pruebas[efecto,"F-value"],pruebas[efecto,"p-value"],${alpha})
    }
    emitir("aviso",nivel,"Modelo mixto con intercepto aleatorio por unidad y varianza residual constante. Consultá los gráficos de residuos normalizados.")
    residuos <- residuals(mixto,type="normalized")
    plot(fitted(mixto),residuos,main=paste("Residuos normalizados ·",nivel),xlab="Ajustados",ylab="Residuos"); abline(h=0,lty=2)
    qqnorm(residuos,main=paste("Q–Q de residuos ·",nivel)); qqline(residuos)
    return(invisible(NULL))
    ` : ""}
    ${split ? `
    grupo$unidad <- interaction(grupo$bloque,grupo$parcela,drop=TRUE)
    unidades <- unique(grupo[c("unidad","bloque","tratamiento")])
    if (anyDuplicated(unidades$unidad)) stop("Cada parcela principal debe tener un solo nivel del factor A dentro del bloque.")
    if (any(table(grupo$unidad,grupo$factorB) != 1L))
      stop("El análisis requiere una observación por cada combinación de parcela principal y factor B.")
    repeticiones <- table(unidades$bloque,unidades$tratamiento)
    if (length(unique(as.vector(repeticiones))) != 1L || any(repeticiones == 0))
      stop("El análisis requiere parcelas principales balanceadas por bloque y factor A.")
    if (nrow(unidades) <= nlevels(grupo$tratamiento) + length(unique(grupo$bloque)) - 1)
      stop("Faltan grados de libertad para estimar el error de parcela principal.")
    modelo <- aov(y ~ ${block ? "bloque + " : ""}tratamiento * factorB + Error(unidad), data=grupo)
    print(summary(modelo))
    estratos <- summary(modelo)
    for (j in seq_along(estratos)) {
      nombre <- if (names(estratos)[j] == "Error: unidad") "Parcela principal" else "Subparcela"
      registrar_anova(estratos[[j]][[1]],nivel,nombre)
    }
    emitir("aviso",nivel,"Parcelas divididas balanceadas. Los factores usan términos de error distintos según la unidad experimental.")
    boxplot(muestras, main=paste("Parcelas divididas ·", nivel), ylab=variable, col="#cae0ee")
    return(invisible(NULL))
    ` : ""}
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
    for (columna in ${batch ? "integer()" : "otras"}) {
      x <- ${unitColumn ? 'vapply(grupo$origen, function(i) { v <- datos[[columna]][i]; v <- v[is.finite(v)]; if (length(v)) mean(v) else NA_real_ }, numeric(1))' : 'datos[[columna]][grupo$fila]'}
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
    registrar_anova(tabla_anova,nivel)
    if (${factor ? 'length(unique(as.vector(table(grupo$bloque, grupo$tratamiento, grupo$factorB)))) > 1' : 'FALSE'}) {
      cat("Diseño desbalanceado: el ANOVA usa sumas de cuadrados secuenciales (tipo I).\\n")
      emitir("aviso",nivel,"Diseño desbalanceado. El ANOVA usa sumas de cuadrados secuenciales (tipo I).")
    }
    ${method === "factorial" ? `
    p_interaccion <- tabla_anova["tratamiento:factorB","Pr(>F)"]
    if (is.finite(p_interaccion) && p_interaccion < ${alpha}) {
      emitir("aviso",nivel,"Interacción significativa. Se compara el factor A dentro de cada nivel de B.")
      conteos <- table(grupo$bloque,grupo$tratamiento,grupo$factorB)
      error_medio <- deviance(modelo)/df.residual(modelo)
      if (length(unique(as.vector(conteos))) != 1L || error_medio <= 0) {
        emitir("aviso",nivel,"El desglose con Tukey requiere un factorial balanceado y error residual positivo.")
        efectos <- aggregate(y ~ tratamiento + factorB, data=grupo,
          FUN=function(x) c(media=mean(x), DE=sd(x)))
        for (j in seq_len(nrow(efectos)))
          emitir("media",paste(nivel,"· B =",efectos$factorB[j]),efectos$tratamiento[j],
            efectos$y[j,"media"],"—",variable,"Medias descriptivas",${alpha},efectos$y[j,"DE"])
      } else {
        for (b in levels(grupo$factorB)) {
          sub <- droplevels(grupo[grupo$factorB == b, ])
          grupos <- agricolae::HSD.test(sub$y,sub$tratamiento,df.residual(modelo),
            error_medio,alpha=${alpha},group=TRUE)$groups
          destino <- paste(nivel,"· B =",b)
          cat("\\nTukey por nivel de B:", b, "\\n"); print(grupos)
          emitir("aviso",destino,"Tukey compara pares de A dentro de este nivel de B y usa el error residual del modelo completo.")
          desvios <- tapply(sub$y,sub$tratamiento,sd)
          for (j in seq_len(nrow(grupos)))
            emitir("media",destino,rownames(grupos)[j],grupos[j,1],grupos$groups[j],variable,"Tukey",${alpha},desvios[rownames(grupos)[j]])
        }
      }
    }
    ` : ""}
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
          emitir("media",nivel,names(muestras)[j],medias[j],letras[j],variable,"${comparison[1]}",${alpha},resumen[j,"DE"])
        if (graficos_publicables) {
          error <- ifelse(is.finite(ee),ee,0)
          grafico <- data.frame(grupo=names(muestras),media=medias,ee=error,letra=letras)
          barras <- ggplot2::ggplot(grafico,ggplot2::aes(grupo,media)) +
            ggplot2::geom_col(fill="#24688a",width=.62) +
            ggplot2::geom_errorbar(ggplot2::aes(ymin=media-ee,ymax=media+ee),width=.18) +
            ggplot2::geom_text(ggplot2::aes(y=pmax(0,media+ee),label=letra),vjust=-.65) +
            ggplot2::scale_y_continuous(expand=ggplot2::expansion(mult=c(.06,.17))) +
            ggplot2::labs(title="Medias por tratamiento",subtitle=paste(nivel,"· ${comparison[1]}"),
              x=NULL,y=variable,caption="Barras de error: error estándar muestral") +
            ggplot2::theme_minimal(base_size=12) +
            ggplot2::theme(axis.text.x=ggplot2::element_text(angle=30,hjust=1))
          exportar_grafico(barras,"Medias ± EE y letras",nivel)
        }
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
  if (!nrow(tabla)) emitir("aviso",nivel,"No quedan observaciones completas.")
  for (condicion_actual in levels(droplevels(tabla$condicion))) {
    nivel <- paste(variable, "·", condicion_actual)
    cat("\\n", nivel, "\\n", sep = "")
    tryCatch(ajuste(tabla[tabla$condicion == condicion_actual, , drop = FALSE]),
      error = function(error) {
        cat("Análisis no disponible:", conditionMessage(error), "\\n")
        emitir("aviso",nivel,conditionMessage(error))
      })
  }
})`;
}


let unitPreviewTimer, unitPreviewVersion = 0;
const unitCountFormat = new Intl.NumberFormat("es-AR");
function scheduleUnitPreview() {
  clearTimeout(unitPreviewTimer);
  const version = ++unitPreviewVersion;
  const output = get("unit-preview");
  const method = get("method").value;
  const special = ["split", "repeated"].includes(method);
  const mode = get("unit-mode").value;
  const selected = special ? get("plot-id").value : mode;
  if (!currentTable || !selected || taskBusy) {
    output.hidden = true;
    return;
  }
  output.hidden = false;
  if (sheetEdits.size) {
    output.textContent = "Aplicá o descartá los cambios de la tabla para actualizar el conteo.";
    return;
  }
  if (!get("response").value || !get("treatment").value) {
    output.textContent = "Elegí la variable y el tratamiento para calcular el conteo.";
    return;
  }
  if (["row", "column"].includes(mode) && !special && !get("unit-column").value) {
    output.textContent = "Elegí la columna para contar las unidades experimentales.";
    return;
  }
  output.textContent = "Contando unidades experimentales…";
  unitPreviewTimer = setTimeout(async () => {
    try {
      const script = analysisScript(Number(get("response").value), false, true);
      const engine = await startR();
      if (version !== unitPreviewVersion) return;
      const value = await engine.evalR(script);
      let counts;
      try { counts = await value.toArray(); } finally { await engine.destroy(value); }
      if (version !== unitPreviewVersion) return;
      const [records, units, observations, hasSubsamples] = counts;
      const count = n => unitCountFormat.format(n);
      const unitLabel = method === "split" ? (units === 1 ? "parcela principal" : "parcelas principales")
        : (units === 1 ? "unidad experimental" : "unidades experimentales");
      const title = document.createElement("strong");
      title.textContent = count(units) + " " + unitLabel + " · " + count(records) + (records === 1 ? " registro válido" : " registros válidos");
      const notes = [];
      if (tableRows > records) notes.push(count(tableRows - records) + " sin datos completos para esta configuración");
      if (special) notes.push(count(observations) + (method === "repeated" ? " combinaciones unidad × momento" : " combinaciones parcela × factor B"));
      if (hasSubsamples && !get("unit-aggregate").checked) notes.push("Hay submuestras: activá el promedio si corresponde");
      output.replaceChildren(title, ...(notes.length ? [document.createElement("br"), notes.join(" · ")] : []));
    } catch (error) {
      if (version === unitPreviewVersion) output.textContent = "No se pudo contar: " + error.message.replace(/^Error:\s*/, "");
    }
  }, 100);
}
get("form").addEventListener("change", event => {
  if (["response","treatment","block","stratum","method","factor","plot-id","unit-mode","unit-column","unit-aggregate"]
      .some(id => event.target === get(id))) scheduleUnitPreview();
});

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

function downloadTablePng(table, title) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const rows = Array.from(table.rows, row => Array.from(row.cells));
  const padding = 16;
  const rowHeight = 34;
  const heading = table.caption.textContent;
  const columnWidths = rows[0].map((_, column) => Math.ceil(Math.max(
    ...rows.map((row, index) => {
      const cell = row[column];
      context.font = (index === 0 || cell.className ? "bold " : "") + "14px Arial";
      return context.measureText(cell.textContent).width;
    })
  )) + padding * 2);
  context.font = "bold 18px Arial";
  const width = Math.ceil(Math.max(
    columnWidths.reduce((total, column) => total + column, 0),
    context.measureText(title).width, context.measureText(heading).width
  )) + padding * 2;
  const height = 88 + rows.length * rowHeight;
  const scale = Math.min(3, 8192 / width, 8192 / height, Math.sqrt(16000000 / (width * height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#13493b";
  context.font = "bold 18px Arial";
  context.fillText(heading, padding, 28);
  context.font = "14px Arial";
  context.fillText(title, padding, 50);
  for (const [index, row] of rows.entries()) {
    const y = 72 + index * rowHeight;
    context.fillStyle = index === 0 ? "#d8ebe4" : index % 2 ? "#f1f7f4" : "#ffffff";
    context.fillRect(padding, y, width - padding * 2, rowHeight);
    let x = padding;
    for (const [column, cell] of row.entries()) {
      context.fillStyle = cell.classList.contains("lab-warning") ? "#784300" : "#163d34";
      context.font = (index === 0 || cell.className ? "bold " : "") + "14px Arial";
      context.fillText(cell.textContent, x + padding, y + 22);
      x += columnWidths[column];
    }
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) {
      reject(new Error("No se pudo generar el PNG."));
      return;
    }
    const name = (title + "-" + heading).normalize("NFD").replace(/\p{M}/gu, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 140);
    downloadBlob(name + ".png", blob);
    resolve();
  }, "image/png"));
}

function tableActions(table, title) {
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Copiar para Word/Excel";
  const feedback = document.createElement("span");
  feedback.setAttribute("role","status");
  copy.onclick = async () => {
    const text = [...table.rows].map(row => [...row.cells].map(cell => {
      const value = cell.textContent;
      return /[\t\n"]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value;
    }).join("\t")).join("\n");
    try {
      if (typeof ClipboardItem !== "function" || !navigator.clipboard?.write) throw new Error();
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([table.outerHTML],{type:"text/html"}),
        "text/plain": new Blob([text],{type:"text/plain"})
      })]);
      feedback.textContent = " Tabla copiada.";
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        feedback.textContent = " Tabla copiada.";
      } catch {
        feedback.textContent = " El navegador bloqueó la copia.";
      }
    }
  };
  const controls = document.createElement("div");
  controls.className = "lab-table-actions";
  const png = document.createElement("button");
  png.type = "button";
  png.textContent = "Descargar PNG";
  png.onclick = async () => {
    try {
      await downloadTablePng(table, title);
      feedback.textContent = " PNG generado.";
    } catch {
      feedback.textContent = " No se pudo generar el PNG.";
    }
  };
  controls.append(copy,png,feedback);
  return controls;
}

function publicationFigure(name,url,index) {
  const figure = document.createElement("figure");
  figure.className = "lab-means-preview";
  const image = new Image();
  image.alt = name;
  image.src = url;
  const caption = document.createElement("figcaption");
  const svg = document.createElement("a");
  svg.href = url;
  svg.download = "tagolab-" + index + ".svg";
  svg.textContent = "SVG";
  const png = document.createElement("button");
  png.type = "button";
  png.textContent = "PNG · 2400 px";
  png.onclick = async () => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = Math.round(canvas.width*image.naturalHeight/image.naturalWidth);
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "tagolab-" + index + ".png";
    link.click();
  };
  caption.append(name," · ",svg," ",png);
  figure.append(image,caption);
  return figure;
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
  link.download = "medias-tagolab.svg";
  link.textContent = "Descargar gráfico SVG";
  const figure = document.createElement("figure");
  figure.className = "lab-means-preview";
  const image = new Image();
  image.alt = "Medias por tratamiento y letras de significancia para " + level;
  image.src = url;
  const caption = document.createElement("figcaption");
  caption.append(link);
  figure.append(image,caption);
  return figure;
}

function renderSummary(records) {
  const output = get("summary");
  output.replaceChildren();
  const groups = new Map();
  for (const [type,level,...values] of records) {
    if (!groups.has(level)) groups.set(level, {anova:[], mixto:[], prueba:[], supuesto:[], aviso:[], descriptivo:[], media:[], grafico:[]});
    groups.get(level)[type]?.push(values);
  }
  const number = value => value && Number.isFinite(Number(value)) ? formatResult.format(value) : "—";
  const meanSD = (mean, sd) => number(mean) + " ± " + number(sd);
  let chartIndex = 0;
  for (const [level, group] of groups) {
    const section = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = level;
    section.append(title);
    if (group.descriptivo.length) {
      const table = resultTable(["Grupo","n","Media ± DE"], group.descriptivo.map(
        ([name,n,mean,sd]) => [name,number(n),meanSD(mean,sd)]
      ));
      table.createCaption().textContent = "Estadísticos descriptivos";
      section.append(table,tableActions(table,level));
    }
    if (group.anova.length && group.supuesto.length) {
      const alert = document.createElement("p");
      const failed = group.supuesto.filter(row => Number(row[3]) < Number(row[4]));
      alert.className = failed.length || group.supuesto.length < 2 ? "lab-warning" : "lab-significant";
      alert.textContent = failed.length ? "Revisá los supuestos: " + failed.map(row => row[0]).join(" y ") + ". Consultá el gráfico Q–Q y los residuos antes de decidir una transformación."
        : group.supuesto.length < 2 ? "Diagnóstico incompleto. Consultá las notas de esta sección."
        : "Shapiro–Wilk y Levene no detectaron evidencia de incumplimiento al nivel α elegido.";
      section.append(alert);
    }
    for (const [type,label] of [["anova","Cuadro de ANOVA"],["mixto","Efectos fijos del modelo mixto"],["prueba","Pruebas del modelo"],["supuesto","Diagnóstico de supuestos"]]) {
      const data = group[type];
      if (!data.length) continue;
      const anova = type === "anova";
      const mixed = type === "mixto";
      const headers = anova ? ["FV","SC","gl","CM","F","p-valor"] :
        mixed ? ["Efecto","gl num.","gl den.","F","p-valor"] : ["Prueba o efecto","gl","Estadístico","p"];
      const pIndex = headers.length-1;
      const table = resultTable(headers,
        data.map(row => [row[0], ...row.slice(1,pIndex+1).map(number)]));
      const caption = table.createCaption();
      caption.textContent = label;
      data.forEach((row,i) => {
        if (!Number.isFinite(Number(row[pIndex])) || Number(row[pIndex]) >= Number(row[pIndex+1])) return;
        const cell = table.tBodies[0].rows[i].cells[pIndex];
        cell.className = type === "supuesto" ? "lab-warning" : "lab-significant";
        cell.append(type === "supuesto" ? " · Revisar supuesto" : " · Significativo");
      });
      section.append(table,tableActions(table,level));
    }
    for (const [message] of group.aviso) {
      const note = document.createElement("p");
      note.className = "lab-warning";
      note.textContent = message;
      section.append(note);
    }
    if (group.media.length) {
      const table = resultTable(["Tratamiento","Media ± DE","Grupo"], group.media.map(
        ([name,mean,letters,,,,sd]) => [name,meanSD(mean,sd),letters]
      ));
      const caption = table.createCaption();
      const descriptive = group.media[0][4] === "Medias descriptivas";
      caption.textContent = descriptive ? "Medias descriptivas por combinación" : group.media[0][4] + " · Letras de significancia";
      section.append(table,tableActions(table,level));
      if (!descriptive && !group.grafico.some(([name]) => name === "Medias ± EE y letras")) section.append(meansVector(group.media,level));
    }
    for (const [name,url] of group.grafico) {
      section.append(publicationFigure(name,url,++chartIndex));
    }
    output.append(section);
  }
}

async function evaluate(engine, script, installPosthoc = false, installPlots = false) {
  if (installPosthoc && !(await engine.evalRBoolean('requireNamespace("agricolae", quietly = TRUE)'))) {
    get("status").textContent = "Preparando las pruebas de comparación de medias…";
    await engine.installPackages(["agricolae"]);
    if (!(await engine.evalRBoolean('requireNamespace("agricolae", quietly = TRUE)'))) throw new Error("No se pudo instalar agricolae. Podés ejecutar ANOVA y volver a intentar la comparación.");
  }
  let plotNotice;
  if (installPlots && !await engine.evalRBoolean('requireNamespace("ggplot2", quietly=TRUE) && requireNamespace("svglite", quietly=TRUE)')) {
    get("status").textContent = "Preparando ggplot2 y la exportación vectorial…";
    try { await engine.installPackages(["ggplot2","svglite"]); }
    catch { /* Los gráficos base siguen disponibles. */ }
    if (!await engine.evalRBoolean('requireNamespace("ggplot2", quietly=TRUE) && requireNamespace("svglite", quietly=TRUE)')) {
      plotNotice = "WebR no pudo preparar ggplot2 y svglite. Se muestran los gráficos de R base.";
    }
  }
  if (installPlots) get("status").textContent = "Calculando resultados y preparando gráficos…";
  const shelter = await new engine.Shelter();
  try {
    const capture = await shelter.captureR(script, {withAutoprint: true, captureGraphics: true});
    const lines = capture.output.map(item => typeof item.data === "string" ? item.data : "").filter(Boolean).join("\n").split(/\r?\n/);
    const records = [];
    lastOutput = lines.filter(line => {
      if (!line.startsWith("@@tagolab|")) return true;
      try { records.push(line.split("|").slice(1).map(decodeURIComponent)); }
      catch { return true; }
      return false;
    }).join("\n");
    for (const record of records.filter(row => row[0] === "grafico")) {
      const path = record[3];
      const svg = new TextDecoder().decode(await engine.FS.readFile(path));
      record[3] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await engine.FS.unlink(path);
    }
    if (plotNotice) records.unshift(["aviso","Gráficos",plotNotice]);
    renderSummary(records);
    get("console").open = !records.length;
    get("output").textContent = lastOutput || "La ejecución terminó sin salida de texto.";
    get("graphics").hidden = !capture.images.length;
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
    if (sheetEdits.size) throw new Error("Aplicá o descartá los cambios pendientes antes de analizar.");
    const responses = [...new Set([get("response").value,...Array.from(get("batch").querySelectorAll(":checked"), input => input.value)])].map(Number);
    const script = responses.map(response => analysisScript(response,responses.length > 1)).join("\n\n");
    get("code").value = script;
    if (get("method").value === "repeated" && !await engine.evalRBoolean('requireNamespace("nlme",quietly=TRUE)')) {
      get("status").textContent = "Preparando el paquete para modelos mixtos…";
      await engine.installPackages(["nlme"]);
    }
    await evaluate(engine, script, ["duncan","tukey","lsd","factorial"].includes(get("method").value), true);
  });
};
get("run-code").onclick = () => task("Ejecutando el código R…", engine => evaluate(engine, get("code").value));
get("image-example").onclick = () => {
  if (!imagePaths.some(path => /\.png$/i.test(path))) {
    get("image-status").textContent = "Adjuntá un archivo PNG para ejecutar este ejemplo.";
    return;
  }
  task("Abriendo la imagen en R…", async engine => {
    if (!await engine.evalRBoolean('requireNamespace("png", quietly=TRUE)')) {
      get("status").textContent = "Preparando el lector de imágenes PNG…";
      await engine.installPackages(["png"]);
      if (!await engine.evalRBoolean('requireNamespace("png", quietly=TRUE)')) {
        throw new Error("No se pudo preparar el lector PNG. Volvé a intentar.");
      }
    }
    await evaluate(engine, get("image-code").textContent);
  });
};

function download(name, contents) {
  downloadBlob(name, new Blob([contents], {type:"text/plain;charset=utf-8"}));
}

function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
get("download").onclick = () => download("tagolab-resultados.txt", lastOutput);
get("download-code").onclick = () => {
  const script = get("code").value;
  if (!currentTable) {
    download("tagolab-analisis.R", script);
    return;
  }
  task("Preparando el archivo para R de escritorio…", async engine => {
    const data = await engine.evalRString('paste(capture.output(dput(datos)), collapse=intToUtf8(10))');
    download("tagolab-analisis.R", [
      '# Ejecutar con Rscript tagolab-analisis.R o con Source en RStudio.',
      '# Paquetes según el análisis: agricolae, nlme, ggplot2 y svglite.',
      'datos <- ' + data,
      script
    ].join("\n\n"));
  });
};
window.addEventListener("pagehide", event => {
  if (!event.persisted) previews.forEach(url => URL.revokeObjectURL(url));
});


(() => {
  const editor = get("sheet-preview");
  const button = get("sheet-fullscreen");
  const expandedClass = "lab-sheet-expanded";
  const isExpanded = () => document.fullscreenElement === editor || editor.classList.contains(expandedClass);
  const sync = () => {
    const expanded = isExpanded();
    button.setAttribute("aria-pressed", String(expanded));
    button.textContent = expanded ? "Salir de pantalla completa" : "Pantalla completa";
  };
  async function leave() {
    if (document.fullscreenElement === editor) {
      try { await document.exitFullscreen(); } catch { /* The browser may already be exiting. */ }
    }
    if (editor.classList.contains(expandedClass)) {
      editor.classList.remove(expandedClass);
      document.documentElement.classList.remove("lab-sheet-scroll-lock");
      editor.removeAttribute("role");
      editor.removeAttribute("aria-modal");
      editor.removeAttribute("aria-label");
    }
    sync();
    (editor.open ? button : editor.querySelector("summary")).focus({preventScroll: true});
  }
  button.addEventListener("click", async () => {
    if (isExpanded()) { await leave(); return; }
    if (document.fullscreenEnabled && editor.requestFullscreen) {
      try { await editor.requestFullscreen(); sync(); return; }
      catch { /* The expanded editor also works in browsers that block fullscreen. */ }
    }
    editor.classList.add(expandedClass);
    document.documentElement.classList.add("lab-sheet-scroll-lock");
    editor.setAttribute("role", "dialog");
    editor.setAttribute("aria-modal", "true");
    editor.setAttribute("aria-label", "Editor de tabla");
    sync();
    button.focus({preventScroll: true});
  });
  document.addEventListener("fullscreenchange", sync);
  editor.addEventListener("toggle", () => {
    if (!editor.open && isExpanded()) void leave();
  });
  document.addEventListener("keydown", event => {
    if (!editor.classList.contains(expandedClass)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      void leave();
    } else if (event.key === "Tab") {
      const entries = [...editor.querySelectorAll("summary, button, input, select, textarea, a[href], [tabindex]")].filter(
        node => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length
      );
      if (!entries.length) return;
      const current = document.activeElement;
      const first = entries[0], last = entries[entries.length - 1];
      if (!editor.contains(current) || (event.shiftKey ? current === first : current === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  });
})();
