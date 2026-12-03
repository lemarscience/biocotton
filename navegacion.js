"use strict";
(() => {
  const frameName = "seccion-del-sitio";
  const isSection = window.name === frameName && window !== parent;
  const root = document.documentElement;
  const sections = new Set(["index.html", "visor.html", "presentacion.html", "consultas.html", "crecimiento_graficas.html", "curva_tratamientos.html"]);
  let frame;
  let frameTrigger;
  let suspended = [];
  let preview;

  function host() {
    if (isSection) {
      try { return parent.NavegacionSitio || api; } catch { return api; }
    }
    return api;
  }

  const api = {
    active: () => Boolean(document.fullscreenElement),
    async toggle() {
      if (api.active()) {
        await document.exitFullscreen();
      } else if (typeof ampliarEnsayo === "function") {
        await ampliarEnsayo(root);
      } else {
        await root.requestFullscreen();
      }
    }
  };
  window.NavegacionSitio = api;

  const exit = document.createElement("button");
  exit.type = "button";
  exit.className = "sitio-salir fullscreen-toggle";
  exit.dataset.siteFullscreen = "";
  exit.hidden = true;
  if (window === parent || isSection) document.body.append(exit);
  api.isFullscreen = () => host().active();

  function syncControls() {
    const active = api.isFullscreen();
    const title = active ? "Salir de pantalla completa" : "Pantalla completa";
    for (const button of document.querySelectorAll("[data-site-fullscreen], #ampliarMesada, #germFullscreen")) {
      button.title = title;
      button.setAttribute("aria-label", title);
      button.setAttribute("aria-pressed", String(active));
    }
    exit.hidden = !active || [...document.querySelectorAll("[data-site-fullscreen], #ampliarMesada, #germFullscreen")].some(button => button !== exit && button.getClientRects().length > 0);
    try { frame?.contentWindow.dispatchEvent(new Event("sitio-fullscreen")); } catch { /* Otra procedencia. */ }
  }

  window.addEventListener("sitio-fullscreen", syncControls);
  document.addEventListener("fullscreenchange", syncControls);
  window.addEventListener("hashchange", () => requestAnimationFrame(syncControls));
  document.addEventListener("click", async event => {
    if (event.target.closest("[role=tab]")) requestAnimationFrame(syncControls);
    if (!event.target.closest("[data-site-fullscreen], #ampliarMesada, #germFullscreen")) return;
    try {
      await host().toggle();
    } catch {
      syncControls();
    }
  });
  syncControls();

  function showSection(url) {
    frame = document.createElement("iframe");
    frame.name = frameName;
    frame.className = "sitio-seccion";
    frame.title = "Sección del sitio";
    frame.src = url;
    suspended = [...document.body.children].filter(element => !element.inert);
    suspended.forEach(element => { element.inert = true; });
    document.body.append(frame);
    window.dispatchEvent(new Event("sitio-fullscreen"));
    frame.focus();
  }

  window.addEventListener("popstate", event => {
    if (event.state?.seccionSitio && !frame) {
      showSection(event.state.seccionSitio);
    } else if (!event.state?.seccionSitio && frame) {
      frame.remove();
      frame = null;
      suspended.forEach(element => { element.inert = false; });
      suspended = [];
      window.dispatchEvent(new Event("sitio-fullscreen"));
      frameTrigger?.focus({ preventScroll: true });
    }
  });

  function showPreview(content, trigger) {
    if (!preview) {
      preview = document.createElement("dialog");
      preview.className = "sitio-ampliacion";
      preview.setAttribute("aria-label", "Vista ampliada");
      const back = document.createElement("button");
      back.type = "button";
      back.textContent = "← Volver";
      back.onclick = () => preview.close();
      const toolbar = document.createElement("div");
      toolbar.className = "sitio-ampliacion-barra";
      const title = document.createElement("h2");
      title.className = "sitio-ampliacion-titulo";
      title.id = "sitio-ampliacion-titulo";
      preview.removeAttribute("aria-label");
      preview.setAttribute("aria-labelledby", title.id);
      const zoomLabel = document.createElement("label");
      zoomLabel.textContent = "Zoom ";
      const zoom = document.createElement("select");
      zoom.className = "sitio-ampliacion-zoom";
      for (const scale of [100, 125, 150, 200, 300]) {
        zoom.add(new Option(scale === 100 ? "Ajustar" : scale + " %", scale));
      }
      zoomLabel.append(zoom);
      toolbar.append(back, title, zoomLabel);
      const view = document.createElement("div");
      view.className = "sitio-ampliacion-vista";
      zoom.onchange = () => {
        view.style.setProperty("--ampliacion", zoom.value + "%");
        if (zoom.value === "100") view.scrollTo(0, 0);
      };
      preview.append(toolbar, view);
      document.body.append(preview);
    }
    let embeddedFrame;
    try { embeddedFrame = window.frameElement; } catch { /* Visor abierto como archivo. */ }
    embeddedFrame?.classList.add("sitio-marco-ampliado");
    const view = preview.lastElementChild;
    const title = preview.querySelector(".sitio-ampliacion-titulo");
    title.textContent = content.getAttribute("aria-label") ||
      trigger.closest("figure")?.querySelector("figcaption")?.textContent.trim() ||
      content.alt || content.title || "Vista ampliada";
    preview.classList.toggle("sitio-ampliacion-documento", Boolean(trigger.closest("#desarrollo")));
    const zoom = preview.querySelector(".sitio-ampliacion-zoom");
    zoom.value = "100";
    zoom.parentElement.hidden = content.tagName === "IFRAME";
    zoom.onchange();
    view.replaceChildren(content);
    preview.addEventListener("close", () => {
      view.replaceChildren();
      embeddedFrame?.classList.remove("sitio-marco-ampliado");
      trigger.focus({ preventScroll: true });
    }, { once: true });
    preview.showModal();
  }

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest("a[href]:not([download])");
    if (!anchor) return;
    const url = new URL(anchor.href, location.href);
    const local = url.origin === location.origin && new URL(".", url).href === new URL(".", location.href).href;
    const page = url.pathname.split("/").pop();
    const photoPage = local && page === "foto.html";
    const imageLink = /\.(?:png|jpe?g|webp|svg|gif|avif)$/i.test(url.pathname) ||
      ["data:", "blob:"].includes(url.protocol) && (anchor.target === "_blank" || anchor.querySelector("img"));
    if (photoPage || imageLink) {
      event.preventDefault();
      const media = document.createElement(photoPage ? "iframe" : "img");
      if (photoPage) {
        media.title = "Fotografía del ensayo";
        url.searchParams.set("ampliada", "1");
      }
      else media.alt = anchor.querySelector("img")?.alt || anchor.title || "Imagen ampliada";
      media.src = url.href;
      showPreview(media, anchor);
    } else if (local && !isSection && api.active() && (sections.has(page) || !page) &&
        (url.pathname !== location.pathname || url.search !== location.search)) {
      event.preventDefault();
      frameTrigger = anchor;
      history.pushState({ seccionSitio: url.href }, "");
      showSection(url.href);
    }
  });

  // Place the control beside each chart, including charts regenerated by filters.
  const chartSelector = "svg.height-profile, svg.means-profile, #germChart svg, #chart.chart svg, #distSvg, #partSvg, #assSvg, #consultaGrafica svg";
  function addChartButtons() {
    for (const chart of document.querySelectorAll(chartSelector)) {
      const position = chart.closest("#germChart") || chart;
      const previous = position.previousElementSibling;
      if (previous?.matches(".sitio-ampliar-grafico")) {
        if (position === chart) continue;
        previous.remove();
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sitio-ampliar-grafico";
      button.textContent = "Ampliar gráfico";
      button.onclick = () => {
        const enlarged = chart.cloneNode(true);
        enlarged.removeAttribute("id");
        showPreview(enlarged, button);
      };
      position.before(button);
    }
  }
  addChartButtons();
  new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes].some(node =>
      node.nodeType === 1 && !node.closest(".sitio-ampliacion") &&
      (node.matches(chartSelector) || node.querySelector(chartSelector))))) addChartButtons();
  }).observe(document.body, { childList: true, subtree: true });
})();
