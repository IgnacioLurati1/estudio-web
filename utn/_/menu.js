// The menu at the top left: a drawer with every feature of the site. Esc, a click outside and the close button close
// it, and the focus goes back to the button. The slide lives in utn.css: data-fuera is the drawer out of view, and
// data-saliendo makes the way out faster. Without motion, utn.css leaves only the fade.
(() => {
  const boton = document.getElementById('menuAbrir');
  const dlg = document.getElementById('menu');
  if (!boton || !dlg || typeof dlg.showModal !== 'function') return;
  const panel = dlg.querySelector('.mn-panel');
  let espera = 0;

  const sinTransicion = () => getComputedStyle(panel).transitionDuration.split(',').every((d) => parseFloat(d) === 0);

  const abrir = () => {
    if (dlg.open) return;
    clearTimeout(espera);
    delete dlg.dataset.saliendo;
    dlg.dataset.fuera = '';
    dlg.showModal();
    // The drawer starts out of view, so the slide has somewhere to come from.
    void panel.offsetWidth;
    delete dlg.dataset.fuera;
    boton.setAttribute('aria-expanded', 'true');
  };

  const cerrar = () => {
    if (!dlg.open || 'saliendo' in dlg.dataset) return;
    const listo = () => {
      clearTimeout(espera);
      panel.removeEventListener('transitionend', alTerminar);
      if (dlg.open) dlg.close();
    };
    const alTerminar = (e) => {
      if (e.target === panel) listo();
    };
    dlg.dataset.saliendo = '';
    dlg.dataset.fuera = '';
    if (sinTransicion()) {
      listo();
      return;
    }
    panel.addEventListener('transitionend', alTerminar);
    espera = setTimeout(listo, 400);
  };

  boton.addEventListener('click', abrir);
  dlg.addEventListener('cancel', (e) => {
    // Esc: the drawer goes out the same way. If the browser does not let us wait, it closes at once.
    if (!e.cancelable) return;
    e.preventDefault();
    cerrar();
  });
  dlg.addEventListener('click', (e) => {
    if (!panel.contains(e.target) || e.target.closest('[data-menu-cerrar]')) cerrar();
  });
  dlg.addEventListener('close', () => {
    clearTimeout(espera);
    delete dlg.dataset.saliendo;
    delete dlg.dataset.fuera;
    boton.setAttribute('aria-expanded', 'false');
    boton.focus();
  });
  // Coming back with the browser's back button should not find the menu still open.
  window.addEventListener('pagehide', () => {
    if (dlg.open) dlg.close();
  });
})();

// El Santo Libro: once, on the first visit after the book opens, a popup that takes there. Only when the service
// answers the book, so it never sends anyone to a closed one. libro.html itself marks it as seen.
(() => {
  const CLAVE = 'utn-libro-aviso';
  const AQUI = document.currentScript?.src || new URL('_/menu.js', location.href).href;
  const marcar = () => {
    try {
      localStorage.setItem(CLAVE, '1');
      return true;
    } catch {
      return false;
    }
  };
  // Not over the sign-in sheet either: whoever is there came to sign in. It shows on the next page.
  if (/\/ingresar\.html$/.test(location.pathname)) return;
  if (/\/libro\.html$/.test(location.pathname)) {
    marcar();
    return;
  }
  try {
    if (localStorage.getItem(CLAVE)) return;
  } catch {
    return;
  }
  window.addEventListener('load', async () => {
    const S = window.UTN_SERVICIO;
    if (!S?.hay || typeof HTMLDialogElement !== 'function') return;
    const r = await S.pedir('libro', { datos: { n: '1' } });
    if (!r.ok || document.querySelector('dialog[open]') || !marcar()) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('anuncio.css', AQUI).href;
    document.head.append(css);
    await new Promise((listo) => {
      css.onload = listo;
      css.onerror = listo;
    });
    const el = (tag, clase, texto) => {
      const e = document.createElement(tag);
      if (clase) e.className = clase;
      if (texto) e.textContent = texto;
      return e;
    };
    const d = el('dialog', 'an-libro');
    d.setAttribute('aria-labelledby', 'anLibroT');
    const foto = el('img', 'an-foto');
    foto.src = new URL('libro-anuncio.webp', AQUI).href;
    foto.alt = 'El Santo Libro sobre un banco del aula';
    foto.width = 760;
    foto.height = 500;
    const t = el('h2', 'an-titulo', 'Dejá tu huella en la UTN');
    t.id = 'anLibroT';
    const ir = el('a', 'an-ir', 'Ir al libro');
    ir.href = new URL('../libro.html', AQUI).href;
    const no = el('button', 'an-no', 'Ahora no');
    no.type = 'button';
    no.addEventListener('click', () => d.close());
    const acciones = el('div', 'an-acciones');
    acciones.append(ir, no);
    d.append(foto, t, acciones);
    // A click on the backdrop closes it too.
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    ir.focus();
  });
})();
