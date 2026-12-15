"use strict";
const TAGO_PLOT_RENDERER = "tagolab_grafico <- function(grupo,tiene_factor,tipo,tipo_error,mostrar_datos,mostrar_letras,paleta,estilo_limpio,titulo,eje_x,eje_y,letras=character()) {\n  stopifnot(tipo %in% c(\"bars\",\"box\",\"points\",\"interaction\"), tipo_error %in% c(\"se\",\"sd\",\"none\"))\n  a <- grupo$tratamiento\n  b <- if (tiene_factor) grupo$factorB else rep(\"\",nrow(grupo))\n  ok <- is.finite(grupo$y) & !is.na(a) & !is.na(b)\n  if(!any(ok)) stop(\"No hay observaciones válidas para graficar.\")\n  a <- if(is.factor(a)) droplevels(a[ok]) else factor(a[ok])\n  b <- if(is.factor(b)) droplevels(b[ok]) else factor(b[ok])\n  y <- grupo$y[ok]\n  nax <- nlevels(a); nbx <- nlevels(b)\n  g <- expand.grid(ia=seq_len(nax),ib=seq_len(nbx))\n  g$tratamiento <- levels(a)[g$ia]; g$factorB <- levels(b)[g$ib]\n  idx <- (as.integer(b)-1L)*nax + as.integer(a)\n  vals <- split(y,factor(idx,levels=seq_len(nrow(g))),drop=FALSE)\n  g$n <- lengths(vals); g$media <- vapply(vals,function(v) if(length(v)) mean(v) else NA_real_,numeric(1)); g$de <- vapply(vals,sd,numeric(1))\n  g$error <- switch(tipo_error,se=g$de/sqrt(g$n),sd=g$de,none=rep(NA_real_,nrow(g)))\n  claves <- if(tiene_factor) paste(g$tratamiento,g$factorB,sep=\" × \") else g$tratamiento\n  g$cld <- if(isTRUE(mostrar_letras) && length(letras) && !is.null(names(letras))) as.character(letras[claves]) else rep(\"\",nrow(g))\n  g$cld[is.na(g$cld) | g$cld==\"—\" | duplicated(claves) | duplicated(claves,fromLast=TRUE)] <- \"\"\n  nota_interaccion <- \"\"\n  if(tipo==\"interaction\" && !tiene_factor) { tipo <- \"points\"; nota_interaccion <- \"Sin factor B: se muestran puntos por tratamiento.\" }\n  colors <- switch(paleta,classic=grDevices::hcl.colors(nax,\"Dark 3\"),viridis=grDevices::hcl.colors(nax,\"Viridis\"),soft=grDevices::hcl.colors(nax,\"Pastel 1\"),gray=grDevices::gray.colors(nax,start=.3,end=.7),grDevices::hcl.colors(nax,\"Dark 3\"))\n  g$x <- if(tiene_factor) g$ib + (g$ia-(nax+1)/2)*(.76/nax) else g$ia\n  ancho <- if(tiene_factor) .64/nax else .62\n  centro <- if(tiene_factor) seq_len(nbx) else seq_len(nax)\n  etiquetas <- if(tiene_factor) levels(b) else levels(a)\n  incluye_datos <- mostrar_datos || tipo==\"box\"\n  rango <- range(c(g$media,g$media-g$error,g$media+g$error,if(incluye_datos) y,if(tipo==\"bars\") 0),finite=TRUE)\n  amplitud <- diff(rango); if(!is.finite(amplitud) || amplitud<=0) amplitud <- max(.1,abs(rango[1])*.12)\n  alto <- rango + c(-.065,if(tiene_factor) .30 else .15)*amplitud\n  nrot <- length(etiquetas)>5L || max(nchar(etiquetas))>16L\n  p <- par(mar=c(if(nrot) 8 else 6,4.6,4.4,1.2),mgp=c(2.6,.7,0),\n    bty=if(estilo_limpio) \"l\" else \"o\",bg=if(estilo_limpio) \"#ffffff\" else \"#f4f8fb\",family=\"sans\")\n  on.exit(par(p),add=TRUE)\n  plot(NA,type=\"n\",xlim=c(.45,max(centro)+.55),ylim=alto,xaxt=\"n\",xlab=\"\",ylab=eje_y,main=titulo)\n  if(estilo_limpio) abline(h=axTicks(2),col=\"#e7edf1\",lty=1,lwd=.85)\n  axis(1,at=centro,labels=etiquetas,las=if(nrot) 2 else 1,cex.axis=if(nrot) .72 else .88)\n  if(nzchar(eje_x)) mtext(eje_x,side=1,line=if(nrot) 5.1 else 2.5)\n  color_borde <- \"#183c50\"\n  if(tipo==\"interaction\") {\n    for(j in seq_len(nax)) {\n      ii <- which(g$ia==j)\n      lines(g$x[ii],g$media[ii],col=colors[j],lty=1L+(j-1L)%%5L,lwd=1.7)\n    }\n  }\n  for(i in which(g$n>0L)) {\n    x <- g$x[i]; v <- vals[[i]]; m <- g$media[i]; err <- g$error[i]; tono <- colors[g$ia[i]]\n    if(tipo==\"bars\") rect(x-ancho/2,min(0,m),x+ancho/2,max(0,m),col=tono,border=color_borde,lwd=.65)\n    if(tipo==\"box\") boxplot(list(v),add=TRUE,at=x,boxwex=ancho,axes=FALSE,outline=!mostrar_datos,col=tono,border=color_borde,range=1.5)\n    if(mostrar_datos) {\n      d <- if(length(v)>1L) (((seq_along(v)*.618033988749895)%%1) - .5)*ancho*.78 else 0\n      points(x+d,v,pch=16,cex=.62,col=grDevices::adjustcolor(color_borde,.55))\n    }\n    if(is.finite(err) && err>0) {\n      segments(x,m-err,x,m+err,col=color_borde,lwd=1.12)\n      segments(x-ancho*.20,c(m-err,m+err),x+ancho*.20,c(m-err,m+err),col=color_borde,lwd=1.12)\n    }\n    if(tipo %in% c(\"points\",\"interaction\") || (tipo==\"box\" && is.finite(err)))\n      points(x,m,pch=if(tipo==\"box\") 23L else 21L+(g$ia[i]-1L)%%5L,bg=tono,col=color_borde,cex=.96)\n    if(nzchar(g$cld[i])) {\n      techo <- max(c(m,if(tipo==\"bars\") 0,if(is.finite(err)) m+err,if(incluye_datos) v),na.rm=TRUE)\n      text(x,techo+.021*amplitud,g$cld[i],pos=3,cex=.82)\n    }\n  }\n  if(tiene_factor) {\n    filas <- max(1L,min(4L,ceiling(sqrt(nax)))); nc <- ceiling(nax/filas)\n    legend(\"top\",legend=levels(a),ncol=nc,pch=21L+(seq_len(nax)-1L)%%5L,pt.bg=colors,\n      lty=if(tipo==\"interaction\") 1L+(seq_len(nax)-1L)%%5L else 0L,col=color_borde,cex=if(nax>8L) .68 else .80,bty=\"n\")\n  }\n  error_leyenda <- switch(tipo_error,se=\"Barras: ± EE muestral.\",sd=\"Barras: ± DE muestral.\",none=\"Sin barras de error.\")\n  if(tipo_error!=\"none\" && any(g$n==1L)) error_leyenda <- paste(error_leyenda,\"Sin barra si n = 1.\")\n  if(tipo==\"box\" && tipo_error!=\"none\") error_leyenda <- paste(error_leyenda,\"Rombo: media; línea de la caja: mediana.\")\n  if(mostrar_datos) error_leyenda <- paste(error_leyenda,\"Puntos: observaciones del análisis.\")\n  mtext(error_leyenda,side=3,line=.32,cex=.72)\n  if(mostrar_letras && !any(nzchar(g$cld))) nota_interaccion <- trimws(paste(nota_interaccion,\"No hay letras post hoc para este gráfico.\"))\n  if(nzchar(nota_interaccion)) mtext(nota_interaccion,side=1,line=if(nrot) 6.2 else 3.5,cex=.68)\n  invisible(g)\n}\ndibujar <- function() tagolab_grafico(grupo,tiene_factor,tipo,tipo_error,mostrar_datos,mostrar_letras,paleta,estilo_limpio,titulo,eje_x,eje_y,letras)\n";
let tagoPlotContexts=[], tagoPlotSequence=0, tagoPlotTimer, tagoPlotRunning=false, tagoPlotQueued=false, tagoPlotMade=false;
const plotHelpText="El gráfico usa los datos preparados del análisis seleccionado. Las letras solo se toman de ese post hoc.";
const customPlotInputIds=["scope","type","error","individual","letters","palette","title","x","y","clean","svg"];
const pf = name => get("plot-"+name);
function plotCurrentContext() {
  return tagoPlotContexts.find(context=>context.id===pf("scope").value);
}
function cancelTagoPlotTimer() {
  clearTimeout(tagoPlotTimer);
  tagoPlotQueued=false;
}
function invalidateTagoPlot() {
  ++tagoPlotSequence;
  cancelTagoPlotTimer();
  tagoPlotMade=false;
  tagoPlotContexts=[];
  pf("custom-output").replaceChildren();
  pf("custom-status").textContent="";
  pf("custom").hidden=true;
}
function acceptTagoPlotResults(records) {
  const contextRecords=records.filter(row=>row[0]==="contexto");
  const medias=records.filter(row=>row[0]==="media");
  cancelTagoPlotTimer();
  ++tagoPlotSequence;
  tagoPlotMade=false;
  pf("custom-output").replaceChildren();
  tagoPlotContexts=contextRecords.map(([,level,id,twoway,trt,second,response,n,averaged])=>{
    const factor=twoway==="TRUE", prefix=level+" · B = ", letters=new Map(), collisions=new Set();
    for(const [,scope,name,,letter] of medias){
      if(!letter||["—","NA"].includes(letter))continue;
      if(factor ? !scope.startsWith(prefix) : scope!==level)continue;
      const key=factor?name+" × "+scope.slice(prefix.length):name;
      if(letters.has(key))collisions.add(key);
      letters.set(key,letter);
    }
    for(const key of collisions)letters.delete(key);
    return {id,level,factor,trt,second,response,n,averaged:averaged==="TRUE",letters};
  });
  pf("scope").replaceChildren(...tagoPlotContexts.map(c=>new Option(c.level,c.id)));
  pf("custom").hidden=!tagoPlotContexts.length;
  updateTagoPlotContext();
  if(plotCurrentContext())get("plot-r-code").textContent=buildCustomTagoPlot(plotCurrentContext());
}
function syncTagoPlotControls() {
  const ctx=plotCurrentContext(), busy=taskBusy||tagoPlotRunning;
  pf("build").disabled=busy||!ctx;
  const interaction=pf("type").querySelector('option[value="interaction"]');
  if(interaction)interaction.disabled=!ctx?.factor;
  pf("letters").disabled=taskBusy||!ctx?.letters.size;
  pf("error").disabled=taskBusy;
  if(!ctx?.factor&&pf("type").value==="interaction")pf("type").value="bars";
}
function updateTagoPlotContext() {
  const ctx=plotCurrentContext();
  if(!ctx){syncTagoPlotControls();return;}
  pf("title").placeholder=ctx.response;
  pf("x").placeholder=pf("type").value==="interaction"?ctx.second:ctx.factor?ctx.trt+" × "+ctx.second:ctx.trt;
  pf("y").placeholder=ctx.response;
  const labels=ctx.letters.size ? (ctx.factor?"Hay letras del post hoc dentro de cada nivel del segundo factor.":"Hay letras del post hoc para esta salida.") : "Este resultado no tiene letras de un post hoc.";
  const n=new Intl.NumberFormat("es-AR").format(Number(ctx.n));
  pf("custom-status").textContent=n+(ctx.averaged?" observaciones después de promediar submuestras. ":" observaciones usadas en el gráfico. ")+labels;
  syncTagoPlotControls();
}
function buildCustomTagoPlot(ctx) {
  const allowed=(id,items,fallback)=>items.includes(pf(id).value)?pf(id).value:fallback;
  const s = value=>JSON.stringify(String(value));
  const b = value=>value?"TRUE":"FALSE";
  const txt=(id,fallback)=>s(pf(id).value.trim().slice(0,140)||fallback);
  const type=allowed("type",ctx.factor?["bars","box","points","interaction"]:["bars","box","points"],"bars");
  const corr=type==="interaction"?ctx.second:ctx.factor?ctx.trt+" × "+ctx.second:ctx.trt;
  const keys=[...ctx.letters.keys()], vals=[...ctx.letters.values()];
  const dict=keys.length?"setNames(c("+vals.map(s).join(",")+"),c("+keys.map(s).join(",")+"))":"character()";
  const id=Number(ctx.id);
  if(!Number.isSafeInteger(id)||id<1)throw new Error("Esta salida no tiene datos disponibles.");
  return [
    "local({",
    "# Gráfico personalizado. Se usan los datos preparados y la escala del análisis.",
    "  if (!exists('.tagolab_contextos',inherits=TRUE)) stop('Ejecutá primero el análisis guiado.')",
    "  grupo <- .tagolab_contextos[["+id+"]] ",
    "  tiene_factor <- "+b(ctx.factor),
    "  tipo <- "+s(type),
    "  tipo_error <- "+s(allowed("error",["se","sd","none"],"se")),
    "  mostrar_datos <- "+b(pf("individual").checked),
    "  mostrar_letras <- "+b(pf("letters").checked&&keys.length>0),
    "  paleta <- "+s(allowed("palette",["classic","viridis","soft","gray"],"classic")),
    "  estilo_limpio <- "+b(pf("clean").checked),
    "  titulo <- "+txt("title",ctx.response),
    "  eje_x <- "+txt("x",corr),
    "  eje_y <- "+txt("y",ctx.response),
    "  letras <- "+dict,
    "  solicita_svg <- "+b(pf("svg").checked),
    TAGO_PLOT_RENDERER,
    "  dibujar()",
    "  if (solicita_svg) {",
    "    escritorio <- exists('.tagolab_repro_dir',inherits=TRUE)",
    "    destino_grafico <- if (escritorio) tempfile(pattern='personalizado-',tmpdir=.tagolab_repro_dir,fileext='.svg') else tempfile(fileext='.svg')",
    "    tryCatch({",
    "      if (isTRUE(tryCatch(requireNamespace('svglite',quietly=TRUE),error=function(e) FALSE))) svglite::svglite(destino_grafico,width=8,height=5.5,bg='white')",
    "      else if (isTRUE(capabilities('cairo'))) grDevices::svg(destino_grafico,width=8,height=5.5,bg='white')",
    "      else stop('no hay dispositivo SVG disponible (svglite o Cairo)')",
    "      tryCatch(dibujar(),finally=invisible(grDevices::dev.off()))",
    "      if(!file.exists(destino_grafico) || !isTRUE(file.info(destino_grafico)$size>0)) stop('el dispositivo no completó el archivo')",
    "      if(escritorio) cat('SVG: ',destino_grafico,'\\n',sep='')",
    "      else cat('@@tagoplot|',utils::URLencode(destino_grafico,reserved=TRUE),'\\n',sep='')",
    "    },error=function(e){unlink(destino_grafico); cat('SVG no disponible: ',conditionMessage(e),'. Se conserva el gráfico base','\\n',sep='')})",
    "  }",
    "})"
  ].join("\n");
}
function scheduleTagoPlotPreview() {
  clearTimeout(tagoPlotTimer);
  updateTagoPlotContext();
  const ctx=plotCurrentContext();
  if(!ctx)return;
  get("plot-r-code").textContent=buildCustomTagoPlot(ctx);
  if(!tagoPlotMade)return;
  tagoPlotTimer=setTimeout(()=>void drawTagoPlotNow(),300);
}
function plotDownload(figure,bytes,svg,caption) {
  const img=new Image();
  img.alt=caption;
  img.src=bytes;
  figure.append(img);
  const foot=document.createElement("figcaption");
  const png=document.createElement("a");
  png.href=bytes;png.download="TagoLab-grafico-personalizado.png";png.textContent="Descargar PNG";
  foot.append(png);
  if(svg) {
    const link=document.createElement("a");
    link.href=svg;link.download="TagoLab-grafico-personalizado.svg";link.textContent="Descargar SVG";
    foot.append(link);
  }
  figure.append(foot);
}
async function drawTagoPlotNow() {
  const ctx=plotCurrentContext();
  if(!ctx||taskBusy)return;
  if(tagoPlotRunning){tagoPlotQueued=true;return;}
  const seq=tagoPlotSequence;
  tagoPlotRunning=true;
  syncTagoPlotControls();
  pf("custom-status").textContent="Actualizando el gráfico en R…";
  let engine,shelter,svg;
  try {
    const code=buildCustomTagoPlot(ctx);
    get("plot-r-code").textContent=code;
    engine=await startR();
    shelter=await new engine.Shelter();
    const captured=await shelter.captureR(code,{withAutoprint:true,captureGraphics:true});
    const bitmaps=captured.images||[];
    try {
      if(seq!==tagoPlotSequence)return;
      const lines=captured.output.map(item=>typeof item.data==="string"?item.data:"").filter(Boolean).join("\n").split(/\r?\n/);
      const messages=lines.filter(line=>line.trim()&&!line.startsWith("@@tagoplot|"));
      const paths=lines.filter(line=>line.startsWith("@@tagoplot|")).map(line=>decodeURIComponent(line.slice("@@tagoplot|".length)));
      for(const path of paths) {
        try {
          const text=new TextDecoder().decode(await engine.FS.readFile(path));
          if(new DOMParser().parseFromString(text,"image/svg+xml").documentElement?.localName!=="svg")throw Error("SVG incompleto");
          svg="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(text);
        } catch(err) { messages.push("No se pudo abrir el SVG. El PNG sigue disponible."); }
        finally { try {await engine.FS.unlink(path);} catch{} }
      }
      if(seq!==tagoPlotSequence)return;
      if(!bitmaps.length)throw new Error("R no devolvió un gráfico para esta combinación.");
      const canvas=document.createElement("canvas");
      canvas.width=bitmaps[0].width;canvas.height=bitmaps[0].height;
      canvas.getContext("2d").drawImage(bitmaps[0],0,0);
      const figure=document.createElement("figure");
      plotDownload(figure,canvas.toDataURL("image/png"),svg,pf("title").value||ctx.response);
      pf("custom-output").replaceChildren(figure);
      const last=tagoTrace.steps.at(-1);
      if(last?.kind==="Gráfico personalizado") last.code=code;
      else traceTago("Gráfico personalizado",code);
      tagoPlotMade=true;
      pf("custom-status").textContent=(messages.length?messages.join(" ")+" ":"") + plotHelpText;
    } finally { for(const img of bitmaps) img.close(); }
  } catch(err) {
    if(seq===tagoPlotSequence)pf("custom-status").textContent="No se actualizó el gráfico. "+err.message;
  } finally {
    try {if(shelter)await shelter.purge();} finally {
      tagoPlotRunning=false;
      syncTagoPlotControls();
      if(tagoPlotQueued&&!taskBusy){tagoPlotQueued=false;clearTimeout(tagoPlotTimer);tagoPlotTimer=setTimeout(()=>void drawTagoPlotNow(),0);}
    }
  }
}
pf("build").onclick=()=>{clearTimeout(tagoPlotTimer);void drawTagoPlotNow();};
for(const id of customPlotInputIds)pf(id).addEventListener(["title","x","y"].includes(id)?"input":"change",scheduleTagoPlotPreview);

function currentTagoPlotPlan() {
  const ctx=plotCurrentContext();
  if(!ctx||!pf("custom").open)return "";
  const code=buildCustomTagoPlot(ctx);
  return tagoTrace.steps.at(-1)?.code===code?"":code;
}
