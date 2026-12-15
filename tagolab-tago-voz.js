"use strict";

function createTagoVoice(onState,onBeat=()=>{}) {
  const engine = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  const supported = !!engine && typeof Utterance === "function";
  let active = null, watchdog = 0;

  function stop() {
    clearTimeout(watchdog);
    if (active) {
      active = null;
      engine.cancel();
    }
    onBeat("");
    onState("idle");
  }

  function clean(text) {
    return text.replace(/Kruskal[–-]Wallis/g, "Kruskal Wallis")
      .replace(/\bx\s*\+\s*0[,.]5\b/gi, "equis más cero coma cinco")
      .replace(/\bx\s*\+\s*1\b/gi, "equis más uno")
      .replace(/\bx\s*≥\s*[−-]0[,.]5/gi, "equis mayor o igual a menos cero coma cinco")
      .replace(/\bx\s*>\s*[−-]1\b/gi, "equis mayor que menos uno")
      .replace(/\b(\d+)\s*[–−]\s*(\d+)\b/g, "$1 a $2")
      .replace(/%/g, " por ciento").replace(/α/g, "alfa")
      .replace(/\bNA\b/g, "dato faltante").replace(/\bCLD\b/g, "letras de agrupamiento")
      .replace(/\bEE\b/g, "error estándar").replace(/\bDE\b/g, "desvío estándar")
      .replace(/\bWebR\b/g, "R en el navegador").replace(/\.R\b/g, "script de erre")
      .replace(/\bCSV\b/g, "ce ese ve").replace(/\bSVG\b/g, "ese ve ge").replace(/\bTXT\b/g, "texto")
      .replace(/\*\*?|[…]/g, " ").replace(/\s+/g, " ").trim();
  }
  function play(words) {
    stop();
    if (!supported || !words.trim()) return;
    const speech = new Utterance(clean(words));
    const spanish = engine.getVoices().filter(v => /^es(?:[-_]|$)/i.test(v.lang));
    const order = ["es-ar", "es-419", "es-es"];
    const rank = v => { const i=order.indexOf(v.lang.toLowerCase().replace(/_/g, "-")); return i<0 ? order.length : i; };
    spanish.sort((a,b)=>rank(a)-rank(b) || Number(b.localService)-Number(a.localService));
    if(spanish.length) speech.voice=spanish[0];
    speech.lang = speech.voice?.lang || "es-AR";
    speech.rate = 0.96;
    speech.pitch = 1;
    speech.volume = 0.87;
    function end(state) {
      if(active!==speech)return;
      clearTimeout(watchdog);
      active=null;
      onBeat("");
      onState(state);
    }
    speech.onstart = ()=>{
      if(active!==speech)return;
      clearTimeout(watchdog);
      onState("speaking");
    };
    speech.onboundary = e=>{
      if(active!==speech||e.name==="sentence")return;
      const word=speech.text.slice(e.charIndex).match(/^[^\p{L}]*([\p{L}]+)/u)?.[1]||"";
      const vowel=word.toLowerCase().match(/[aeiouáéíóú]/)?.[0]||"a";
      const shape=/[ouóú]/.test(vowel)?"o":/[ieíé]/.test(vowel)?"i":"a";
      onBeat(e.charIndex+":"+shape);
    };
    speech.onend = ()=>end("idle");
    speech.onerror = ()=>end("error");
    active=speech;
    onState("pending");
    watchdog=setTimeout(()=>{
      if(active!==speech)return;
      end("error");
      engine.cancel();
    },5000);
    try { engine.speak(speech); } catch { end("error"); }
  }

  if(supported) engine.getVoices(); // Prime async voice discovery; each read uses the latest list.
  return {supported,play,stop,get active(){return !!active;}};
}
