"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const {metrics,parse,spreadSummary}=consultasAlgodon;
  const entries=new Map();
  const treatments=["Hormonal","Aminoácidos","Trichoderma","Testigo"];
  const soils=["","en suelo pobre","en suelo rico"];
  const seeds=["","en semillas envejecidas","en semillas sin envejecer"];
  const pairs=treatments.flatMap((a,i)=>treatments.slice(i+1).map(b=>[a,b]));
  const growth=metrics.filter(metric=>metric.source==="crecimiento");
  const germ=metrics.filter(metric=>metric.source==="germinacion");

  function add(category, trial, text) {
    const query=text.replace(/\s+/g," ").trim();
    if (!entries.has(query)) {
      try {
        const plan=parse(query,trial);
        if(plan.spread)spreadSummary(plan);
        entries.set(query,{category,trial,query});
      } catch {
        // Un cruce sin observaciones válidas no se ofrece como ejemplo.
      }
    }
  }

  const growthTrial="crecimiento", germTrial="germinacion";
  for (const [text,category] of [
    ["¿Cuál es la planta más alta?","Plantas destacadas"],
    ["Analizame las 5 plantas con más área foliar","Plantas destacadas"],
    ["¿Qué bloque tiene más desvío de altura final?","Variabilidad"],
    ["¿Qué tratamiento tiene más desvío de peso seco total?","Variabilidad"],
    ["¿Qué suelo tiene más ruido en volumen de raíces?","Variabilidad"],
    ["¿Cuál es la variable con mayor coeficiente de variación?","Variabilidad"],
    ["Duncan de volumen de raíces","Análisis estadístico"]
  ]) add(category,growthTrial,text);

  growth.forEach((metric,index) => {
    const name=metric.label.toLowerCase();
    for (const soil of soils) {
      add("Comparaciones",growthTrial,`Compará ${name} por tratamiento ${soil}`);
      add("Distribuciones",growthTrial,`Diagrama de caja de ${name} ${soil}`);
      add("Plantas destacadas",growthTrial,`Analizame las 5 plantas con más ${name} ${soil}`);
      add("Plantas destacadas",growthTrial,`Decime la planta con menos ${name} ${soil}`);
      for (const [a,b] of pairs) add("Comparaciones",growthTrial,`Compará ${name} entre ${a} y ${b} ${soil}`);
    }
    for(const block of [1,2,3]) {
      add("Macetas y bloques",growthTrial,`Compará ${name} por tratamiento en el bloque ${block}`);
      add("Macetas y bloques",growthTrial,`Dame las 5 macetas con más ${name} en el bloque ${block}`);
    }
    for(const dimension of ["bloque","tratamiento","suelo"]) {
      add("Variabilidad",growthTrial,`Desvío máximo por ${dimension} para ${name}`);
      add("Variabilidad",growthTrial,`Coeficiente de variación mínimo por ${dimension} para ${name}`);
    }
    for(const other of growth.slice(index+1)) add("Dispersión",growthTrial,`Graficá ${name} contra ${other.label.toLowerCase()}`);
  });
  for(const key of ["volumen","pesoRaiz","pesoHojas","pesoTallo","pesoReproductivo","pesoTotal"]) {
    const name=growth.find(metric=>metric.key===key).label.toLowerCase();
    add("Análisis estadístico",growthTrial,`ANOVA de ${name}`);
    for(const soil of soils) add("Análisis estadístico",growthTrial,`Duncan de ${name} ${soil}`);
  }
  for(const metric of germ) {
    const name=metric.label.toLowerCase();
    const days=metric.key==="emergencia"?[5,12]:metric.key==="eje"?[5]:[12];
    for(const day of days) {
      for(const seed of seeds) {
        add("Germinación",germTrial,`Compará ${name} del día ${day} por tratamiento ${seed}`);
        add("Germinación",germTrial,`Diagrama de caja de ${name} al día ${day} ${seed}`);
        for(const [a,b] of pairs) add("Germinación",germTrial,`Compará ${name} de ${a} y ${b}, día ${day} ${seed}`);
      }
      add("Variabilidad",germTrial,`¿Qué tratamiento tiene más desvío de ${name} al día ${day}?`);
    }
  }
  add("Germinación",germTrial,"Graficá la emergencia a los 5 y 12 días por condición de la semilla");
  add("Variabilidad",germTrial,"¿Qué variable de germinación tiene mayor coeficiente de variación al día 12?");
  for(const soil of soils) add("Variabilidad",growthTrial,`Variable con el mayor coeficiente de variación ${soil}`);

  const questions=[...entries.values()];
  const normalize=text=>text.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  const dialog=$("consultaBanco"), search=$("consultaBuscar"), category=$("consultaCategoria"), trial=$("consultaFiltroEnsayo");
  for(const label of [...new Set(questions.map(item=>item.category))]) category.add(new Option(label,label));
  let page=0;
  function display() {
    const terms=normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const filtered=questions.filter(item=>(!category.value||category.value===item.category)
      &&(!trial.value||trial.value===item.trial)&&terms.every(term=>normalize(item.query).includes(term)));
    const pageSize=window.innerHeight<550?3:window.innerWidth<680?4:6;
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
    page=Math.max(0,Math.min(page,pages-1));
    $("consultaBancoTotal").textContent=filtered.length+" preguntas · Página "+(page+1)+" / "+pages;
    $("consultaBancoAnterior").disabled=page===0;
    $("consultaBancoSiguiente").disabled=page>=pages-1;
    $("consultaPreguntas").replaceChildren(...filtered.slice(page*pageSize,(page+1)*pageSize).map(item=>{
      const button=document.createElement("button");
      button.type="button";
      button.textContent=item.query;
      button.onclick=()=>{
        $("consultaEnsayo").value=item.trial;
        $("consultaTexto").value=item.query;
        dialog.close();
        $("consultaForm").requestSubmit();
      };
      return button;
    }));
  }
  $("consultaAbrirBanco").onclick=()=>{dialog.showModal();display();search.focus();};
  $("consultaBancoAnterior").onclick=()=>{page--;display();};
  $("consultaBancoSiguiente").onclick=()=>{page++;display();};
  for(const input of [search,category,trial])input.addEventListener("input",()=>{page=0;display();});
  window.addEventListener("resize",()=>{if(dialog.open)display();});
  $("consultaBancoCantidad").textContent=questions.length;
})();
