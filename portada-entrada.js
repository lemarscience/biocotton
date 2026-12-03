"use strict";
(() => {
  const title = document.querySelector("#inicio .copy h1");
  if (!title || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const label = title.textContent.trim();
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  visual.append(...title.childNodes);
  const walker = document.createTreeWalker(visual, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  let index = 0;
  for (const node of textNodes) {
    const letters = document.createDocumentFragment();
    for (const character of node.data) {
      if (/\s/u.test(character)) {
        letters.append(character);
        continue;
      }
      const letter = document.createElement("span");
      letter.className = "portada-letra";
      letter.style.setProperty("--retraso-letra", `${260 + index++ * 9}ms`);
      letter.textContent = character;
      letters.append(letter);
    }
    node.replaceWith(letters);
  }
  title.setAttribute("aria-label", label);
  title.append(visual);
})();
