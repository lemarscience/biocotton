"use strict";
(() => {
 const intro=document.getElementById("bc-intro");
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 if(!intro || motion.matches || window!==window.top || (location.hash && location.hash !== "#inicio") || new URLSearchParams(location.search).has("sin-intro") || performance.getEntriesByType("navigation")[0]?.type==="back_forward") return;
 try{ const previous=new URL(document.referrer),scope=new URL(".",location.href); if(previous.origin===scope.origin && previous.pathname.startsWith(scope.pathname)) return; }catch{}
 let timer;
 function dismiss(){
  if(intro.hidden)return;
  intro.hidden=true;
  clearTimeout(timer);
  document.removeEventListener("keydown",shortcut);
  document.removeEventListener("focusin",dismiss);
  motion.removeEventListener("change",dismiss);
 }
 function shortcut(event){ if(event.key==="Escape")dismiss(); }
 document.addEventListener("focusin",dismiss,{once:true});
 intro.addEventListener("animationend",event=>{if(event.target===intro && event.animationName==="bc-unveil")dismiss()});
 document.addEventListener("keydown",shortcut);
 motion.addEventListener("change",dismiss);
 window.addEventListener("pagehide",dismiss,{once:true});
 intro.hidden=false; intro.dataset.run="";
 timer=setTimeout(dismiss,4400);
})();
