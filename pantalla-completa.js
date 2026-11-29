"use strict";
(() => {
  const controls = [...document.querySelectorAll("[data-site-fullscreen]")];
  if (!controls.length) return;
  const root = document.documentElement;
  const status = document.createElement("div");
  status.className = "fullscreen-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  document.body.append(status);
  let timeout;

  function refresh() {
    const active = document.fullscreenElement === root;
    controls.forEach(button => {
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", button.title = active ? "Salir de pantalla completa" : "Pantalla completa");
    });
  }

  controls.forEach(button => {
    button.onclick = async () => {
      try {
        if (document.fullscreenElement === root) await document.exitFullscreen();
        else await root.requestFullscreen();
      } catch {
        status.textContent = "El navegador no permite activar la pantalla completa desde esta vista.";
        status.hidden = false;
        clearTimeout(timeout);
        timeout = setTimeout(() => { status.hidden = true; }, 5000);
      }
    };
  });
  document.addEventListener("fullscreenchange", refresh);
  refresh();
})();
