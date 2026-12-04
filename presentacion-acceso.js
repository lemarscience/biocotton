(() => {
  const form = document.getElementById("formAcceso");
  const input = document.getElementById("clavePresentacion");
  const mensaje = document.getElementById("errorAcceso");
  const sesion = "tesis-presentacion-desbloqueada";
  function abrir() {
    form.querySelector("button").disabled = true;
    mensaje.textContent = "Cargando filminas…";
    for (const ref of document.getElementById("recursosFilminas").content.children) {
      const script = document.createElement("script");
      script.async = false;
      script.src = ref.dataset.src;
      script.onerror = () => {
        document.documentElement.classList.remove("entrada-filminas");
        mensaje.textContent = "No se pudieron cargar las filminas. ";
        const retry = document.createElement("button");
        retry.type = "button"; retry.textContent = "Reintentar";
        retry.onclick = () => location.reload(); mensaje.append(retry);
      };
      document.body.append(script);
    }
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (form.querySelector("button").disabled) return;
    if (input.value !== "512837") {
      mensaje.textContent = "La clave es incorrecta.";
      input.setAttribute("aria-invalid", "true"); input.select(); return;
    }
    try { sessionStorage.setItem(sesion, "1"); } catch {}
    input.value = ""; abrir();
  });
  input.oninput = () => { input.removeAttribute("aria-invalid"); mensaje.textContent = ""; };
  try { if (sessionStorage.getItem(sesion) === "1") abrir(); } catch {}
})();
