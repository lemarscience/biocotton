"use strict";
(() => {
  const pngControls = [
    "#germExport", "#capturarMesada", "#cmpExport", "#png",
    "button.download[data-svg]", ".export-height", ".export-means", ".export-all"
  ].join(",");
  const targets = pngControls + ",a[download][href]";
  const names = {
    png: "Descargar imagen PNG",
    word: "Descargar documento en Word",
    pdf: "Descargar documento en PDF"
  };

  function applyIcon(control) {
    if (control.dataset.downloadIcon) return;
    const href = control.getAttribute("href") || "";
    const format = control.matches(pngControls) || /\.png(?:[?#]|$)/i.test(href) ? "png"
      : /\.docx?(?:[?#]|$)/i.test(href) ? "word"
      : /\.pdf(?:[?#]|$)/i.test(href) ? "pdf" : null;
    if (!format) return;
    control.dataset.downloadIcon = format;
    const original = control.textContent.trim();
    const label = control.getAttribute("aria-label") || (original.length > 7 ? original : names[format]);
    control.setAttribute("aria-label", label);
    if (!control.title) control.title = label;
  }

  function decorate(root) {
    if (root instanceof Element && root.matches(targets)) applyIcon(root);
    root.querySelectorAll(targets).forEach(applyIcon);
  }

  decorate(document);
  // El visor de curvas crea sus botones al cambiar la variable.
  new MutationObserver(records => {
    for (const {addedNodes} of records) {
      for (const node of addedNodes) if (node instanceof Element) decorate(node);
    }
  }).observe(document.body, {childList: true, subtree: true});
})();
