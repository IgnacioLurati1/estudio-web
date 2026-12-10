// «Cambio rápido» comes from the service, so a change made in the panel shows up without publishing. The page already
// has what was built, and that stays if the service does not answer. The last answer is reused at once to avoid a
// visible swap.
(() => {
  const S = window.UTN_SERVICIO;
  if (!S?.hay) return;
  const RAPIDA = "Materia de cambio rápido. El temario cambia seguido. Confirmá con tu comisión qué entra este año.";
  const CACHE = 'utn:niveles';
  const FRESCA = 10 * 60 * 1000;

  const aplicarMateria = (d) => {
    const lugar = document.querySelector('[data-marcas-materia]');
    if (!lugar) return;
    const rapida = d.rapidas.includes(document.body.dataset.materia);
    const hay = lugar.querySelector('.nivel[data-rapida]');
    if (rapida && !hay) {
      const p = document.createElement('p');
      p.className = 'nivel nivel-rapido';
      p.dataset.rapida = '1';
      p.textContent = RAPIDA;
      lugar.prepend(p);
    } else if (!rapida) hay?.remove();
  };

  const aplicarFila = (f, d) => {
    const marcas = f.querySelector('.c-marcas');
    const rapida = d.rapidas.includes(f.dataset.slug);
    const marcaRapida = marcas.querySelector('.c-rapida');
    if (rapida) f.dataset.rapida = '1';
    else delete f.dataset.rapida;
    if (rapida && !marcaRapida) {
      const r = document.createElement('span');
      r.className = 'c-marca c-rapida';
      r.textContent = 'Cambio rápido';
      marcas.prepend(r);
    } else if (!rapida) marcaRapida?.remove();
  };

  const valido = (d) => d && Array.isArray(d.rapidas);
  const aplicar = (d) => {
    if (!valido(d)) return;
    aplicarMateria(d);
    document.querySelectorAll('.c-fila').forEach((f) => aplicarFila(f, d));
  };

  if (!document.querySelector('[data-marcas-materia], .c-fila')) return;
  // A copy younger than FRESCA is enough: this changes a few times per term, so the next pages skip the question.
  let edad = Infinity;
  try {
    const guardado = JSON.parse(localStorage.getItem(CACHE));
    aplicar(guardado);
    if (valido(guardado) && Number.isFinite(guardado.cuando)) edad = Date.now() - guardado.cuando;
  } catch {
    /* Nothing saved, or storage is off: the built page stays until the answer arrives. */
  }
  if (edad >= 0 && edad < FRESCA) return;
  S.pedir('niveles').then((r) => {
    if (!r.ok || !valido(r.datos)) return;
    aplicar(r.datos);
    try {
      localStorage.setItem(CACHE, JSON.stringify({ cuando: Date.now(), rapidas: r.datos.rapidas }));
    } catch {
      /* No storage: the next visit starts from the built page. */
    }
  });
})();
