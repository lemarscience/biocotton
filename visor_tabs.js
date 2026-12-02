(() => {
"use strict";
const $=id=>document.getElementById(id),layout=document.querySelector(".layout"),left=layout.querySelector(".left"),mesada=left.querySelector(".mesada"),aside=$("datosLaterales"),leaf=$("area-foliar"),variablesFrame=$("growthVariablesFrame"),graphsFrame=$("growthGraphsFrame"),positions=$("positions"),sun=$("sunPanel"),distribution=[...left.querySelectorAll("details.panel.solar")].find(x=>x!==positions);
layout.id="growthLayout";
const nav=document.createElement("nav");nav.className="growth-tabs";nav.setAttribute("role","tablist");nav.setAttribute("aria-label","Vistas del ensayo de crecimiento");const home=document.createElement("a");home.href="index.html";home.textContent="← Inicio";home.setAttribute("role","presentation");home.className="growth-home";nav.append(home);
const panes=[["growthScene","Mesada 3D",[mesada,aside]],["growthVariables","Variables",[variablesFrame]],["growthGraphs","Gráficas",[graphsFrame]],["growthLeaf","Área foliar",[leaf]]];
layout.replaceChildren(nav);
for(const [id,label,nodes] of panes){const b=document.createElement("button");b.type="button";b.id="tab-"+id;b.setAttribute("role","tab");b.setAttribute("aria-controls",id);b.setAttribute("aria-selected","false");b.tabIndex=-1;b.textContent=label;nav.append(b);const p=document.createElement("section");p.id=id;p.className="growth-pane";p.setAttribute("role","tabpanel");p.setAttribute("aria-labelledby",b.id);p.hidden=true;if(id==="growthScene")p.classList.add("growth-main-layout");if(id==="growthVariables"||id==="growthGraphs")p.classList.add("growth-variable-pane");nodes.filter(Boolean).forEach(n=>{n.hidden=false;p.append(n)});layout.append(p);b.onclick=()=>activate(id)}
const consultaLink = document.createElement("a");
consultaLink.className = "consulta-nav-link";
consultaLink.href = "consultas.html?ensayo=crecimiento";
consultaLink.textContent = "Consultar datos";
nav.append(consultaLink);
const returnLink=$("volverPresentacion");
if(!returnLink.hidden){
 returnLink.classList.add("growth-home");
 home.after(returnLink);
}
function resizeVariables(){if(variablesFrame.contentWindow)variablesFrame.contentWindow.dispatchEvent(new Event("resize"))}
function activate(id){for(const [key] of panes){const active=id===key,b=$("tab-"+key),p=$(key);b.setAttribute("aria-selected",String(active));b.tabIndex=active?0:-1;p.hidden=!active}if(id==="growthLeaf")leaf.hidden=false;if(id==="growthScene"&&typeof activateInfo==="function")activateInfo("estadisticas");if(id==="growthGraphs"&&!graphsFrame.src)graphsFrame.src="crecimiento_graficas.html?v=2";if(id==="growthVariables"){if(!variablesFrame.src||variablesFrame.src==="about:blank")variablesFrame.src="curva_tratamientos.html?embedded=1";else requestAnimationFrame(resizeVariables)}layout.dataset.active=id;requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")))}
variablesFrame.addEventListener("load",()=>{if(layout.dataset.active==="growthVariables")resizeVariables()});
nav.onkeydown=e=>{const bs=[...nav.querySelectorAll('[role="tab"]')],i=bs.indexOf(e.target);if(i<0)return;const n={ArrowLeft:(i+bs.length-1)%bs.length,ArrowUp:(i+bs.length-1)%bs.length,ArrowRight:(i+1)%bs.length,ArrowDown:(i+1)%bs.length,Home:0,End:bs.length-1}[e.key];if(n===undefined)return;e.preventDefault();bs[n].click();bs[n].focus()};
document.querySelector(".portal-nav").addEventListener("click",e=>{const a=e.target.closest("a");if(a?.hash==="#area-foliar")activate("growthLeaf")});
window.addEventListener("hashchange",()=>{if(location.hash==="#area-foliar")activate("growthLeaf");if(location.hash==="#variables")activate("growthVariables")});
const contextTabs=aside.querySelector(".datos-tabs");contextTabs.replaceChildren();
const contextSolar=document.createElement("section");contextSolar.id="growthContextSun";contextSolar.className="panel inspector growth-context-sun";contextSolar.setAttribute("role","tabpanel");contextSolar.setAttribute("aria-label","Sol y entorno");contextSolar.append(sun);
const contextDesign=document.createElement("section");contextDesign.id="growthContextDesign";contextDesign.className="panel inspector growth-context-design";contextDesign.setAttribute("role","tabpanel");contextDesign.setAttribute("aria-label","Diseño experimental");[positions,distribution].filter(Boolean).forEach(n=>contextDesign.append(n));aside.append(contextSolar,contextDesign);
const infoViews=[["estadisticas","Estadísticas",$("estadisticas")],["listaMacetas","Macetas",$("listaMacetas")],["growthContextSun","Sol",contextSolar],["growthContextDesign","Diseño",contextDesign]];
function activateInfo(id){for(const [key,label,panel] of infoViews){const b=contextTabs.querySelector(`[data-info="${key}"]`),active=key===id;panel.hidden=!active;b.setAttribute("aria-selected",String(active));b.tabIndex=active?0:-1}}
for(const [id,label,panel] of infoViews){panel.hidden=true;panel.setAttribute("role","tabpanel");const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.info=id;b.id="tab-"+id;b.setAttribute("role","tab");b.setAttribute("aria-controls",panel.id);b.setAttribute("aria-selected","false");b.tabIndex=-1;panel.setAttribute("aria-labelledby",b.id);contextTabs.append(b);b.onclick=()=>activateInfo(id)}
contextTabs.onkeydown=e=>{const bs=[...contextTabs.querySelectorAll('[role="tab"]')],i=bs.indexOf(e.target);if(i<0)return;const n={ArrowLeft:(i+bs.length-1)%bs.length,ArrowRight:(i+1)%bs.length,Home:0,End:bs.length-1}[e.key];if(n===undefined)return;e.preventDefault();bs[n].click();bs[n].focus()};activateInfo("estadisticas");aside.hidden=true;$("toggleSelectionData").setAttribute("aria-expanded","false");
const fs=$("ampliarMesada"), fullscreenRoot=document.documentElement;
fs.onclick=async()=>{
 try{
  if(document.fullscreenElement===fullscreenRoot)await document.exitFullscreen();
  else await ampliarEnsayo(fullscreenRoot);
 }catch{
  // La vista ya ocupa la ventana aunque el navegador rechace el modo nativo.
 }
};
function sync(){
 const active=document.fullscreenElement===fullscreenRoot;
 fs.title=active?"Salir de pantalla completa":"Pantalla completa";
 fs.setAttribute("aria-label",fs.title);
 fs.setAttribute("aria-pressed",String(active));
}
document.addEventListener("fullscreenchange",sync);
layout.classList.add("growth-window");
activate(location.hash==="#area-foliar"?"growthLeaf":location.hash==="#variables"?"growthVariables":"growthScene");
layout.removeAttribute("aria-busy");
sync();
})();
