"use strict";
(() => {
  const CONFIG = Object.freeze({
    intervalo: 5000,
    precarga: 3
  });
  const hero = document.querySelector(".hero-ensayo");
  if (!hero) return;

  const fotos = [...hero.querySelectorAll(".hero-fotos img")];
  const fechas = fotos.map(foto => {
    const texto = foto.alt.match(/\d{2}\/\d{2}\/\d{4}$/)[0];
    const iso = texto.split("/").reverse().join("-");
    return { texto, iso, tiempo: Date.parse(iso) };
  });
  const tiempo = hero.querySelector(".hero-tiempo");
  const fecha = hero.querySelector("time");
  const dia = hero.querySelector("[data-hero-dia]");
  const contador = hero.querySelector("[data-hero-foto]");
  const reproduccion = hero.querySelector("[data-hero-play]");
  const accesos = hero.querySelector(".hero-accesos");
  const movimiento = matchMedia("(prefers-reduced-motion: reduce)");
  const puntero = matchMedia("(hover: hover) and (pointer: fine)");
  const fallidas = new Set();
  let actual = 0;
  let turno = 0;
  let activo = false;
  let reproduce = !movimiento.matches;
  let temporizador;
  let precarga;
  let interiorVisible = !("IntersectionObserver" in window);

  function mostrarDatos(indice) {
    const toma = fechas[indice];
    fecha.textContent = toma.texto;
    fecha.dateTime = toma.iso;
    dia.textContent = "Día " + (1 + Math.round((toma.tiempo - fechas[0].tiempo) / 86400000)) + " del ensayo";
    contador.textContent = "Foto " + (indice + 1) + " / " + fotos.length;
    tiempo.value = String(indice + 1);
    tiempo.setAttribute("aria-valuetext", contador.textContent + ", " + toma.texto);
  }

  function preparar(foto) {
    if (foto.hasAttribute("src")) return;
    foto.fetchPriority = "low";
    foto.src = foto.dataset.src;
  }

  function programar() {
    clearTimeout(temporizador);
    clearTimeout(precarga);
    if (!activo || !reproduce) return;
    const siguientes = [];
    for (let paso = 1; paso < fotos.length && siguientes.length < CONFIG.precarga; paso++) {
      const indice = (actual + paso) % fotos.length;
      if (!fallidas.has(indice)) siguientes.push(indice);
    }
    if (!siguientes.length) return;
    // La primera foto tiene prioridad. Solo se pide una ventana de las siguientes.
    precarga = setTimeout(() => siguientes.forEach(indice => preparar(fotos[indice])), 2700);
    temporizador = setTimeout(() => mostrar(siguientes[0]), CONFIG.intervalo);
  }

  async function mostrar(indice) {
    if (indice === actual) return programar();
    const solicitud = ++turno;
    const foto = fotos[indice];
    preparar(foto);
    try {
      await foto.decode();
    } catch {
      if (solicitud !== turno) return;
      fallidas.add(indice);
      mostrarDatos(actual);
      return programar();
    }
    if (solicitud !== turno || !activo) return;
    hero.querySelector(".foto-saliente")?.classList.remove("foto-saliente");
    fotos[actual].classList.add("foto-saliente");
    fotos[actual].classList.remove("foto-activa");
    fotos[actual].setAttribute("aria-hidden", "true");
    actual = indice;
    foto.classList.add("foto-activa");
    foto.setAttribute("aria-hidden", "false");
    mostrarDatos(indice);
    programar();
  }

  function actualizarReproduccion() {
    reproduccion.textContent = reproduce ? "Pausar" : "Reproducir";
    reproduccion.setAttribute("aria-label", reproduce ? "Pausar la secuencia de fotos" : "Reproducir la secuencia de fotos");
    turno++;
    programar();
  }

  function sincronizarVisibilidad() {
    const visible = interiorVisible && !document.hidden && !hero.hidden;
    if (activo === visible) return;
    activo = visible;
    hero.toggleAttribute("data-hero-activo", activo);
    turno++;
    programar();
  }

  reproduccion.hidden = false;
  tiempo.hidden = false;
  tiempo.max = String(fotos.length);
  mostrarDatos(0);
  actualizarReproduccion();
  reproduccion.addEventListener("click", () => {
    reproduce = !reproduce;
    actualizarReproduccion();
  });
  tiempo.addEventListener("change", () => {
    reproduce = false;
    actualizarReproduccion();
    mostrar(Number(tiempo.value) - 1);
  });
  movimiento.addEventListener("change", () => {
    if (movimiento.matches) reproduce = false;
    actualizarReproduccion();
  });
  document.addEventListener("visibilitychange", sincronizarVisibilidad);

  const dock = accesos.cloneNode(true);
  dock.className = "hero-dock";
  dock.hidden = true;
  hero.append(dock);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entrada]) => {
      interiorVisible = entrada.isIntersecting;
      sincronizarVisibilidad();
    }).observe(hero);
    new IntersectionObserver(([entrada]) => {
      dock.hidden = entrada.isIntersecting || window.scrollY < 100 || hero.hidden;
    }).observe(accesos);
  }
  sincronizarVisibilidad();

  // El polen se dibuja una sola vez. CSS mueve el lienzo sin repintar cada partícula.
  function dibujarPolen() {
    const canvas = hero.querySelector(".hero-polen");
    canvas.hidden = movimiento.matches;
    if (movimiento.matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#d9a441";
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc((17 + i * 73) % 300, (23 + i * 47) % 170, i % 3 ? 1 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  dibujarPolen();
  movimiento.addEventListener("change", dibujarPolen);

  let cuadro = 0;
  hero.addEventListener("pointermove", evento => {
    if (!activo || movimiento.matches || !puntero.matches) return;
    const enlace = evento.target.closest(".hero-accesos a");
    cancelAnimationFrame(cuadro);
    cuadro = requestAnimationFrame(() => {
      const marco = hero.getBoundingClientRect();
      hero.style.setProperty("--hero-x", ((evento.clientX - marco.left) / marco.width - .5) * 12 + "px");
      hero.style.setProperty("--hero-y", ((evento.clientY - marco.top) / marco.height - .5) * 9 + "px");
      if (!enlace) return;
      const caja = enlace.getBoundingClientRect();
      enlace.style.setProperty("--iman-x", ((evento.clientX - caja.left) / caja.width - .5) * 8 + "px");
      enlace.style.setProperty("--iman-y", ((evento.clientY - caja.top) / caja.height - .5) * 5 + "px");
    });
  });
  hero.addEventListener("pointerleave", () => {
    cancelAnimationFrame(cuadro);
    hero.style.removeProperty("--hero-x");
    hero.style.removeProperty("--hero-y");
  });
  for (const enlace of accesos.querySelectorAll("a")) {
    enlace.addEventListener("pointerleave", () => {
      cancelAnimationFrame(cuadro);
      enlace.style.removeProperty("--iman-x");
      enlace.style.removeProperty("--iman-y");
    });
  }
  hero.toggleAttribute("data-hero-listo", true);

  // portal.js navega las anclas y llama a este punto de entrada al iniciar.
  window.iniciarCarruselPortada = () => programar();
  const recursos = document.getElementById("recursos-secciones").content;
  const pendientes = new Map();
  function recurso(ref) {
    const css = !!ref.dataset.href;
    const url = ref.dataset.href || ref.dataset.src;
    if (pendientes.has(url)) return pendientes.get(url);
    const carga = new Promise((resolve,reject) => {
      const el = document.createElement(css ? "link" : "script");
      el.onload = resolve;
      el.onerror = () => { el.remove(); pendientes.delete(url); reject(new Error(url)); };
      if (css) {
        el.rel = "stylesheet"; el.href = url;
        const base = /^(germinacion|documento|curva-documento|modern-theme)\./.test(url);
        document.querySelector(base ? 'link[href^="pie-institucional"]' : 'link[href^="interaccion-tesis"]').before(el);
      } else {
        el.async = false; el.src = url; document.body.append(el);
      }
    });
    pendientes.set(url,carga);
    return carga;
  }
  let navegacion = 0;
  window.prepararSeccion = async function(active) {
    const turno = ++navegacion;
    sincronizarVisibilidad();
    dock.hidden = true;
    const interior = active !== "inicio";
    document.documentElement.classList.toggle("entrada-interior", interior);
    if (!interior) return;
    const estado = document.getElementById("estadoEntrada");
    estado.textContent = "Cargando sección…";
    const germ = /^(datos_germinacion|germinacion|ensayos-horizontal|donut-dashboard)\./;
    const refs = [...recursos.children].filter(ref => ref.dataset.href ||
      (active === "germinacion" ? germ.test(ref.dataset.src) :
       active === "desarrollo" && !/^(germinacion|ensayos-horizontal)\./.test(ref.dataset.src)));
    try {
      await Promise.all(refs.map(recurso));
      if (turno === navegacion) document.documentElement.classList.remove("entrada-interior");
    } catch {
      if (turno === navegacion) {
        estado.textContent = "No se pudo abrir esta sección. ";
        const retry = document.createElement("button");
        retry.textContent = "Volver a intentar"; retry.onclick = () => location.reload(); estado.append(retry);
      }
    }
  };
})();
