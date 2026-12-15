(()=>{ 'use strict';
 const root=document.documentElement, key='lemarscience-color-theme', system=matchMedia('(prefers-color-scheme: dark)');
 const read=()=>{try{const v=localStorage.getItem(key);return v==='dark'||v==='light'?v:null;}catch{return null;}};
 let choice=read(), button;
 function apply(){const dark=(choice || (system.matches?'dark':'light'))==='dark';root.dataset.theme=dark?'dark':'light';if(button){button.setAttribute('aria-pressed',String(dark));button.querySelector('span').textContent=dark?'☀':'☾';button.title=dark?'Cambiar a modo claro':'Cambiar a modo oscuro';}}
 apply();
 system.addEventListener?.('change',()=>{if(!choice)apply();});
 addEventListener('storage',e=>{if(e.key===key||e.key===null){choice=read();apply();}});
 document.addEventListener('DOMContentLoaded',()=>{const host=document.querySelector('body > header, header') || document.querySelector('.hero-page-actions');if(!host)return;
 button=document.createElement('button');button.type='button';button.className='bc-theme-toggle';button.setAttribute('aria-label','Modo oscuro');const icon=document.createElement('span');icon.setAttribute('aria-hidden','true');button.append(icon);host.classList.add('bc-theme-host');host.append(button);apply();
 button.addEventListener('click',()=>{choice=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(key,choice);}catch{}apply();});
 },{once:true});
})();
