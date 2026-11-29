"use strict";
const leafUI=id=>document.getElementById(id);
let leafIds=[],leafId="",leafOutlined=true;
const leafNumber=new Intl.NumberFormat("es-AR",{maximumFractionDigits:2});
const leafCrops = new Map();
const leafPhotoRequests = new WeakMap();

function leafPhotoBounds(canvas, type) {
 const {width, height} = canvas;
 const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
 const pixelAt = (x, y) => (y * width + x) * 4;
 if (type === "planta") {
  const lightBackground = [pixelAt(0, 0), pixelAt(width - 1, 0), pixelAt(0, height - 1), pixelAt(width - 1, height - 1)]
   .every(i => Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 210);
  if (!lightBackground) return null;
  const columns = new Uint16Array(width);
  for (let i = 0; i < pixels.length; i += 4) {
   if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 218) columns[(i / 4) % width]++;
  }
  const left = columns.findIndex(count => count >= 3);
  const right = columns.findLastIndex(count => count >= 3);
  return left < right ? [left, 0, right, height - 1] : null;
 }

 // Keep the full footprint of each leaf component, including ones close to an edge.
 const mask = new Uint8Array(width * height);
 for (let j = 0; j < mask.length; j++) {
  const i = j * 4;
  const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
  const green = g > 26 && g - b >= 12 && g >= r - 3 && Math.max(r, g, b) - Math.min(r, g, b) >= 19;
  const outline = type === "contornos" && (
   (g > 130 && g - r > 27 && b - r > 12) ||
   (r > 165 && g > 75 && r - g > 20 && g - b > 35)
  );
  mask[j] = Number(green || outline);
 }
 const queue = new Int32Array(mask.length);
 let left = width, top = height, right = -1, bottom = -1;
 const minSize = Math.max(12, Math.round(mask.length * .00045));
 for (let start = 0; start < mask.length; start++) {
  if (!mask[start]) continue;
  mask[start] = 0;
  queue[0] = start;
  let size = 1, x0 = width, y0 = height, x1 = 0, y1 = 0;
  for (let head = 0; head < size; head++) {
   const position = queue[head], x = position % width, y = Math.floor(position / width);
   x0 = Math.min(x0, x); x1 = Math.max(x1, x);
   y0 = Math.min(y0, y); y1 = Math.max(y1, y);
   if (x > 0 && mask[position - 1]) { mask[position - 1] = 0; queue[size++] = position - 1; }
   if (x + 1 < width && mask[position + 1]) { mask[position + 1] = 0; queue[size++] = position + 1; }
   if (y > 0 && mask[position - width]) { mask[position - width] = 0; queue[size++] = position - width; }
   if (y + 1 < height && mask[position + width]) { mask[position + width] = 0; queue[size++] = position + width; }
  }
  if (size < minSize) continue;
  left = Math.min(left, x0); right = Math.max(right, x1);
  top = Math.min(top, y0); bottom = Math.max(bottom, y1);
 }
 if (right - left < width * .25 || bottom - top < height * .18) return null;
 return [left, top, right, bottom];
}

async function framedLeafPhoto(source, type) {
 const image = new Image();
 image.src = source;
 await image.decode();
 const sample = document.createElement("canvas");
 const scale = Math.min(1, 420 / Math.max(image.naturalWidth, image.naturalHeight));
 sample.width = Math.max(1, Math.round(image.naturalWidth * scale));
 sample.height = Math.max(1, Math.round(image.naturalHeight * scale));
 const context = sample.getContext("2d", {willReadFrequently: true});
 if (!context) return source;
 context.drawImage(image, 0, 0, sample.width, sample.height);
 const bounds = leafPhotoBounds(sample, type);
 if (!bounds) return source;
 const [left, top, right, bottom] = bounds;
 const horizontalPadding = Math.ceil(sample.width * (type === "planta" ? .035 : .025));
 const verticalPadding = Math.ceil(sample.height * .045);
 const x = Math.floor(Math.max(0, left - horizontalPadding) * image.naturalWidth / sample.width);
 const y = Math.floor(Math.max(0, top - verticalPadding) * image.naturalHeight / sample.height);
 const endX = Math.ceil(Math.min(sample.width, right + horizontalPadding + 1) * image.naturalWidth / sample.width);
 const endY = Math.ceil(Math.min(sample.height, bottom + verticalPadding + 1) * image.naturalHeight / sample.height);
 sample.width = endX - x;
 sample.height = endY - y;
 sample.getContext("2d").drawImage(image, x, y, sample.width, sample.height, 0, 0, sample.width, sample.height);
 return sample.toDataURL("image/jpeg", .94);
}

function showFramedLeafPhoto(target, id, type) {
 const key = id + ":" + type;
 if (leafPhotoRequests.get(target) === key) return;
 leafPhotoRequests.set(target, key);
 target.removeAttribute("src");
 if (!leafCrops.has(key)) {
  const pending = recurso(id, type).then(source => framedLeafPhoto(source, type).catch(() => source));
  leafCrops.set(key, pending);
  if (leafCrops.size > 18) leafCrops.delete(leafCrops.keys().next().value);
 }
 leafCrops.get(key).then(source => {
  if (leafPhotoRequests.get(target) === key) target.src = source;
 }).catch(() => {
  leafCrops.delete(key);
  if (leafPhotoRequests.get(target) === key) leafPhotoRequests.delete(target);
 });
}

function actualizarGaleriaFoliar(group,selection){
 const ids=group.map(plant=>plant.id).filter(id=>Object.hasOwn(FOLIAR,id));
 const select=leafUI("leafPlant");
 if(ids.join()!==leafIds.join()){
  select.replaceChildren(...ids.map(id=>new Option(id,id)));
  leafIds=ids;
 }
 leafId=ids.includes(selection)?selection:ids.includes(leafId)?leafId:(ids[0]||"");
 select.value=leafId;
 pintarGaleriaFoliar();
}
function pintarGaleriaFoliar(){
 const d=FOLIAR[leafId],index=leafIds.indexOf(leafId);
 leafUI("leafBody").hidden=!d;leafUI("leafScene").disabled=!d;
 leafUI("leafPrev").disabled=index<=0;leafUI("leafNext").disabled=index<0||index===leafIds.length-1;
 leafUI("leafIndex").textContent=d?(index+1)+" de "+leafIds.length:"Sin registros para este filtro";
 if(!d)return;
 const area=n=>leafNumber.format(n)+" cm²";
 for(const [id,value] of [["leafTotal",d.total],["leafStages",d.etapas],["leafOther",d.otras]])leafUI(id).textContent=area(value);
 leafUI("leafPlantId").textContent=leafId;
 mostrarPreliminares(leafId);
 const measurement = PRELIMINARES[leafId];
 const quick = measurement ? [
  ["Altura final", measurement.altura_cm, " cm"],
  ["Nudos totales", measurement.nudos, ""],
  ["Volumen de raíces", measurement.raiz_ml, " mL"],
  ["Peso seco de hojas", measurement.hojas_g, " g"]
 ] : [];
 leafUI("leafQuickData").replaceChildren(...quick.flatMap(([label, value, unit]) => {
  const term = document.createElement("dt"), result = document.createElement("dd");
  term.textContent = label;
  result.textContent = Number.isFinite(value) ? leafNumber.format(value) + unit : "—";
  return [term, result];
 }));
 const hasPortrait=Boolean(d.originalPlanta),showOutline=!hasPortrait||leafOutlined;
 leafUI("leafLeftCaption").textContent=hasPortrait?"Planta entera":"Foto original de las hojas";
 leafUI("leafMissing").hidden=hasPortrait;
 showFramedLeafPhoto(leafUI("leafPortrait"),leafId,hasPortrait?"planta":"hojas");
 leafUI("leafPortrait").alt=(hasPortrait?"Planta entera ":"Hojas fotografiadas de ")+leafId;
 leafUI("leafPlantLink").href=hasPortrait?d.originalPlanta:d.originalHojas;
 const image="foto.html?id="+leafId+"&tipo=contornos";
 showFramedLeafPhoto(leafUI("leafImage"),leafId,showOutline?"contornos":"hojas");leafUI("leafImage").alt=(showOutline?"Contornos medidos de ":"Fotografía de las hojas de ")+leafId;
 leafUI("leafLink").href=showOutline?image:d.originalHojas;
 leafUI("leafModes").hidden=!hasPortrait;
 leafUI("leafOutline").setAttribute("aria-pressed",String(showOutline));leafUI("leafPhoto").setAttribute("aria-pressed",String(!showOutline));
 leafUI("leafLegend").hidden=!showOutline;leafUI("leafNote").textContent=d.nota;leafUI("leafNote").hidden=!d.nota;
 leafUI("leafRows").replaceChildren(...d.hojas.map(([etapa,n,area,largo,ancho])=>{
  const row=document.createElement("tr");
  for(const value of [etapa,n||"—",area,largo,ancho])row.insertCell().textContent=typeof value==="number"?leafNumber.format(value):value??"—";
  return row;
 }));
}
function elegirFoliar(id){leafId=id;leafUI("leafPlant").value=id;pintarGaleriaFoliar()}
leafUI("leafPlant").onchange=e=>elegirFoliar(e.target.value);
leafUI("leafPrev").onclick=()=>elegirFoliar(leafIds[leafIds.indexOf(leafId)-1]);
leafUI("leafNext").onclick=()=>elegirFoliar(leafIds[leafIds.indexOf(leafId)+1]);
leafUI("leafOutline").onclick=()=>{leafOutlined=true;pintarGaleriaFoliar()};
leafUI("leafPhoto").onclick=()=>{leafOutlined=false;pintarGaleriaFoliar()};
leafUI("leafOpenData").onclick=()=>leafUI("leafDataDialog").showModal();
const leafPlantPhoto = leafUI("leafPortrait");
const leafPair = leafPlantPhoto.closest(".leaf-pair");
function fitLeafPortraitWidth() {
 const viewport = leafPlantPhoto.parentElement;
 if (!leafPlantPhoto.naturalHeight || !viewport.clientHeight) return;
 const fittedWidth = Math.ceil(leafPlantPhoto.naturalWidth / leafPlantPhoto.naturalHeight * (viewport.clientHeight - 8)) + 10;
 leafPair.style.setProperty("--portrait-width", fittedWidth + "px");
}
leafPlantPhoto.addEventListener("load", fitLeafPortraitWidth);
new ResizeObserver(fitLeafPortraitWidth).observe(leafPair);
leafUI("leafScene").onclick=()=>{
 const plant=leafUI("plant");plant.value=leafId;plant.dispatchEvent(new Event("change"));
 leafUI("tab-growthScene")?.click();
};
