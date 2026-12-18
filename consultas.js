"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const {metrics,colors,parse,summarize,infer,canonical,spreadSummary} = consultasAlgodon;
  const ns = "http://www.w3.org/2000/svg";
  const format = (value, digits = 2) => Number.isFinite(value) ? value.toLocaleString("es-AR",{maximumFractionDigits:digits}) : "—";
  const label = metric => metric.label + " (" + metric.unit + ")";
  const sourceName = source => source === "germinacion" ? "Germinación" : "Crecimiento vegetativo";
  const titleFor = plan => plan.spread ? (plan.spread.cv?"Coeficiente de variación":"Desvío estándar")+" por "+plan.spread.axis
    : plan.x ? plan.y.label + " frente a " + plan.x.label : plan.y.label + " por tratamiento";
  let planShown;
  let lastSuccessfulPlan;
  let dataTable;
  let analysisTables;

  function plantLinks(parent,row) {
    if (!row || !/^[123][A-H]\d{1,2}$/.test(row.id)) return;
    const query="visor.html?bloque="+row.block+"&planta="+encodeURIComponent(row.id);
    for (const [text,suffix] of [["Mesada 3D",""],["Área foliar","#area-foliar"]]) {
      const link=document.createElement("a");
      link.href=query+suffix;
      link.textContent=text;
      parent.append(link);
    }
  }

  function put(parent, kind, attrs = {}, content) {
    const node = document.createElementNS(ns, kind);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }
  function niceMax(value) {
    if (!(value>0)) return 1;
    const base = 10 ** Math.floor(Math.log10(value/5));
    return Math.ceil(value/(base*5)) * base * 5;
  }
  function interactive(parent, shape, attrs, description, observation) {
    const mark = put(parent,shape,{...attrs,tabindex:0,"aria-label":description,style:"cursor:pointer"});
    put(mark,"title",{},description);
    const show = () => {
      $("consultaPunto").textContent = description;
      const actions=$("consultaAccesosPunto");
      if (actions.dataset.plant===observation?.id) return;
      actions.replaceChildren();
      actions.dataset.plant=observation?.id||"";
      plantLinks(actions,observation);
    };
    mark.addEventListener("pointerenter",show);
    mark.addEventListener("focus",show);
    mark.addEventListener("click",show);
  }
  function draw(plan, groups) {
    const width = window.innerWidth < 680 ? 580 : 940;
    const side = width===580?52:68, top = 58, bottom = 288, right = 22;
    const chartGroups = plan.x ? [] : [...new Set(groups.map(group=>group.group))];
    const canvasHeight = 392;
    const svg = document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox",`0 0 ${width} ${canvasHeight}`);
    svg.setAttribute("role","group");
    svg.setAttribute("aria-label",titleFor(plan));
    svg.setAttribute("font-family","Segoe UI, Arial, sans-serif");
    put(svg,"rect",{width,height:canvasHeight,fill:"#fff"});
    put(svg,"text",{x:side,y:23,fill:"#195344","font-weight":700,"font-size":16},titleFor(plan));
    const numbers = plan.x ? plan.rows.map(row=>row[plan.y.key])
      : groups.map(group=>plan.kind==="box"?group.maximum:group.mean+(plan.errors?(group.sd??0):0));
    const limitY = plan.y.unit==="%" ? Math.max(100,niceMax(Math.max(...numbers))) : niceMax(Math.max(...numbers)*1.06);
    const y = value => bottom - value/limitY*(bottom-top);
    const dx = (width-side-right)/Math.max(1,chartGroups.length);
    const panels = chartGroups.length ? chartGroups : [null];
    for (const [i,group] of panels.entries()) {
      const left = side + dx*i;
      const axisRight = left + dx - (chartGroups.length>1 ? 17 : 0);
      for (let tick=0; tick<=5; tick++) {
        const value = tick*limitY/5;
        put(svg,"line",{x1:left,x2:axisRight,y1:y(value),y2:y(value),stroke:"#dfeae5"});
        if (!i) put(svg,"text",{x:left-7,y:y(value)+4,"text-anchor":"end","font-size":12,fill:"#395f54"},format(value,1));
      }
      put(svg,"path",{d:`M${left} ${top}V${bottom}H${axisRight}`,fill:"none",stroke:"#719487"});
      if(group) put(svg,"text",{x:(left+axisRight)/2,y:48,"text-anchor":"middle","font-size":13,fill:"#195344","font-weight":700},group);
    }
    put(svg,"text",{transform:`translate(16 ${(top+bottom)/2}) rotate(-90)`,"text-anchor":"middle",fill:"#395f54","font-size":13},label(plan.y));
    function errorBar(x, mean, sd, color) {
      if (!plan.errors || sd===null) return;
      const lo=y(Math.max(0,mean-sd)),hi=y(mean+sd);
      put(svg,"path",{d:`M${x} ${hi}V${lo}m-5 0h10M${x-5} ${hi}h10`,fill:"none",stroke:color,"stroke-width":1.4});
    }
    const describeGroup = (row, title = row.group) =>
      `${title} · ${row.treatment}: media ${format(row.mean)} ${plan.y.unit} · DE ${format(row.sd)} · n = ${row.n}`;
    if (plan.kind==="dots") {
      const max = niceMax(Math.max(...plan.rows.map(row=>row[plan.x.key]))*1.03);
      const posX = value => side+value/max*(width-side-right);
      for (let tick=0;tick<=5;tick++) {
        const value=tick*max/5, x=posX(value);
        put(svg,"line",{x1:x,x2:x,y1:top,y2:bottom,stroke:"#e4eee8"});
        put(svg,"text",{x,y:bottom+18,"text-anchor":"middle","font-size":12,fill:"#395f54"},format(value,1));
      }
      put(svg,"text",{x:width/2,y:bottom+40,"text-anchor":"middle","font-size":13,fill:"#395f54"},label(plan.x));
      for (const row of plan.rows) {
        const px=posX(row[plan.x.key]),py=y(row[plan.y.key]);
        const square=row.soil==="Pobre" || row.seed==="Envejecidas";
        const shape=square ? {x:px-3.3,y:py-3.3,width:6.6,height:6.6,rx:1} : {cx:px,cy:py,r:3.8};
        interactive(svg,square?"rect":"circle",{...shape,fill:colors[row.treatment],opacity:.65},
          `${row.id} · ${row.soil||row.seed} · ${row.treatment} · ${plan.x.label}: ${format(row[plan.x.key])} ${plan.x.unit} · ${plan.y.label}: ${format(row[plan.y.key])} ${plan.y.unit}`,row);
      }
    } else if (plan.kind==="line") {
      chartGroups.forEach((group,i) => {
        const left=side+dx*i;
        const x = day => left+dx*(day===5?.23:.73);
        for(const day of [5,12]) put(svg,"text",{x:x(day),y:bottom+20,"text-anchor":"middle","font-size":13,fill:"#395f54"},"Día "+day);
        for (const [treatment,color] of Object.entries(colors)) {
          const points=groups.filter(row=>row.group===group&&row.treatment===treatment);
          if(points.length>1) put(svg,"polyline",{points:points.map(row=>x(row.day)+","+y(row.mean)).join(" "),fill:"none",stroke:color,"stroke-width":3});
          for(const row of points) {
            errorBar(x(row.day),row.mean,row.sd,color);
            interactive(svg,"circle",{cx:x(row.day),cy:y(row.mean),r:5,fill:color,stroke:"#fff","stroke-width":1},describeGroup(row,group+" · Día "+row.day));
          }
        }
      });
    } else {
      chartGroups.forEach((group,panelIndex)=>{
        const data=groups.filter(row=>row.group===group);
        const band=(dx-(chartGroups.length>1?17:0))/data.length;
        data.forEach((row,i)=>{
          const x=side+panelIndex*dx+(i+.5)*band, w=Math.min(105,band*.64);
          const color=colors[row.treatment];
          if(plan.kind==="box") {
            const lo=y(row.minimum), hi=y(row.maximum), q1=y(row.q1), q3=y(row.q3), mid=y(row.median);
            put(svg,"path",{d:`M${x} ${hi}V${lo}m-5 0h10M${x-5} ${hi}h10`,stroke:color,fill:"none"});
            interactive(svg,"rect",{x:x-w/2,y:q3,width:w,height:Math.max(1,q1-q3),rx:3,fill:color,"fill-opacity":.22,stroke:color},
              row.group+" · "+row.treatment+" · mediana "+format(row.median)+" "+plan.y.unit+" · Q1 "+format(row.q1)+" · Q3 "+format(row.q3)+" · n = "+row.n);
            put(svg,"line",{x1:x-w/2,x2:x+w/2,y1:mid,y2:mid,stroke:color,"stroke-width":2});
            for(const [index,item] of row.values.entries()) {
              const offset=((index*17)%29-14)/15*w*.37;
              interactive(svg,"circle",{cx:x+offset,cy:y(item.value),r:2.7,fill:color,opacity:.7},
                item.id+" · "+row.treatment+" · "+format(item.value)+" "+plan.y.unit,
                {id:item.id,block:Number(item.id[0])});
            }
          } else {
            interactive(svg,"rect",{x:x-w/2,y:y(row.mean),width:w,height:Math.max(1,bottom-y(row.mean)),rx:5,fill:color},describeGroup(row,group+(row.day?" · Día "+row.day:"")));
            errorBar(x,row.mean,row.sd,"#29463c");
            put(svg,"text",{x,y:y(row.mean)-6,"text-anchor":"middle","font-size":12,fill:"#233e36"},format(row.mean,1));
          }
          put(svg,"text",{x,y:bottom+17,"text-anchor":"middle","font-size":band<75?8:12,fill:"#234d3d"},row.treatment);
          if(row.day)put(svg,"text",{x,y:bottom+32,"text-anchor":"middle","font-size":10,fill:"#536d64"},"Día "+row.day);
        });
      });
    }
    if(plan.kind==="dots") {
      const groupsNote = plan.source==="crecimiento" ? "□ Suelo pobre · ● Suelo rico" : "□ Envejecidas · ● Sin envejecer";
      put(svg,"text",{x:side,y:canvasHeight-43,"font-size":10,fill:"#395f54"},groupsNote);
    }
    [...new Set(plan.rows.map(row=>row.treatment))].forEach((name,index)=>{
      const x=side+index*Math.min(132,(width-side-right-110)/4), y=canvasHeight-23;
      put(svg,"rect",{x,y:y-9,width:9,height:9,rx:2,fill:colors[name]});
      put(svg,"text",{x:x+14,y,"font-size":11,fill:"#395f54"},name);
    });
    const notation=plan.kind==="box"?" · caja Q1–Q3, bigotes mín.–máx.":plan.errors&&!plan.x?" · media ± DE":"";
    put(svg,"text",{x:width-right,y:canvasHeight-23,"text-anchor":"end","font-size":10,fill:"#536d64"},"n = "+plan.rows.length+notation);
    $("consultaGrafica").replaceChildren(svg);
  }
  function drawSpread(plan, spread) {
    const rows=spread.results.length<=8 ? spread.results : spread.leaders.slice(0,8);
    const width=900, height=Math.max(230,78+rows.length*34);
    const left=width*.39, right=width-90, y0=48;
    const upper=niceMax(Math.max(...rows.map(row=>row.score))*1.02);
    const scale=value=>left+(right-left)*value/upper;
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox",`0 0 ${width} ${height}`);
    svg.setAttribute("role","group");
    svg.setAttribute("aria-label",titleFor(plan));
    svg.setAttribute("font-family","Segoe UI, Arial, sans-serif");
    put(svg,"rect",{width,height,fill:"#fff"});
    put(svg,"text",{x:18,y:22,fill:"#195344","font-weight":700,"font-size":16},titleFor(plan));
    if(spread.results.length>rows.length) put(svg,"text",{x:18,y:38,fill:"#4d6d62","font-size":11},"Grupos destacados · consultá el ranking completo en Datos");
    for(let tick=0;tick<=5;tick++) {
      const value=upper*tick/5,x=scale(value);
      put(svg,"line",{x1:x,x2:x,y1:y0-3,y2:y0+rows.length*34,stroke:"#dfeae5"});
      put(svg,"text",{x,y:y0+rows.length*34+15,"text-anchor":"middle",fill:"#395f54","font-size":11},format(value,1));
    }
    for(const [index,row] of rows.entries()){
      const y=y0+index*34;
      const value=format(row.score)+" "+spread.unit;
      const color=colors[row.treatment]||"#247c63";
      put(svg,"text",{x:left-8,y:y+9,"text-anchor":"end",fill:"#195344","font-weight":650,"font-size":12},row.label);
      put(svg,"text",{x:left-8,y:y+22,"text-anchor":"end",fill:"#547268","font-size":10},row.section);
      interactive(svg,"rect",{x:left,y:y+3,width:Math.max(1,scale(row.score)-left),height:18,rx:4,fill:color},
        row.label+" · "+row.section+" · "+spread.name+" "+value+" · n = "+row.n);
      put(svg,"text",{x:scale(row.score)+5,y:y+17,fill:"#395f54","font-size":11},value);
    }
    $("consultaGrafica").replaceChildren(svg);
  }
  function paginate(model) {
    const target=$(model.target), pager=$(model.pager);
    if (!target.clientHeight) return;
    const compact=window.innerWidth<620;
    const perPage=model.singlePage?Math.max(1,model.rows.length):Math.max(1,Math.min(12,Math.floor((target.clientHeight-(compact?47:34))/(compact?34:28))));
    const pages=Math.max(1,Math.ceil(model.rows.length/perPage));
    model.page=Math.min(model.page,pages-1);
    const table=document.createElement("table");
    if(model.singlePage)table.className="consulta-table-full";
    const heading=table.createTHead().insertRow();
    for(const text of model.headers) {
      const th=document.createElement("th");
      th.scope="col";
      th.textContent=text;
      heading.append(th);
    }
    const body=table.createTBody();
    const start=model.page*perPage;
    for(const [offset,values] of model.rows.slice(start,start+perPage).entries()) {
      const row=body.insertRow();
      values.forEach((value,index)=>{
        const cell=row.insertCell();
        const plant = index===0 && model.plantRows?.[start+offset];
        if(plant) {
          const link=document.createElement("a");
          link.href="visor.html?bloque="+plant.block+"&planta="+encodeURIComponent(plant.id);
          link.textContent=value;
          link.title="Ubicar "+value+" en la mesada 3D";
          cell.append(link);
        } else cell.textContent=value;
        if(model.significance===index&&Number(String(value).replace("<","").replace(",","."))<.05&&value!=="—") cell.className="consulta-significant";
      });
    }
    target.replaceChildren(table);
    pager.replaceChildren();
    if(model.singlePage)return;
    function pageButton(text, step, disabled) {
      const button=document.createElement("button");
      button.type="button";
      button.textContent=text;
      button.disabled=disabled;
      button.onclick=()=>{model.page+=step;paginate(model);pager.querySelector(step<0?"button:first-child":"button:last-child")?.focus();};
      return button;
    }
    const count=document.createElement("span");
    count.textContent="Página "+(model.page+1)+" / "+pages+" · "+model.rows.length+" filas";
    pager.append(pageButton("← Anterior",-1,model.page===0),count,pageButton("Siguiente →",1,model.page>=pages-1));
  }
  function makeDataTable(plan, groups, spread) {
    const options={page:0,target:"consultaTabla",pager:"consultaPagDatos"};
    if(spread) return {...options,headers:["Grupo","Dentro de","Variable","n","Media","DE","CV (%)"],rows:spread.results.map(row=>
      [row.label,row.section,row.metric.label,row.n,format(row.mean),format(row.sd),format(row.coefficient)])};
    const dimension=plan.source==="crecimiento"?"Suelo":"Semilla";
    const category=[dimension,"Tratamiento",...(plan.source==="germinacion"?["Día"]:[])];
    const comparedPlants=plan.ranking?.rows || plan.namedPlants;
    const plantMetrics=plan.x?[plan.x,plan.y]:[plan.y];
    const plantIncludesHeight=comparedPlants&&!plantMetrics.some(metric=>metric.key==="altura");
    const headers=comparedPlants ? ["Maceta","Bloque","Suelo","Tratamiento",...plantMetrics.map(label),...(plantIncludesHeight?["Altura (cm)"]:[])]
      : plan.x ? ["Identificador","Tratamiento",dimension,label(plan.x),label(plan.y)]
      : plan.kind==="box" ? [...category,"n","Mín.","Q1","Mediana","Q3","Máx."]
      : [...category,"n","Media ("+plan.y.unit+")","DE"];
    const rows=comparedPlants ? comparedPlants.map(row=>[row.id,row.block,row.soil,row.treatment,...plantMetrics.map(metric=>format(row[metric.key])),...(plantIncludesHeight?[format(row.altura)]:[])])
      : plan.x ? plan.rows.map(row=>[row.id,row.treatment,row.soil||row.seed,format(row[plan.x.key]),format(row[plan.y.key])])
      : groups.map(row=>[row.group,row.treatment,...(row.day?[row.day]:[]),row.n,
        ...(plan.kind==="box"?[row.minimum,row.q1,row.median,row.q3,row.maximum]:[row.mean,row.sd]).map(value=>format(value))]);
    const plantRows=plan.source==="crecimiento"?(comparedPlants || (plan.x?plan.rows:null)):null;
    return {...options,headers,rows,plantRows,singlePage:Boolean(comparedPlants&&rows.length<=5)};
  }
  const modelos = [...$("consultaModelo").querySelectorAll("input")];
  const modeloActual = () => modelos.find(input => input.checked).value;
  function showAnalysis() {
    if (!analysisTables) return;
    const option=modeloActual();
    $("consultaAlcance").textContent=analysisTables.notice;
    for (const input of modelos) input.disabled = !analysisTables[input.value];
    if (!analysisTables[option]) {
      $("consultaAnalisis").replaceChildren();
      $("consultaPagAnalisis").replaceChildren();
      return;
    }
    paginate(analysisTables[option]);
  }
  function makeAnalysisTables(plan) {
    const {notice,anova,duncan}=infer(plan);
    if (!anova) return {notice};
    const sources={SUELO:"Suelo",TRATAMIENTO:"Tratamiento",BLOQUE:"Bloque","SUELO:TRATAMIENTO":"Suelo × tratamiento",Residuals:"Residuos"};
    const options={target:"consultaAnalisis",pager:"consultaPagAnalisis",page:0};
    return {
      notice,
      anova:{...options,significance:3,headers:["Fuente","gl","F","p"],rows:anova.map(row=>[sources[row.fuente]||row.fuente,format(row.gl),format(row.f),
        Number.isFinite(row.p)&&row.p<.0001?"< 0,0001":format(row.p,4)])},
      duncan:{...options,singlePage:true,headers:["Suelo","Tratamiento","n","Media ± DE","Duncan"],rows:duncan.map(row=>[row.suelo,row.tratamiento,row.n,format(row.media)+" ± "+format(row.desvio),row.duncan||"—"])}
    };
  }
  const bioVar=$("bioRVariable");
  for(const metric of metrics.filter(item=>item.source==="crecimiento")) {
    bioVar.add(new Option(metric.label+(metric.unit?" ("+metric.unit+")":""),metric.key));
  }
  bioVar.value="pesoTotal";
  const bioR=window.LemarR?.mount($("bioRResultados"),{
    scriptUrl:new URL("./BioCotton.R?v=1",location.href).href,
    title:"Análisis automático en R",
    getInput:()=>{
      const rows=consultasAlgodon.datosParaR(bioVar.value);
      return rows.length ? {csv:window.LemarR.csv(["Bloque","Posicion","Suelo","Tratamiento","Respuesta"],rows)} : null;
    },
    runCode:'analizar_biocotton("/tmp/lemar/input.csv", "/tmp/lemar/out", "Respuesta", web=TRUE)',
    outputs:[
      {file:"anova_biocotton.csv",label:"ANOVA factorial por bloque",type:"csv"},
      {file:"medias_biocotton.svg",label:"Gráfico de medias por suelo y tratamiento (± un error estándar)",type:"svg"},
      {file:"medias_suelo_tratamiento.csv",label:"Medias por suelo y tratamiento",type:"csv"},
      {file:"informe_biocotton.txt",label:"Diseño y avisos",type:"txt"},
      {file:"residuos_biocotton.pdf",label:"Diagnóstico de residuos",type:"pdf",optional:true}
    ]
  });
  if(!bioR) $("bioRResultados").textContent="El motor de R no se pudo cargar. Recargá la página para volver a intentar.";
  bioVar.addEventListener("change",()=>bioR?.update());
  $("consultaAbrirR").addEventListener("click",()=>{
    $("consultaEnsayo").value="crecimiento";
    mostrar("Peso seco total por tratamiento");
    activateTab("consultaTabAnalisis",true);
  });
  const tabs=[...$("consultaSolapas").querySelectorAll('[role="tab"]')];
  function activateTab(id, focus=false) {
    for(const button of tabs) {
      const active=button.id===id;
      button.setAttribute("aria-selected",String(active));
      button.tabIndex=active?0:-1;
      $(button.getAttribute("aria-controls")).hidden=!active;
      if(active&&focus)button.focus();
    }
    if(id==="consultaTabDatos"&&dataTable)paginate(dataTable);
    if(id==="consultaTabAnalisis") {
      showAnalysis();
      $("bioRPantalla").hidden=planShown?.source!=="crecimiento";
      $("bioRNoGermina").hidden=planShown?.source!=="germinacion";
      const metric=planShown?.y;
      if(metric?.source==="crecimiento" && bioVar.value!==metric.key) bioVar.value=metric.key;
    }
    bioR?.update();
  }
  tabs.forEach(button=>{button.onclick=()=>activateTab(button.id);});
  $("consultaSolapas").onkeydown=event=>{
    const index=tabs.indexOf(event.target);
    const next={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
    if(index<0||next===undefined)return;
    event.preventDefault();
    activateTab(tabs[next].id,true);
  };
  $("consultaModelo").onchange=showAnalysis;
  const tableSize=new ResizeObserver(entries=>{
    for(const {target} of entries) {
      if(target.id==="consultaTabla"&&dataTable)paginate(dataTable);
      if(target.id==="consultaAnalisis"&&analysisTables)showAnalysis();
    }
  });
  tableSize.observe($("consultaTabla"));
  tableSize.observe($("consultaAnalisis"));

  let frontalPlants=[], frontalPage=0;
  const frontalPageSize=12;
  function drawFrontalPage() {
    const figure=$("consultaVistaFrontal"), frame=$("consultaEscenaRanking");
    figure.hidden=!frontalPlants.length;
    if(figure.hidden){frame.removeAttribute("src");return;}
    const start=frontalPage*frontalPageSize;
    const plants=frontalPlants.slice(start,start+frontalPageSize);
    const params=new URLSearchParams({ranking:plants.map(row=>row.id).join(",")});
    const source="visor.html?"+params;
    if(frame.getAttribute("src")!==source)frame.setAttribute("src",source);
    $("consultaFrontalControles").hidden=frontalPlants.length<=frontalPageSize;
    $("consultaFrontalAnterior").disabled=start===0;
    $("consultaFrontalSiguiente").disabled=start+plants.length>=frontalPlants.length;
    $("consultaFrontalRango").textContent=(start+1)+"–"+(start+plants.length)+" de "+frontalPlants.length;
  }
  $("consultaFrontalAnterior").onclick=()=>{frontalPage--;drawFrontalPage();};
  $("consultaFrontalSiguiente").onclick=()=>{frontalPage++;drawFrontalPage();};
  function showRankingScene(plan) {
    const plants=plan.source==="crecimiento"?(plan.ranking?.rows||plan.namedPlants||[]):[];
    frontalPlants=[...plants].sort((a,b)=>a.altura-b.altura || a.id.localeCompare(b.id,"es",{numeric:true}));
    frontalPage=0;
    drawFrontalPage();
  }

  function mostrar(pregunta = $("consultaTexto").value) {
    const status=$("consultaEstado");
    try {
      const plan=parse(pregunta,$("consultaEnsayo").value,lastSuccessfulPlan);
      const spread=plan.spread?spreadSummary(plan):null;
      const groups=spread?[]:summarize(plan);
      if(spread)drawSpread(plan,spread);else draw(plan,groups);
      dataTable=makeDataTable(plan,groups,spread);
      analysisTables=makeAnalysisTables(plan);
      $("consultaTitulo").textContent=titleFor(plan);
      const filterText=[sourceName(plan.source)];
      if(plan.source==="crecimiento") filterText.push(plan.soils.length?"Suelo "+plan.soils.join(" y ").toLowerCase():"Suelo pobre y rico");
      else filterText.push(plan.seeds.length?plan.seeds.join(" y "):"Ambas condiciones de semilla", "Día(s) "+[...new Set(plan.rows.map(row=>row.day))].join(" y "));
      if(plan.blocks.length) filterText.push("Bloque(s) "+plan.blocks.join(", "));
      if(plan.pots.length) filterText.push("Maceta(s) "+plan.pots.join(", "));
      filterText.push(plan.treatments.length?plan.treatments.join(", "):"Todos los tratamientos");
      const count=plan.namedPlants?.length??plan.rows.length;
      const one=count===1;
      filterText.push(count+(plan.source==="crecimiento"?(one?" maceta":" macetas"):(one?" registro de bandeja":" registros de bandeja")));
      if(count>plan.rows.length)filterText.push((count-plan.rows.length)+" sin la medición solicitada");
      $("consultaFiltros").textContent=filterText.join(" · ");
      const answer=$("consultaRespuesta");
      const selectedPlants=plan.namedPlants||plan.rows;
      const singlePlant=plan.source==="crecimiento"&&selectedPlants.length===1?selectedPlants[0]:null;
      answer.hidden=!plan.ranking&&!singlePlant&&!spread&&!plan.meanDirection;
      answer.replaceChildren();
      if(spread) {
        const row=spread.results[0], heading=document.createElement("strong"), info=document.createElement("span");
        heading.textContent=(plan.spread.smallest?"Menor ":"Mayor ")+spread.name.toLowerCase()+" · "+row.label+" · "+format(row.score)+" "+spread.unit;
        info.textContent=row.section+" · "+row.metric.label+". "+spread.detail;
        answer.append(heading,info);
      } else if(plan.ranking) {
        const {highest,rows}=plan.ranking;
        const heading=document.createElement("strong");
        const description=plan.y.key==="altura" ? (highest?"más alta":"más baja") : "con "+(highest?"más ":"menos ")+plan.y.label.toLowerCase();
        const measurement=format(rows[0][plan.y.key])+" "+plan.y.unit;
        heading.textContent=rows.length===1 ? "Planta "+description+" · "+rows[0].id+" · "+measurement
          : rows.length+" plantas con "+(highest?"mayor ":"menor ")+plan.y.label.toLowerCase();
        answer.append(heading);
        const row=rows[0];
        const info=document.createElement("span");
        info.textContent=(rows.length>1?"Primera: "+row.id+" · "+measurement+" · ":"")
          +"Bloque "+row.block+" · Suelo "+row.soil.toLowerCase()+" · "+row.treatment;
        answer.append(info);
        plantLinks(answer,row);
      } else if(plan.meanDirection) {
        const bestByCondition = new Map();
        for (const group of groups) {
          const condition = group.group + (group.day ? " · Día " + group.day : "");
          const best = bestByCondition.get(condition);
          const delta = best ? group.mean - best[0].mean : 0;
          if (!best || (plan.meanDirection === "mayor" ? delta > 1e-9 : delta < -1e-9)) bestByCondition.set(condition,[group]);
          else if (Math.abs(delta) <= 1e-9) best.push(group);
        }
        const heading = document.createElement("strong");
        heading.textContent = (plan.meanDirection === "mayor" ? "Mayor" : "Menor") + " media observada · " + plan.y.label;
        answer.append(heading);
        for (const [condition,winners] of bestByCondition) {
          const item = document.createElement("span");
          item.textContent = condition + " · " + winners.map(g=>g.treatment+" (n = "+g.n+")").join(" / ")
            + " · " + format(winners[0].mean) + " " + plan.y.unit;
          answer.append(item);
        }
      } else if(singlePlant) {
        plantLinks(answer,singlePlant);
      }
      $("consultaPunto").textContent="Seleccioná una barra o punto para ver sus valores.";
      $("consultaAccesosPunto").replaceChildren();
      $("consultaAccesosPunto").dataset.plant="";
      $("consultaResultado").hidden=false;
      lastSuccessfulPlan=planShown=plan;
      showRankingScene(plan);
      for (const input of modelos) input.checked = input.value === plan.inferenceTable;
      activateTab(plan.analysis?"consultaTabAnalisis":plan.ranking||plan.namedPlants?"consultaTabDatos":"consultaTabGrafica");
      delete status.dataset.error;
      status.textContent=plan.follow?"Filtros de la consulta anterior actualizados.":"";
    } catch (error) {
      $("consultaResultado").hidden=true;
      planShown=null;
      status.dataset.error="true";
      status.textContent=error.message;
    }
  }
  $("consultaForm").onsubmit=event=>{event.preventDefault();mostrar();};
  $("consultaTexto").addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    $("consultaForm").requestSubmit();
  });
  $("consultaEjemplos").onclick=event=>{
    const button=event.target.closest("[data-pedido]");
    if(!button)return;
    $("consultaEnsayo").value=button.dataset.ensayo;
    $("consultaTexto").value=button.dataset.pedido;
    mostrar();
  };
  const exampleButtons=[...$("consultaEjemplos").querySelectorAll("button")];
  exampleButtons.forEach((button,index)=>$("consultaEjemploCompacto").add(new Option(button.textContent,String(index))));
  $("consultaEjemploCompacto").onchange=event=>{
    if(event.target.value==="")return;
    exampleButtons[Number(event.target.value)].click();
    event.target.value="";
  };
  $("consultaAyuda").onclick=()=>$("consultaDialogo").showModal();
  $("consultaCSV").onclick=()=>{
    if(!planShown||!dataTable)return;
    const activeModel=!$("consultaVistaAnalisis").hidden&&analysisTables?.[modeloActual()]||dataTable;
    const escape=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
    const csv=[activeModel.headers,...activeModel.rows].map(row=>row.map(escape).join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="consulta-"+planShown.y.key+".csv";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
  $("consultaEnlace").onclick=async()=>{
    if(!planShown)return;
    const url=new URL(location.href);
    url.searchParams.set("ensayo",planShown.source);
    url.searchParams.set("q",canonical(planShown));
    try {
      await navigator.clipboard.writeText(url.href);
      $("consultaEstado").textContent="Enlace copiado.";
    } catch {
      $("consultaEnlaceTexto").value=url.href;
      $("consultaCompartir").showModal();
      $("consultaEnlaceTexto").select();
    }
  };
  $("consultaDescarga").onclick=async () => {
    if(!planShown)return;
    const filename="consulta-"+planShown.y.key+(planShown.x?"-"+planShown.x.key:"")+".png";
    const svg=$("consultaGrafica").querySelector("svg");
    const view=svg.viewBox.baseVal;
    const exportSvg=svg.cloneNode(true);
    exportSvg.setAttribute("width",view.width);
    exportSvg.setAttribute("height",view.height);
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(exportSvg)],{type:"image/svg+xml;charset=utf-8"}));
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      const canvas=document.createElement("canvas");
      canvas.width=view.width*3;
      canvas.height=view.height*3;
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!png) throw Error();
      const link=document.createElement("a"), output=URL.createObjectURL(png);
      link.href=output;
      link.download=filename;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(output),1500);
    } catch {
      $("consultaPunto").textContent="No se pudo exportar la gráfica PNG en este navegador.";
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  for(const source of ["crecimiento","germinacion"]) {
    const section=document.createElement("section");
    const heading=document.createElement("h3"), list=document.createElement("ul");
    heading.textContent=sourceName(source);
    for(const metric of metrics.filter(item=>item.source===source)) {
      const item=document.createElement("li");
      const unit=document.createElement("span");
      unit.className="variable-unidad";
      unit.textContent=metric.unit;
      item.append(metric.label,unit);
      list.append(item);
    }
    section.append(heading,list);
    $("consultaVariables").append(section);
  }
  const preferred=new URLSearchParams(location.search).get("ensayo");
  if(["germinacion","crecimiento"].includes(preferred)) $("consultaEnsayo").value=preferred;
  const shared=new URLSearchParams(location.search).get("q");
  if(shared) {
    $("consultaTexto").value=shared.slice(0,300);
    mostrar();
  } else {
    mostrar(preferred === "germinacion" ? "Emergencia visible al día 12" : "Volumen de raíces por tratamiento");
  }
})();
