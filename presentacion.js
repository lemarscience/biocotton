"use strict";
const colores={"Aminoácidos":"#2368aa","Hormonal":"#b93840","Trichoderma":"#24764e","Testigo":"#606c76"};
const variables={altura:"altura_cm",area:"area_cm2",raiz:"raiz_ml",peso:"hojas_g"};
const biomassMeans = window.DATOS_BIOMASA?.medias || [];
const biomassCodes = {"Aminoácidos":"BIO3","Hormonal":"BIO1","Trichoderma":"BIO2","Testigo":"TESTIGO"};
const totalDryWeight = "TOTAL PS(g)";
const rootVolume = "Volumen raices(mL)";
const biomassMean = (soil, treatment, variable) => biomassMeans.find(row =>
 row.suelo === soil.toUpperCase() && row.tratamiento === biomassCodes[treatment] && row.variable === variable);
const formato=new Intl.NumberFormat("es-AR",{minimumFractionDigits:2,maximumFractionDigits:2});
for(const grafico of document.querySelectorAll(".graficos[data-variable]")){
 const clave=variables[grafico.dataset.variable];
 const suelos=["Pobre","Rico"].map(suelo=>({
  suelo,datos:Object.keys(colores).map(tratamiento=>{
   const valores=PLANTAS.filter(p=>p.sueloTipo===suelo&&p.tratamiento===tratamiento).map(p=>PRELIMINARES[p.id]?.[clave]).filter(Number.isFinite);
   const media=grafico.dataset.variable==="pesoTotal"
    ? biomassMean(suelo, tratamiento, totalDryWeight)?.media ?? null
    : valores.length?valores.reduce((s,v)=>s+v,0)/valores.length:null;
   return {tratamiento,media};
  })
 }));
 const max=Math.max(1,...suelos.flatMap(s=>s.datos.map(d=>d.media)));
 grafico.innerHTML=suelos.map(({suelo,datos})=>'<div class="grupo"><strong>Suelo '+suelo.toLowerCase()+'</strong>'+datos.map(({tratamiento,media})=>
 '<div class="barra"><span>'+tratamiento+'</span><i aria-hidden="true"><b style="background:'+colores[tratamiento]+';width:'+((media??0)/max*100)+'%"></b></i><strong>'+ (media===null?"—":formato.format(media))+'</strong></div>').join("")+'</div>').join("");
}

const germColores=[["testigo","Testigo","#606c76"],["bio1","Hormonal","#b93840"],["bio2","Trichoderma","#24764e"],["bio3","Aminoácidos","#2368aa"]];
function addSlideResult(table, label, values, color) {
 const row = table.insertRow();
 const heading = document.createElement("th");
 heading.scope = "row";
 heading.textContent = label;
 heading.style.setProperty("--treatment-color", color);
 row.append(heading);
 for (const value of values) row.insertCell().textContent = value;
}
const germTable = document.getElementById("slideGermResults");
for (const [key, label, color] of germColores) {
 const values = ["env", "sin"].flatMap(state => ["emergencia", "normalidad"].map(variable => {
  const sample = [1, 2, 3].map(rep => GERMINACION[12][`${key}-${state}-${rep}`]?.[variable]).filter(Number.isFinite);
  if (!sample.length) return "—";
  const mean = sample.reduce((sum, value) => sum + value, 0) / sample.length;
  const sd = sample.length > 1 ? Math.sqrt(sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (sample.length - 1)) : null;
  return formato.format(mean) + " ± " + (sd === null ? "—" : formato.format(sd));
 }));
 addSlideResult(germTable, label, values, color);
}
const growthTable = document.getElementById("slideGrowthResults");
for (const soil of ["Pobre", "Rico"]) {
 for (const [label, color] of Object.entries(colores)) {
  const values = [rootVolume, totalDryWeight].map(variable => {
   const row = biomassMean(soil, label, variable);
   return row ? `${formato.format(row.media)} ± ${formato.format(row.desvio)} · ${row.duncan || "—"}` : "—";
  });
  addSlideResult(growthTable, soil + " · " + label, values, color);
 }
}
for(const grafico of document.querySelectorAll("[data-germ-dia]")){
 const registros=GERMINACION[grafico.dataset.germDia];
 const metric = grafico.dataset.germVariable || "emergencia";
 const unit = metric === "emergencia" ? "%" : "cm";
 const groups = [["env","Envejecidas"],["sin","Sin envejecer"]].map(([estado,titulo])=>({
  titulo,
  means: germColores.map(([tr,nombre,color])=>{
   const values=[1,2,3].map(rep=>registros[[tr,estado,rep].join("-")]?.[metric]).filter(Number.isFinite);
   return {nombre, color, media: values.length ? values.reduce((s,v)=>s+v,0)/values.length : null};
  })
 }));
 const max = unit === "%" ? 100 : Math.max(1, ...groups.flatMap(group => group.means.map(row => row.media ?? 0)));
 grafico.innerHTML=groups.map(({titulo, means})=>{
  const barras=means.map(({nombre,color,media})=>'<div class="barra"><span>'+nombre+'</span><i aria-hidden="true"><b style="background:'+color+';width:'+((media??0)/max*100)+'%"></b></i><strong>'+(media===null?"—":formato.format(media)+" "+unit)+'</strong></div>').join("");
  return '<div class="grupo"><strong>'+titulo+'</strong>'+barras+'</div>';
 }).join("");
}

const filminas=[...document.querySelectorAll("#filminas .filmina")];
const anterior=document.getElementById("anterior"),siguiente=document.getElementById("siguiente");
const contador=document.getElementById("pagina");
const saltar=document.getElementById("saltarFilmina");
let chapterGroup;
filminas.forEach((filmina, index) => {
 const chapter = filmina.dataset.chapter || "Presentación";
 if (chapterGroup?.label !== chapter) {
  chapterGroup = document.createElement("optgroup");
  chapterGroup.label = chapter;
  saltar.append(chapterGroup);
 }
 const title = filmina.querySelector("h2,h1")?.textContent || "Portada";
 chapterGroup.append(new Option((index + 1) + " · " + title, String(index)));
});
const germinacion=document.getElementById("entradaGerminacion"),crecimiento=document.getElementById("entradaCrecimiento");
let pagina=0;
const ajustarCarrusel=iniciarCarruselPortada(document.getElementById("fotosPortada"));

function destinoEnsayo(ref,id){
 const url=new URL(ref,location.href);
 url.searchParams.set("desde",id);
 return url.href;
}
for(const enlace of document.querySelectorAll('article[id] a[href^="visor.html"],article[id] a[href^="index.html"][href$="#germinacion"]')){
 enlace.href=destinoEnsayo(enlace.getAttribute("href"),enlace.closest("article").id);
}
function mostrarFilmina(indice,guardar=true){
 const anteriorPagina=pagina;
 pagina=Math.max(0,Math.min(filminas.length-1,indice));
 const activa=filminas[pagina];
 if(pagina!==anteriorPagina)activa.dataset.direccion=pagina<anteriorPagina?"atrás":"adelante";
 filminas.forEach((filmina,i)=>filmina.hidden=i!==pagina);
 anterior.disabled=pagina===0;
 siguiente.disabled=pagina===filminas.length-1;
 contador.textContent=(pagina+1)+" / "+filminas.length;
 saltar.value=String(pagina);
 germinacion.href=destinoEnsayo("index.html#germinacion",activa.id);
 crecimiento.href=destinoEnsayo("visor.html",activa.id);
 if(guardar&&location.hash!=="#"+activa.id){
  try{history.replaceState(null,"","#"+activa.id)}
  catch{location.hash=activa.id}
 }
 ajustarCarrusel();
 document.getElementById("filminas").scrollTop=0;
 window.scrollTo(0,0);
 if(guardar&&pagina!==anteriorPagina)document.dispatchEvent(new Event("tesis:filmina"));
}
function leerFilmina(){
 if(!habilitada)return;
 const indice=filminas.findIndex(f=>"#"+f.id===location.hash);
 mostrarFilmina(indice<0?0:indice,false);
}
anterior.onclick=()=>mostrarFilmina(pagina-1);
siguiente.onclick=()=>mostrarFilmina(pagina+1);
saltar.onchange=()=>mostrarFilmina(Number(saltar.value));
document.getElementById("filminas").onclick=e=>{
 if(e.target.closest("a,button,input,select,textarea")||window.getSelection()?.toString())return;
 mostrarFilmina(pagina+1);
};
document.addEventListener("keydown",e=>{
 if(!habilitada||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest("input,select,textarea"))return;
 if((e.key===" "||e.key==="Enter")&&e.target.closest("a,button"))return;
 const destinos={ArrowLeft:pagina-1,ArrowUp:pagina-1,PageUp:pagina-1,Backspace:pagina-1,
  ArrowRight:pagina+1,ArrowDown:pagina+1,PageDown:pagina+1," ":pagina+1,Enter:pagina+1,
  Home:0,End:filminas.length-1};
 if(!Object.hasOwn(destinos,e.key))return;
 e.preventDefault();
 mostrarFilmina(destinos[e.key]);
});
window.addEventListener("hashchange",leerFilmina);

const acceso=document.getElementById("accesoPresentacion");
const presentacion=document.getElementById("presentacion");
const formAcceso=document.getElementById("formAcceso");
const clavePresentacion=document.getElementById("clavePresentacion");
const errorAcceso=document.getElementById("errorAcceso");
const sesionPresentacion="tesis-presentacion-desbloqueada";
let habilitada=false;
function abrirPresentacion(){
 habilitada=true;
 acceso.hidden=true;
 presentacion.hidden=false;
 presentacion.focus({preventScroll:true});
 leerFilmina();
}
formAcceso.addEventListener("submit",e=>{
 e.preventDefault();
 if(clavePresentacion.value!=="512837"){
  errorAcceso.textContent="La clave es incorrecta.";
  clavePresentacion.setAttribute("aria-invalid","true");
  clavePresentacion.select();
  return;
 }
 try{sessionStorage.setItem(sesionPresentacion,"1")}catch{}
 clavePresentacion.value="";
 abrirPresentacion();
});
clavePresentacion.addEventListener("input",()=>{
 clavePresentacion.removeAttribute("aria-invalid");errorAcceso.textContent="";
});
try{if(sessionStorage.getItem(sesionPresentacion)==="1")abrirPresentacion()}catch{}
