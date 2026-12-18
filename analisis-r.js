/* Motor común: R/WebAssembly corre en un iframe aislado, sin acceso al DOM ni a la sesión de la app. */
(() => {
  "use strict";
  const motorUrl=new URL("./analisis-motor.html",document.currentScript.src);
  const label = "lemar-r-1";
  const escapeCsv = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = (cols, rows) => [cols, ...rows].map(row => row.map(escapeCsv).join(";")).join("\n") + "\n";
  function parseCsv(value) {
    value = value.replace(/^\uFEFF/, "");
    const header = value.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, "");
    const sep = header.includes(";") ? ";" : ",";
    const rows = []; let row = [], field = "", quoted = false;
    for (let i = 0; i < value.length; i++) {
      const c = value[i];
      if (quoted) {
        if (c === '"' && value[i+1] === '"') {field += '"'; i++;}
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"' && !field) quoted = true;
      else if (c === sep) {row.push(field); field = "";}
      else if (c === "\n") {row.push(field); rows.push(row); row=[]; field="";}
      else if (c !== "\r") field += c;
    }
    if (row.length || field) {row.push(field); rows.push(row);}
    return rows;
  }
  const make = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent=text; return n; };
  function mount(node, config) {
    if (!node) throw Error("Falta el panel de análisis.");
    const sourceUrl = new URL(config.scriptUrl, document.baseURI);
    if (sourceUrl.origin !== location.origin) throw Error("El script de análisis debe estar en esta misma app.");
    const heading = make("h3", config.title || "Análisis automático en R");
    const state = make("p", "Se calcula con los datos de esta vista.");
    state.setAttribute("role","status"); state.setAttribute("aria-live","polite");
    const retry = make("button","Reintentar análisis"); retry.type="button"; retry.hidden=true;
    const contents = make("div");
    node.append(heading,state,retry,contents);
    let frame, fetchScript, job, done, wanted, timer, seq=0, urls=[];
    const clear = () => { urls.forEach(URL.revokeObjectURL); urls=[]; contents.replaceChildren(); };
    const visible = () => node.isConnected && Boolean(node.getClientRects().length) &&
      getComputedStyle(node).visibility !== "hidden";
    function showError(message) {
      state.textContent="No se pudo ejecutar R: " + message; retry.hidden=false;
    }
    function discardFrame() { frame?.remove(); frame=null; }
    function getFrame() {
      if (frame?.isConnected) return frame.ready;
      const f = make("iframe");
      f.setAttribute("sandbox","allow-scripts");
      f.referrerPolicy="no-referrer"; f.title="Motor local de análisis"; f.hidden=true;
      f.src=motorUrl.href;
      f.ready = new Promise((resolve,reject) => {
        const cleanup = () => {clearTimeout(limit); removeEventListener("message", open);};
        const open = e => { if (e.source === f.contentWindow && e.data?.label === label && e.data?.event === "ready") {cleanup(); resolve(f);} };
        const limit=setTimeout(()=>{cleanup();reject(Error("el navegador no inició el motor de análisis."));},12000);
        addEventListener("message",open);
      });
      frame=f; node.append(f);
      return f.ready;
    }
    function display(files) {
      clear();
      const decoder = new TextDecoder();
      for (const x of config.outputs) {
        const bytes=files.find(f=>f.file===x.file)?.bytes;
        if (!(bytes instanceof Uint8Array)) continue;
        const area = make("details"); area.open= x.open !== false;
        area.append(make("summary", x.label));
        const mime = {pdf:"application/pdf",png:"image/png",svg:"image/svg+xml",csv:"text/csv",txt:"text/plain"}[x.type] || "application/octet-stream";
        const url=URL.createObjectURL(new Blob([bytes],{type:mime})); urls.push(url);
        const a=make("a", x.type==="pdf" ? "Ver o guardar PDF" : "Guardar " + x.type.toUpperCase());
        a.href=url; a.download=x.file; a.style.textDecoration="underline";
        if (x.type==="pdf") { a.removeAttribute("download"); a.target="_blank"; a.rel="noopener"; }
        if (x.type==="csv") {
          const rows=parseCsv(decoder.decode(bytes));
          const wrap=make("div"); wrap.style.cssText="overflow:auto;max-height:18rem;margin:.45rem 0";
          wrap.tabIndex=0; wrap.setAttribute("aria-label",x.label);
          const table=make("table"); table.style.width="100%";
          if(rows.length) {
            const h=make("thead"), tr=make("tr"), body=make("tbody");
            rows[0].forEach(value=>{const th=make("th",value); th.scope="col";tr.append(th);});
            h.append(tr); table.append(h);
            for(const row of rows.slice(1,101)) {const tr=make("tr"); row.forEach(v=>tr.append(make("td",v))); body.append(tr);}
            table.append(body);
          }
          wrap.append(table); area.append(wrap);
          if(rows.length>101)area.append(make("p","Se muestran 100 filas. El CSV incluye el resultado completo."));
        } else if (["png","svg"].includes(x.type)) {
          const im=make("img"); im.alt=x.label; im.src=url; im.style.cssText="display:block;width:100%;max-height:23rem;object-fit:contain;background:white"; area.append(im);
        } else if(x.type==="txt") {
          const p=make("pre",decoder.decode(bytes));p.style.whiteSpace="pre-wrap";area.append(p);
        }
        area.append(a);contents.append(area);
      }
    }
    async function run(input) {
      if (job || !visible()) return;
      const id=++seq; job=id; retry.hidden=true;
      clear(); done=null;
      state.textContent="Calculando en R… La primera vez puede demorar.";
      let failed=false;
      try {
        fetchScript ||= typeof config.sourceText==="string" ? Promise.resolve(config.sourceText) : fetch(sourceUrl, {credentials:"same-origin", redirect:"error"})
          .then(r=>{if(!r.ok)throw Error("no se pudo leer el script.");return r.text();})
          .catch(e=>{fetchScript=null;throw e;});
        const [f, source] = await Promise.all([getFrame(), fetchScript]);
        const files=await new Promise((resolve,reject)=>{
          const cleanup=()=>{clearTimeout(limit);removeEventListener("message",result);};
          const result=e=>{
            if(e.source!==f.contentWindow || e.data?.label!==label || e.data?.id!==id)return;
            if(e.data.event==="result"){cleanup();resolve(e.data.data);}
            else if(e.data.event==="error"){cleanup();reject(Error(e.data.data));}
          };
          const limit=setTimeout(()=>{cleanup();reject(Error("el motor tardó más de lo esperado."));},100000);
          addEventListener("message",result);
          f.contentWindow.postMessage({label,action:"run",id,source,csv:input.csv,code:config.runCode,outputs:config.outputs}, "*");
        });
        if (visible() && wanted?.csv === input.csv) {display(files);done=input.csv;state.textContent="Resultados calculados con los datos de esta vista.";}
      } catch(e) {
        failed=true; discardFrame(); clear(); if (visible()) showError(e.message);
      } finally {
        job=null;
        if (!failed || wanted?.csv !== input.csv) update();
      }
    }
    function update() {
      if (!visible()) {wanted=null;done=null;clearTimeout(timer);clear();return;}
      try { wanted=config.getInput(); }
      catch (e) {clear();showError(e.message);return;}
      if (!wanted?.csv) {done=null;clear();state.textContent="Todavía no hay datos para analizar en esta vista.";retry.hidden=true;return;}
      if (wanted.csv===done || job) return;
      clearTimeout(timer); timer=setTimeout(()=>{if(wanted?.csv && wanted.csv!==done)run(wanted);},220);
    }
    retry.addEventListener("click",()=>{done=null;update();});
    return {update};
  }
  window.LemarR=Object.freeze({mount,csv});
})();
