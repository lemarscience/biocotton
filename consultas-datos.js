"use strict";
const consultasAlgodon = (() => {
  const normalize = value => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const metrics = [
    ["altura", "Altura final", "cm", "altura( final| de (la )?planta)?"],
    ["area", "Área foliar", "cm²", "area (?:foliar|floliar)( total)?|superficie foliar"],
    ["pesoTotal", "Peso seco total", "g", "peso seco total|biomasa (seca )?total|peso total"],
    ["pesoHojas", "Peso seco de hojas", "g", "peso seco (de )?(las )?hojas|biomasa foliar"],
    ["pesoTallo", "Peso seco de tallo", "g", "peso seco (de )?(los )?tallos?"],
    ["pesoRaiz", "Peso seco de raíces", "g", "peso seco (de )?(las )?(raiz|raices)"],
    ["pesoReproductivo", "Peso seco de pimpollos y flores", "g", "peso seco (de )?(pimpollos( y flores)?|flores)"],
    ["volumen", "Volumen de raíces", "mL", "volumen (de )?(las )?(raiz|raices)|volumen radic(?:al|ular)"],
    ["nudos", "Nudos totales", "nudos", "nudos( totales)?"],
    ["pimpollos", "Pimpollos", "unidades", "pimpollos"],
    ["flores", "Flores", "unidades", "flores"],
    ["areaEspecifica", "Área foliar específica", "cm²/g", "area foliar especifica"],
    ["emergencia", "Emergencia visible", "%", "emergencia( visible)?|porcentaje de germinacion|poder germinativo"],
    ["normalidad", "Plántulas de aspecto normal", "%", "aspecto normal|normalidad|plantulas normales"],
    ["eje", "Longitud del eje visible", "cm", "(longitud del )?eje visible"],
    ["raiz", "Longitud de la raíz principal", "cm", "(longitud de (la )?)?raiz principal|longitud radical"]
  ].map(([key,label,unit,pattern], index) => ({key,label,unit,pattern, source: index < 12 ? "crecimiento" : "germinacion"}));
  const byKey = new Map(metrics.map(metric => [metric.key, metric]));
  const codes = {bio1:"Hormonal",bio2:"Trichoderma",bio3:"Aminoácidos",testigo:"Testigo"};
  const analysisVariables = {
    volumen:"Volumen raices(mL)", pesoRaiz:"Raiz peso seco(g)", pesoHojas:"Hojas peso seco(g)",
    pesoTallo:"Tallo peso seco(g)", pesoReproductivo:"Pimpollos/flor,Peso seco (g)", pesoTotal:"TOTAL PS(g)"
  };
  const colors = {Hormonal:"#b93840",Aminoácidos:"#2368aa",Trichoderma:"#24764e",Testigo:"#606c76"};
  const biomass = new Map(DATOS_BIOMASA.observaciones.map(row => [row.BLOQUE + row.POSICION, row]));
  const plantRows = PLANTAS.map(plant => {
    const p = PRELIMINARES[plant.id], b = biomass.get(plant.id);
    const area = FOLIAR[plant.id]?.total ?? p?.area_cm2;
    const pesoHojas = b?.["Hojas peso seco(g)"] ?? p?.hojas_g;
    return {
      id:plant.id, block:Number(plant.id[0]), soil:plant.sueloTipo, treatment:plant.tratamiento,
      altura:plant.altura, area, pesoHojas, nudos:p?.nudos,
      volumen:b?.["Volumen raices(mL)"] ?? p?.raiz_ml, pesoTotal:b?.["TOTAL PS(g)"], pesoTallo:b?.["Tallo peso seco(g)"],
      pesoRaiz:b?.["Raiz peso seco(g)"], pesoReproductivo:b?.["Pimpollos/flor,Peso seco (g)"],
      pimpollos:p?.eventos?.reduce((sum,event)=>sum+event.pimpollos,0), flores:p?.eventos?.reduce((sum,event)=>sum+event.flores,0),
      areaEspecifica:pesoHojas>0 ? area/pesoHojas : undefined
    };
  });
  const germRows = [5,12].flatMap(day => Object.entries(GERMINACION[day]).map(([id,row]) => {
    const [code, seed, rep] = id.split("-");
    return {...row, id:"D"+day+" · "+code.toUpperCase()+" · "+seed.toUpperCase()+" · R"+rep,
      day, seed:seed === "env" ? "Envejecidas" : "Sin envejecer", treatment:codes[code]};
  }));
  function parse(text, preferred, previous) {
    const q = normalize(text);
    const namedPots = [...new Set([...q.matchAll(/\b[123][a-h](?:10|[1-9])\b/g)].map(match=>match[0].toUpperCase()))];
    const follow = previous && /^\s*[¿¡?]*\s*(?:y\b|ahora\b|solo\b|solamente\b|tambien\b|lo mismo\b|en el bloque\b)/.test(q);
    const dispersionWords = "(?:desvio|desviacion|ruido|variabilidad|coeficiente de variacion|cv)";
    const spreadDirection = "(?:mas|menos|mayor|menor|maxim[oa]|minim[oa])";
    const asksSpread = new RegExp("\\b(?:"+spreadDirection+" "+dispersionWords+"|"+dispersionWords+"(?: estandar)? (?:por|"+spreadDirection+")|(?:cual|que)\\b.{0,85}"+dispersionWords+")\\b").test(q);
    const spreadAxis = asksSpread ? (q.match(/\b(bloques?|tr(?:a)?tamientos?|suelos?|vari(?:a)?bles?)\b/)?.[1] || "") : "";
    const spreadKey = spreadAxis.startsWith("bloq") ? "bloque" : spreadAxis.startsWith("tr") ? "tratamiento"
      : spreadAxis.startsWith("suel") ? "suelo" : spreadAxis ? "variable" : null;
    const compararMedias = /\btratamiento\b/.test(q) && /\b(media|promedio)\b/.test(q);
    const high = !compararMedias && /\b(?:mas alt[ao]s?|mayor altura|altura maxima)\b/.test(q);
    const low = !compararMedias && /\b(?:mas baj[ao]s?|menor altura|altura minima)\b/.test(q);
    const box = !spreadKey && /\b(?:boxplot|cajas?|distribucion|variabilidad|que tan variable)\b/.test(q);
    const analysis = /\b(?:anova|duncan|hubo diferencias|diferencias significativas|significancia|efecto significativo)\b/.test(q);
    if (high && low) throw Error("Podés preguntar por la planta más alta o por la más baja. Hacé una consulta por vez.");
    if (/\b(regresion|histograma|gauss|torta|correlacion)\b/.test(q)) {
      throw Error("El asistente prepara barras, líneas, dispersión y diagramas de caja. Para cruzar dos mediciones, pedí una dispersión con las dos variables.");
    }
    const candidates = metrics.flatMap(metric => [...q.matchAll(new RegExp("\\b(?:"+metric.pattern+")\\b","g"))]
      .map(match => ({metric,start:match.index,end:match.index+match[0].length})))
      .sort((a,b) => b.end-b.start-(a.end-a.start) || a.start-b.start);
    const matches = [];
    for (const candidate of candidates) {
      if (!matches.some(other=>candidate.start<other.end&&candidate.end>other.start)) matches.push(candidate);
    }
    const selected = [...new Set(matches.sort((a,b)=>a.start-b.start).map(match=>match.metric))];
    const quantifiedPlant = !spreadKey && /\b(?:plantas?|macetas?)\b/.test(q) && selected.some(item=>item.source==="crecimiento");
    const highRequest = !spreadKey && (high || (quantifiedPlant && /\b(?:con mas|con mayor|con el mayor)\b/.test(q)));
    const lowRequest = !spreadKey && (low || (quantifiedPlant && /\b(?:con menos|con menor|con el menor)\b/.test(q)));
    const inheritedMetrics = follow && !selected.length && !highRequest && !lowRequest;
    const previousRank = inheritedMetrics && !box && !analysis && !spreadKey ? previous.ranking : null;
    const highest = highRequest || (!lowRequest && previousRank?.highest===true);
    const lowest = lowRequest || (!highRequest && previousRank?.highest===false);
    if (highest && lowest) throw Error("Elegí si querés los valores mayores o los menores.");
    if (inheritedMetrics) selected.push(...(previous.x ? [previous.x,previous.y] : [previous.y]));
    if ((highest||lowest) && !selected.length) selected.push(byKey.get("altura"));
    if (!selected.length && namedPots.length) selected.push(byKey.get("altura"));
    if (spreadKey && !selected.length) {
      const useGerm = preferred==="germinacion" || /\bgerminacion\b/.test(q);
      const compatible = previous && !previous.x && previous.source===(useGerm?"germinacion":"crecimiento");
      selected.push(compatible&&spreadKey!=="variable"?previous.y:byKey.get(useGerm?"emergencia":"altura"));
    }
    if (!selected.length && /\bgerminacion\b/.test(q)) selected.push(byKey.get("emergencia"));
    if (!selected.length) throw Error("Elegí una variable del listado. Por ejemplo, «Compará la altura final en suelo rico».");
    if ((highest||lowest) && selected.length>1) throw Error("Para ordenar las plantas, elegí una sola variable. Podés agregar suelo, bloque o tratamiento.");
    if (selected.length>2 || new Set(selected.map(metric=>metric.source)).size>1) throw Error("Elegí hasta dos variables del mismo ensayo para indicar los ejes de la gráfica.");
    const source = selected[0].source;
    const spreadAxisSelected = spreadKey || (inheritedMetrics && !box && !analysis ? previous.spread?.axis : null);
    const spread = spreadAxisSelected ? {
      axis:spreadAxisSelected, cv:spreadAxisSelected==="variable" || /\b(cv|coeficiente de variacion)\b/.test(q) || Boolean(inheritedMetrics && previous.spread?.cv),
      smallest:/\b(?:menos|menor|minim[oa])\b/.test(q) || Boolean(!spreadKey && inheritedMetrics && previous.spread?.smallest)
    } : null;
    if (spread&&source==="germinacion"&&["bloque","suelo"].includes(spread.axis)) throw Error("Bloque y suelo pertenecen a crecimiento vegetativo. En germinación podés comparar la variabilidad por tratamiento o variable.");
    const meanDirection = !spread && selected.length===1 && /\btratamiento\b/.test(q)
      && /\b(media|promedio)\b/.test(q)
      ? (/\b(mayor|maxim[oa]|mas alt[oa])\b/.test(q) ? "mayor"
        : /\b(menor|minim[oa]|mas baj[oa])\b/.test(q) ? "menor" : null) : null;
    const context = follow && source===previous.source ? previous : null;
    if (preferred && source!==preferred) throw Error("La variable pertenece al otro ensayo. Cambiá el selector de ensayo a «Automático» o elegí el ensayo correspondiente.");
    const dots = selected.length===2 || /\b(dispersion|dispersar|contra|versus|vs)\b/.test(q);
    if (dots && selected.length!==2) throw Error("Para una dispersión indicá dos variables. Por ejemplo, «área foliar contra altura final».");
    if (dots && (box || analysis || spread || /\b(barras?|lineas?)\b/.test(q))) throw Error("Elegí una sola variable para analizar su variabilidad o usá dos para una gráfica de dispersión.");
    const [first,second] = selected;
    const firstIsY = /\b(contra|versus|vs)\b/.test(q) || /\b(?:eje y|en y)\b.*\b(?:eje x|en x)\b/.test(q);
    const x = dots ? (firstIsY ? second : first) : null;
    const y = dots ? (firstIsY ? first : second) : first;
    const inherit = (values, key, clear) => values.length ? values : clear ? [] : context?.[key] || [];
    const bothSoils = /\b(?:ambos|dos|todos los) suelos\b|\bsuelos? (?:pobre y (?:suelo )?rico|rico y (?:suelo )?pobre)\b/.test(q);
    const soils = bothSoils ? [] : inherit(["Pobre","Rico"].filter(soil=>new RegExp("\\bsuelos?\\s+"+soil.toLowerCase()+"\\b").test(q)), "soils");
    const seeds = inherit(["Envejecidas","Sin envejecer"].filter(seed=>new RegExp("\\b"+normalize(seed)+"\\b").test(q)), "seeds", /\bambas condiciones\b/.test(q));
    const blocks = inherit([...new Set([...q.matchAll(/\bbloques?\s+([123](?:(?:\s*,\s*|\s+y\s+)[123])*)\b/g)].flatMap(match=>match[1].match(/[123]/g).map(Number)))], "blocks", /\btodos los bloques\b/.test(q));
    const pots = inherit(namedPots, "pots", /\b(todas las macetas|bloques?\s+[123])\b/.test(q));
    if ((source==="germinacion"&&(soils.length||blocks.length||pots.length)) || (source==="crecimiento"&&seeds.length)) {
      throw Error("Los filtros de suelo, bloque y maceta se aplican a crecimiento. El estado de la semilla se aplica a germinación.");
    }
    const treatments = inherit(Object.entries(codes).filter(([code,name])=>new RegExp("\\b(?:"+code+"|"+normalize(name)+")\\b").test(q)).map(([,name])=>name), "treatments", /\btodos los tratamientos\b/.test(q));
    const days = [...inherit([5,12].filter(day=>new RegExp("\\b(?:dias?\\s+"+day+"|"+day+"\\s+dias?)\\b").test(q)), "days", /\bambos dias\b/.test(q))];
    if (/\b(?:5 y 12|12 y 5)\b/.test(q)) days.splice(0,days.length,5,12);
    if (source==="crecimiento"&&days.length) throw Error("Los días 5 y 12 pertenecen al ensayo de germinación. En crecimiento, usá la altura final u otra variable.");
    const boxes = !dots && !spread && (box || (inheritedMetrics && !/\bbarras?\b/.test(q) && previous.kind==="box"));
    const line = !dots && !spread && !boxes && !/\bbarras?\b/.test(q) && source==="germinacion" && days.length!==1 && y.key==="emergencia";
    if (/\blineas?\b/.test(q) && !line) throw Error("La gráfica de líneas está disponible para la emergencia a los 5 y 12 días. Para esta variable, probá una comparación de barras.");
    const sourceRows = source==="germinacion" ? germRows : plantRows;
    const matchedRows = sourceRows.filter(row => (!soils.length||soils.includes(row.soil)) && (!seeds.length||seeds.includes(row.seed))
      && (!blocks.length||blocks.includes(row.block)) && (!treatments.length||treatments.includes(row.treatment))
      && (!pots.length||pots.includes(row.id)) && (!days.length||days.includes(row.day)));
    const rows = matchedRows.filter(row=>(spread?.axis==="variable"||Number.isFinite(row[y.key])) && (!x||Number.isFinite(row[x.key])));
    const namedPlants = source==="crecimiento" && pots.length && !spread && !highest && !lowest
      ? matchedRows.slice().sort((a,b)=>a.altura-b.altura || a.id.localeCompare(b.id,"es",{numeric:true})) : null;
    if (!rows.length && !namedPlants?.length) throw Error("No hay observaciones para esa variable y esos filtros. Probá quitando un filtro o eligiendo otro día.");
    let ranking = null;
    if (highest || lowest) {
      const count = Math.max(1,Number(q.match(/\b(\d{1,2})\s+(?:plantas|macetas)\b/)?.[1] || previousRank?.count || 1));
      const key=y.key;
      const ordered = [...rows].sort((a,b)=>(highest?b[key]-a[key]:a[key]-b[key]) || a.id.localeCompare(b.id,"es",{numeric:true}));
      const cutoff = ordered[Math.min(ordered.length,count)-1][key];
      ranking = {highest,count,rows:ordered.filter(row=>highest?row[key]>=cutoff:row[key]<=cutoff)};
    }
    return {source,x,y,rows,meanDirection,kind:spread?"spread":dots?"dots":boxes?"box":line?"line":"bar",soils,seeds,blocks,pots,treatments,days,ranking,spread,namedPlants,
      analysis:analysis || Boolean(inheritedMetrics && previous.analysis), inferenceTable:/\bduncan\b/.test(q)&&!/\banova\b/.test(q)?"duncan":"anova", follow:Boolean(context),
      errors:/\b(desvio|desviacion|barras de error)\b/.test(q)||/\bDE\b/.test(text)||Boolean(inheritedMetrics&&previous.errors)};
  }
  function summarize(plan) {
    const result = new Map();
    for (const row of plan.rows) {
      const group = row.soil || row.seed;
      const key = [group,row.treatment,row.day].join("|");
      if (!result.has(key)) result.set(key,{group,treatment:row.treatment,day:row.day,values:[]});
      result.get(key).values.push({id:row.id,value:row[plan.y.key]});
    }
    return [...result.values()].map(({values,...data}) => {
      const n = values.length;
      const mean = values.reduce((sum,row)=>sum+row.value,0)/n;
      const sd = n>1 ? Math.sqrt(values.reduce((sum,row)=>sum+(row.value-mean)**2,0)/(n-1)) : null;
      const sorted = [...values].sort((a,b)=>a.value-b.value).map(row=>row.value);
      const quantile = p => {
        const index = (n-1)*p, low = Math.floor(index), high = Math.ceil(index);
        return sorted[low]+(sorted[high]-sorted[low])*(index-low);
      };
      return {...data,n,mean,sd,values,minimum:sorted[0],q1:quantile(.25),median:quantile(.5),q3:quantile(.75),maximum:sorted[n-1]};
    }).sort((a,b)=>a.group.localeCompare(b.group,"es") || a.treatment.localeCompare(b.treatment,"es") || (a.day??0)-(b.day??0));
  }
  function infer(plan) {
    const variable = analysisVariables[plan.y.key];
    if (!variable || plan.x) return {notice:"Para esta selección no hay ANOVA ni Duncan registrados en el informe de biomasa y raíces."};
    if (plan.blocks.length || plan.pots.length) return {notice:"El ANOVA y Duncan disponibles corresponden a los tres bloques completos. Quitá los filtros de bloque o maceta para consultarlos."};
    return {
      notice:"ANOVA con ambos suelos y los tres bloques. Las letras de Duncan se leen dentro de cada suelo. Las medias de Duncan conservan la comparación original de los cuatro tratamientos.",
      anova:DATOS_BIOMASA.anova.filter(row=>row.variable===variable),
      duncan:DATOS_BIOMASA.medias.filter(row=>row.variable===variable&&(!plan.soils.length||plan.soils.some(soil=>soil.toUpperCase()===row.suelo)))
        .map(row=>({...row,tratamiento:codes[row.tratamiento.toLowerCase()]||row.tratamiento}))
    };
  }
  function spreadSummary(plan) {
    const {axis,cv,smallest}=plan.spread;
    const chosen=axis==="variable" ? metrics.filter(metric=>metric.source===plan.source) : [plan.y];
    const bins=new Map();
    for (const row of plan.rows) {
      const day=row.day?" · Día "+row.day:"";
      const condition=row.soil?"Suelo "+row.soil.toLowerCase():row.seed+day;
      const section=axis==="suelo"?row.treatment:condition+((axis==="variable"||axis==="bloque")?" · "+row.treatment:"");
      for(const metric of chosen) {
        if(!Number.isFinite(row[metric.key])) continue;
        const label=axis==="variable"?metric.label:axis==="bloque"?"Bloque "+row.block
          :axis==="tratamiento"?row.treatment:"Suelo "+row.soil.toLowerCase();
        const key=[section,label,metric.key].join("|");
        if(!bins.has(key)) bins.set(key,{section,label,metric,treatment:row.treatment,values:[]});
        bins.get(key).values.push(row[metric.key]);
      }
    }
    const results=[];
    for(const {values,...bin} of bins.values()) {
      const n=values.length;
      if(n<2) continue;
      const mean=values.reduce((sum,value)=>sum+value,0)/n;
      const sd=Math.sqrt(values.reduce((sum,value)=>sum+(value-mean)**2,0)/(n-1));
      const coefficient=mean>0?100*sd/mean:null;
      if(cv&&coefficient===null)continue;
      results.push({...bin,n,mean,sd,coefficient,score:cv?coefficient:sd});
    }
    results.sort((a,b)=>(smallest?a.score-b.score:b.score-a.score)||a.section.localeCompare(b.section,"es")||a.label.localeCompare(b.label,"es"));
    if(!results.length)throw Error("Hacen falta al menos dos observaciones válidas por grupo para calcular dispersión. El CV también requiere una media positiva.");
    const firstBySection=new Map();
    for(const result of results)if(!firstBySection.has(result.section))firstBySection.set(result.section,result);
    const name=cv?"Coeficiente de variación":"Desvío estándar";
    const detail=axis==="bloque"?"Bloques comparados dentro de cada combinación de suelo y tratamiento."
      :axis==="suelo"?"Suelos comparados dentro de cada tratamiento."
      :axis==="variable"?"Variables comparadas dentro de cada condición y tratamiento. Se usa CV para comparar unidades distintas."
      :"Tratamientos comparados dentro de cada condición experimental.";
    return {results,leaders:[...firstBySection.values()],name,unit:cv?"%":plan.y.unit,detail};
  }
  function canonical(plan) {
    const parts = [plan.meanDirection ? "Qué tratamiento tiene "+plan.meanDirection+" promedio de "+plan.y.label : plan.spread
      ? (plan.spread.cv?"Coeficiente de variación":"Desvío")+" "+(plan.spread.smallest?"mínimo":"máximo")+" por "+plan.spread.axis+(plan.spread.axis==="variable"?"":" · "+plan.y.label)
      : plan.ranking
      ? plan.ranking.count+" "+(plan.ranking.count===1?"planta":"plantas")+" con "+(plan.ranking.highest?"más":"menos")+" "+plan.y.label
      : plan.x?plan.y.label+" contra "+plan.x.label:plan.y.label];
    if(plan.kind==="box")parts.push("Diagrama de caja");
    if(plan.kind==="bar"&&!plan.ranking)parts.push("Barras");
    if(plan.kind==="line")parts.push("Líneas");
    if(plan.analysis)parts.push(plan.inferenceTable==="duncan"?"Duncan":"ANOVA y Duncan");
    if(plan.errors)parts.push("Desvío estándar");
    if(plan.soils.length)parts.push(...plan.soils.map(soil=>"Suelo "+soil.toLowerCase()));
    if(plan.seeds.length)parts.push(...plan.seeds);
    if(plan.blocks.length)parts.push("Bloques "+plan.blocks.join(" y "));
    if(plan.days.length)parts.push(...plan.days.map(day=>"Día "+day));
    parts.push(...plan.treatments,...plan.pots);
    return parts.join(" · ");
  }
  function datosParaR(key) {
    const metric = byKey.get(key);
    if (metric?.source !== "crecimiento") return [];
    return plantRows.map(row => {
      const b = biomass.get(row.id);
      // Para el diseño, preferir los rótulos de la planilla a los del visor.
      const block = b?.BLOQUE ?? row.block;
      const pot = b?.POSICION ?? row.id.slice(1);
      const soil = b?.SUELO ?? row.soil;
      const treatment = b?.TRATAMIENTO ?? row.treatment;
      return [block, pot, soil, treatment, Number.isFinite(row[key]) ? row[key] : ""];
    });
  }
  return {metrics,colors,parse,summarize,infer,canonical,spreadSummary,datosParaR};
})();
