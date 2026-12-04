"use strict";

async function ampliarEnsayo(root) {
  await root.requestFullscreen();
  if (matchMedia("(any-pointer: coarse) and (max-width: 767px), (any-pointer: coarse) and (max-height: 600px)").matches) {
    try {
      await screen.orientation?.lock?.("landscape");
    } catch {
      // El navegador puede dejar la rotación a cargo del dispositivo.
    }
  }
}

(() => {
  if ((window.parent !== window && window.name !== "seccion-del-sitio") || document.body.classList.contains("ranking-frontal")) return;

  const germ = document.getElementById("germinacion");
  const host = germ || document.body;
  const fullscreen = document.getElementById(germ ? "germFullscreen" : "ampliarPagina");
  if (!fullscreen) return;

  const portrait = matchMedia("(any-pointer: coarse) and (orientation: portrait) and (max-width: 767px)");
  const dialog = document.createElement("dialog");
  dialog.className = "ensayo-girar";
  dialog.setAttribute("aria-labelledby", "ensayoGirarTitulo");
  dialog.innerHTML = `
    <span class="ensayo-girar-icono" aria-hidden="true"></span>
    <h2 id="ensayoGirarTitulo">Girá el teléfono</h2>
    <p>Usá el ensayo en horizontal para ver las solapas y el visor como en la computadora.</p>
    <button class="ensayo-girar-ampliar" type="button">Pantalla completa</button>
    <button class="ensayo-girar-continuar" type="button">Seguir en vertical</button>
  `;
  host.append(dialog);

  const expand = dialog.querySelector(".ensayo-girar-ampliar");
  expand.hidden = !document.fullscreenEnabled;
  let dismissed = false;

  function update() {
    const active = !document.querySelector(".sitio-seccion") && (!germ || location.hash === "#germinacion");
    if (!active || !portrait.matches) dismissed = false;
    if (active && portrait.matches && !dismissed) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }

  expand.onclick = () => fullscreen.click();
  function continueInPortrait() {
    dismissed = true;
    dialog.close();
  }
  dialog.querySelector(".ensayo-girar-continuar").onclick = continueInPortrait;
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    continueInPortrait();
  });
  portrait.addEventListener("change", update);
  window.addEventListener("hashchange", update);
  function syncFullscreen() {
    if (dialog.open) dialog.close();
    expand.hidden = !document.fullscreenEnabled || (window.NavegacionSitio?.isFullscreen() || Boolean(document.fullscreenElement));
    update();
  }
  document.addEventListener("fullscreenchange", syncFullscreen);
  window.addEventListener("sitio-fullscreen", syncFullscreen);
  syncFullscreen();
})();
