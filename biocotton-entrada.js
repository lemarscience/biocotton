"use strict";
(() => {
 const intro=document.getElementById("bc-intro");
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 if(!intro || motion.matches || window!==window.top || (location.hash && location.hash !== "#inicio") || new URLSearchParams(location.search).has("sin-intro") || performance.getEntriesByType("navigation")[0]?.type==="back_forward") return;
 try{ const previous=new URL(document.referrer),scope=new URL(".",location.href); if(previous.origin===scope.origin && previous.pathname.startsWith(scope.pathname)) return; }catch{}
 let timer;
 function chime(){
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  let audio;
  try {
   audio = new Audio();
   if (audio.state !== "running") { audio.close().catch(() => {}); return; }
   const now = audio.currentTime + .03;
   const notes = [[392,0,.48,.048],[493.88,.15,.54,.052],[587.33,.32,.59,.06],[783.99,.6,.66,.05]];
   notes.forEach(([freq,offset,duration,volume],i) => {
    const oscillator = audio.createOscillator(), envelope = audio.createGain(), time = now + offset;
    oscillator.type = i === 0 ? "triangle" : "sine";
    oscillator.frequency.value = freq;
    envelope.gain.setValueAtTime(.0001,time);
    envelope.gain.exponentialRampToValueAtTime(volume,time + .038);
    envelope.gain.exponentialRampToValueAtTime(.0001,time + duration);
    oscillator.connect(envelope); envelope.connect(audio.destination);
    oscillator.start(time); oscillator.stop(time + duration + .015);
   });
   setTimeout(() => audio.close().catch(() => {}), 1340);
  } catch { if (audio) audio.close().catch(() => {}); }
 }
 function focusOutside(event){ if (!intro.contains(event.target)) dismiss(); }
 function dismiss(){
  if(intro.hidden)return;
  intro.hidden=true;
  clearTimeout(timer);
  document.removeEventListener("keydown",shortcut);
  document.removeEventListener("focusin",focusOutside);
  motion.removeEventListener("change",dismiss);
 }
 function shortcut(event){ if(event.key==="Escape")dismiss(); }
 document.addEventListener("focusin",focusOutside);
 motion.addEventListener("change",dismiss);
 window.addEventListener("pagehide",dismiss,{once:true});
 intro.hidden=false; intro.dataset.run="";
 chime();
 timer=setTimeout(dismiss,4400);
})();
