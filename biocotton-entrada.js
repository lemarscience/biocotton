"use strict";
(() => {
 const intro=document.getElementById("bc-intro");
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 if(!intro || motion.matches || window!==window.top || (location.hash && location.hash !== "#inicio") || new URLSearchParams(location.search).has("sin-intro") || performance.getEntriesByType("navigation")[0]?.type==="back_forward") return;
 try{ const previous=new URL(document.referrer),scope=new URL(".",location.href); if(previous.origin===scope.origin && previous.pathname.startsWith(scope.pathname)) return; }catch{}
 let timer, audio, activeSound = 0;
 const sound = intro.querySelector(".bc-intro-sonido");
 const Audio = window.AudioContext || window.webkitAudioContext;
 function soundState(active){
  sound.setAttribute("aria-pressed", String(active));
  sound.querySelector("span").textContent = active ? "Silenciar" : "Activar sonido";
 }
 function stopSound(){
  activeSound++;
  soundState(false);
  if (audio) { audio.close().catch(() => {}); audio = undefined; }
 }
 async function chime(interactive){
  if (!Audio || intro.hidden || sound.getAttribute("aria-pressed") === "true") return;
  try {
   audio ||= new Audio();
   if (interactive && audio.state !== "running") await audio.resume();
   if (!audio || audio.state !== "running" || intro.hidden) return;
   const context = audio, now = context.currentTime + .03;
   const id = ++activeSound;
   const notes = [[392,0,.48,.048],[493.88,.15,.54,.052],[587.33,.32,.59,.06],[783.99,.6,.66,.05]];
   soundState(true);
   notes.forEach(([freq,offset,duration,volume],i) => {
    const oscillator = context.createOscillator(), envelope = context.createGain(), time = now + offset;
    oscillator.type = i === 0 ? "triangle" : "sine";
    oscillator.frequency.value = freq;
    envelope.gain.setValueAtTime(.0001,time);
    envelope.gain.exponentialRampToValueAtTime(volume,time + .038);
    envelope.gain.exponentialRampToValueAtTime(.0001,time + duration);
    oscillator.connect(envelope); envelope.connect(context.destination);
    oscillator.start(time); oscillator.stop(time + duration + .015);
   });
   setTimeout(() => { if (activeSound === id) stopSound(); }, 1340);
  } catch { stopSound(); }
 }
 function focusOutside(event){ if (!intro.contains(event.target)) dismiss(); }
 function dismiss(){
  if(intro.hidden)return;
  intro.hidden=true;
  clearTimeout(timer);
  document.removeEventListener("keydown",shortcut);
  document.removeEventListener("focusin",focusOutside);
  if (audio && audio.state !== "running") stopSound();
  if (intro.contains(document.activeElement)) document.activeElement.blur();
  motion.removeEventListener("change",dismiss);
 }
 function shortcut(event){ if(event.key==="Escape")dismiss(); }
 document.addEventListener("focusin",focusOutside);
 if (Audio) {
  sound.hidden = false;
  sound.addEventListener("click", () => {
   if (sound.getAttribute("aria-pressed") === "true") stopSound(); else chime(true);
  });
 }
 intro.addEventListener("animationend",event=>{if(event.target===intro && event.animationName==="bc-unveil")dismiss()});
 document.addEventListener("keydown",shortcut);
 motion.addEventListener("change",dismiss);
 window.addEventListener("pagehide",dismiss,{once:true});
 intro.hidden=false; intro.dataset.run="";
 chime(false);
 timer=setTimeout(dismiss,4400);
})();
