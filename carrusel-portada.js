"use strict";
function iniciarCarruselPortada(galeria) {
  const imagenes = [...galeria.querySelectorAll("img")];
  const movimiento = matchMedia("(prefers-reduced-motion: reduce)");
  const visor = galeria.closest("figure");
  const controles = visor?.querySelector(".timelapse-controles");
  const reproducir = controles?.querySelector("[data-timelapse-reproducir]");
  const posicion = visor?.querySelector(".timelapse-posicion");
  const estado = visor?.querySelector("[data-timelapse-estado]");
  const fecha = estado?.querySelector("time");
  const contador = estado?.querySelector(".timelapse-contador");
  const fallidas = new Set();
  let actual = 0;
  let temporizador;
  let solicitud = 0;
  let reproduciendo = !movimiento.matches;
  const visible = () => !document.hidden && !galeria.closest("[hidden]");
  const siguiente = (indice, paso) => (indice + paso + imagenes.length) % imagenes.length;

  function actualizarControles() {
    if (!controles) return;
    const fechaActual = imagenes[actual].alt.match(/\d{2}\/\d{2}\/\d{4}$/)?.[0];
    if (fechaActual) {
      fecha.textContent = fechaActual;
      fecha.dateTime = fechaActual.split("/").reverse().join("-");
    }
    contador.textContent = (actual + 1) + " / " + imagenes.length;
    posicion.value = String(actual + 1);
    posicion.setAttribute("aria-valuetext", "Foto " + (actual + 1) + " de " + imagenes.length +
      (fechaActual ? ", " + fechaActual : ""));
    estado.setAttribute("aria-live", reproduciendo ? "off" : "polite");
    reproducir.textContent = reproduciendo ? "Pausar" : "Reproducir";
  }

  function cargar(imagen) {
    if (!imagen.hasAttribute("src")) imagen.src = imagen.dataset.src;
  }

  function programar() {
    clearTimeout(temporizador);
    if (!reproduciendo || !visible() || imagenes.length < 2) return;
    let indice = siguiente(actual, 1);
    while (indice !== actual && fallidas.has(indice)) indice = siguiente(indice, 1);
    if (indice === actual) return;
    cargar(imagenes[indice]);
    temporizador = setTimeout(() => { if (reproduciendo && visible()) mostrar(indice); }, 5000);
  }

  async function mostrar(indice) {
    clearTimeout(temporizador);
    const turno = ++solicitud;
    if (indice === actual) {
      programar();
      return;
    }
    const imagen = imagenes[indice];
    cargar(imagen);
    try {
      await imagen.decode();
    } catch {
      if (turno !== solicitud) return;
      fallidas.add(indice);
      actualizarControles();
      programar();
      return;
    }
    if (turno !== solicitud || !visible()) return;
    const anterior = imagenes[actual];
    galeria.querySelector(".foto-saliente")?.classList.remove("foto-saliente");
    anterior.classList.add("foto-saliente");
    anterior.classList.remove("foto-activa");
    anterior.setAttribute("aria-hidden", "true");
    actual = indice;
    imagen.classList.add("foto-activa");
    imagen.setAttribute("aria-hidden", "false");
    actualizarControles();
    programar();
  }

  function ajustarReproduccion(activa) {
    reproduciendo = activa;
    solicitud++;
    actualizarControles();
    programar();
  }

  if (controles) {
    controles.hidden = false;
    posicion.hidden = false;
    posicion.max = String(imagenes.length);
    galeria.addEventListener("pointerup", event => {
      if (event.pointerType !== "mouse") visor.classList.toggle("timelapse-mostrar-controles");
    });
    reproducir.addEventListener("click", () => ajustarReproduccion(!reproduciendo));
    function recorrer(indice) {
      ajustarReproduccion(false);
      mostrar(indice);
    }
    controles.querySelector("[data-timelapse-anterior]").addEventListener("click", () => recorrer(siguiente(actual, -1)));
    controles.querySelector("[data-timelapse-siguiente]").addEventListener("click", () => recorrer(siguiente(actual, 1)));
    posicion.addEventListener("change", () => recorrer(Number(posicion.value) - 1));
  }

  movimiento.addEventListener("change", () => ajustarReproduccion(!movimiento.matches));
  document.addEventListener("visibilitychange", programar);
  window.addEventListener("hashchange", programar);
  actualizarControles();
  programar();
  return programar;
}
