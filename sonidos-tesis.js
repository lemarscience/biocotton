"use strict";
(() => {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  const slideSound = { frequency: 523, type: "sine", duration: .14, volume: .12 };
  const buttonSound = { frequency: 390, type: "triangle", duration: .085, volume: .10 };
  const controls = 'button, a[href], input:is([type="button"], [type="submit"], [type="reset"], [type="image"]), [role="button"], [role="tab"]';
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let audio;
  let pendingNavigation;

  async function play({ frequency, type, duration, volume }) {
    if (!AudioEngine || document.hidden) return;
    try {
      audio ??= new AudioEngine();
      if (audio.state !== "running") await audio.resume();
      if (audio.state !== "running") return;

      const time = audio.currentTime;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = type;
      tone.frequency.setValueAtTime(frequency, time);
      gain.gain.setValueAtTime(.001, time);
      gain.gain.exponentialRampToValueAtTime(volume, time + .008);
      gain.gain.exponentialRampToValueAtTime(.001, time + duration);
      tone.connect(gain);
      gain.connect(audio.destination);
      tone.addEventListener("ended", () => { tone.disconnect(); gain.disconnect(); }, { once: true });
      tone.start(time);
      tone.stop(time + duration);
    } catch { /* Algunos navegadores administran la reproducción por dispositivo. */ }
  }

  document.addEventListener("tesis:filmina", () => play(slideSound));
  document.addEventListener("click", event => {
    if (!event.isTrusted) return;
    const control = event.target.closest(controls);
    if (!control || control.matches(':disabled, [aria-disabled="true"]')) return;
    if (!reducedMotion.matches) {
      control.animate?.([{ scale: ".975" }, { scale: "1" }], { duration: 145, easing: "ease-out" });
    }
    if (!control.matches("#presentacion #anterior, #presentacion #siguiente")) play(buttonSound);

    // Un cambio de documento corta el audio de la página que se cierra.
    if (!AudioEngine || control.tagName !== "A" || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        (control.target && control.target !== "_self") || control.hasAttribute("download")) return;
    const destination = new URL(control.href);
    if (destination.origin !== location.origin ||
        (destination.pathname === location.pathname && destination.search === location.search)) return;
    event.preventDefault();
    clearTimeout(pendingNavigation);
    pendingNavigation = setTimeout(() => location.assign(destination.href), 125);
  });
})();
