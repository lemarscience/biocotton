"use strict";
let tagoTrace={source:null,steps:[]};
let lastResultRecords=[];
const resultSchemas={
  anova:["Análisis/estrato","Fuente de variación","SC","gl","CM","F","p","Alfa"],
  mixto:["Análisis/estrato","Efecto","gl num.","gl den.","F","p","Alfa"],
  media:["Análisis/estrato","Tratamiento","Media (escala del modelo)","Letras (CLD)","Variable","Método","Alfa","DE","EE","IC inferior","IC superior","Media re-transformada","n"]
};
const resultNumeric={anova:[2,3,4,5,6,7],mixto:[2,3,4,5,6],media:[2,6,7,8,9,10,11,12]};
function resultCsv(type,records) {
  const numeric = resultNumeric[type], head = resultSchemas[type];
  const table = [head,...records.filter(r=>r[0]===type).map(r=>head.map((_,i)=>{
    const v=String(r[i+1]??"");
    if(numeric.includes(i)) return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(v)?v.replace(".",","):"";
    return /^[\s\u200b\ufeff]*[=+@-]|^[\t\r\n]/u.test(v)?"'"+v:v;
  }))];
  return "\uFEFF"+table.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(";")).join("\r\n")+"\r\n";
}
function setResultDownloads(records) {
  lastResultRecords=records.filter(r=>Object.hasOwn(resultSchemas,r[0]));
  const wrap=document.getElementById("lab-result-csv-menu"), button=document.getElementById("lab-download-csv");
  if(!wrap||!button)return;
  wrap.replaceChildren();
  button.disabled=!lastResultRecords.length;
  button.setAttribute("aria-expanded","false");
  wrap.hidden=true;
  for(const [type,label] of [["anova","CSV de ANOVA"],["mixto","CSV de efectos fijos"],["media","CSV de medias y letras"]]) {
    if(!lastResultRecords.some(r=>r[0]===type))continue;
    const option=document.createElement("button");
    option.type="button";
    option.textContent=label;
    option.onclick=()=>downloadBlob("tagolab-"+type+".csv",new Blob([resultCsv(type,lastResultRecords)],{type:"text/csv;charset=utf-8"}));
    wrap.append(option);
  }
}
document.getElementById("lab-download-csv")?.addEventListener("click",event=>{
  const menu=document.getElementById("lab-result-csv-menu");
  menu.hidden=!menu.hidden;
  event.currentTarget.setAttribute("aria-expanded",String(!menu.hidden));
});
async function startTagoTrace(engine,source) {
  await engine.evalRVoid(".tagolab_importada <- datos");
  tagoTrace={source,steps:[]};
}
function traceTago(kind,code) {
  if(code.trim())tagoTrace.steps.push({kind,code});
}
function rDump(engine,expr) {
  return engine.evalRString('paste(capture.output(dput('+expr+',control=c("keepNA","keepInteger","niceNames","showAttributes","hexNumeric"))),collapse=intToUtf8(10L))');
}
async function buildTagoRepro(engine,hasTable,draft) {
  const {source,steps}=tagoTrace;
  const applied=steps.filter(s=>s.kind!=="Análisis guiado"&&s.kind!=="Código R ejecutado").length;
  const lines=[
    "# TagoLab™ | Guion reproducible en UTF-8",
    "# Rscript tagolab-analisis.R [ruta/al/archivo-original]",
    "# El script contiene una copia de los datos importados; revisala antes de compartirlo.",
    "# El código manual puede requerir archivos, paquetes o semillas adicionales."
  ];
  const rq=JSON.stringify, codes=steps.map(s=>s.code).join("\n");
  const base=["base","stats","graphics","grDevices","utils","methods","grid","datasets","tools"];
  const namespaces=[...codes.matchAll(/\b([A-Za-z][A-Za-z0-9.]*)\s*::/g)].map(m=>m[1]);
  const candidates=[...new Set([...namespaces.filter(p=>!base.includes(p)),...(source?.kind==="excel"?["readxl"]:[])])];
  const vec=candidates.length?"c("+candidates.map(rq).join(",")+")":"character()";
  const rv=await engine.evalRString("R.version.string");
  const refs=await engine.evalRString('paste(vapply('+vec+',function(p) if(requireNamespace(p,quietly=TRUE)) paste(p,as.character(utils::packageVersion(p))) else "", ""),collapse=" | ")');
  lines.push("# Web: "+rv,"# Paquetes disponibles en la sesión: "+(refs||"ninguno adicional"),"# Operaciones de edición aplicadas: "+applied,
    'options(encoding="UTF-8")',"archivo_original <- if(length(commandArgs(TRUE))) commandArgs(TRUE)[1L] else "+rq(source?.file||""),
    "imagenes <- character()",'.tagolab_repro_dir <- "TagoLab-salidas"',"dir.create(.tagolab_repro_dir,showWarnings=FALSE,recursive=TRUE)");
  const available=candidates.filter(p=>refs.split(" | ").some(v=>v.startsWith(p+" ")));
  if(available.length) lines.push(".tagolab_paquetes <- c("+available.map(rq).join(",")+")",
    ".tagolab_faltan <- .tagolab_paquetes[!vapply(.tagolab_paquetes,requireNamespace,logical(1),quietly=TRUE)]",
    'if(length(.tagolab_faltan)) utils::install.packages(.tagolab_faltan,repos="https://cloud.r-project.org")');
  if(hasTable) {
    const initial=await rDump(engine,source?".tagolab_importada":"datos");
    lines.push("# 1. Carga de la tabla original; se incorpora una copia de respaldo.",".tagolab_copia <- "+initial);
    if(source&&source.kind!=="example") {
      const notes=source.kind==="csv"?(source.format==="semicolon"?"CSV · separador punto y coma; decimal coma":"CSV · separador coma; decimal punto"):"Excel · hoja "+rq(source.sheet);
      lines.push("# "+notes.replace(/[\r\n\u2028\u2029]/g," "),"datos <- if(nzchar(archivo_original) && file.exists(archivo_original)){",
        "  .tagolab_leida <- tryCatch("+source.expression+",error=function(e) NULL)",
        "  if(identical(.tagolab_leida,.tagolab_copia)) .tagolab_leida else {",
        '    warning("La lectura no coincide con la sesión; se usa la copia incorporada.")',
        "    .tagolab_copia","  }","} else .tagolab_copia");
    } else lines.push("datos <- .tagolab_copia");
  }
  lines.push("# 2. Ediciones, análisis y gráficos en orden de ejecución.",
    'grDevices::pdf(file.path(.tagolab_repro_dir,"graficos-R.pdf"),width=9,height=6,onefile=TRUE)',
    ".tagolab_pdf <- grDevices::dev.cur()","tryCatch({");
  for(const [i,s] of steps.entries()) {
    const kind=s.kind.replace(/[\r\n\u2028\u2029]/g," ");
    let code=s.code;
    if(s.kind==="Análisis guiado") code=code.replaceAll('tempfile(fileext=".svg")','tempfile(pattern="grafico-",tmpdir=.tagolab_repro_dir,fileext=".svg")');
    lines.push("# Paso "+(i+1)+": "+kind,code);
  }
  lines.push("},finally={if(.tagolab_pdf %in% grDevices::dev.list()) grDevices::dev.off(.tagolab_pdf)})",
    'writeLines(capture.output(utils::sessionInfo()),file.path(.tagolab_repro_dir,"sesion-R.txt"))');
  if(draft.trim()&&!steps.some(s=>s.code===draft))
    lines.push("# Borrador actual del editor (no ejecutado).",...draft.split(/\r?\n/).map(l=>"# "+l));
  return lines.join("\n")+"\n";
}
