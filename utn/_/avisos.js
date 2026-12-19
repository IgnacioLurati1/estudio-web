// The bell (029): what happened to your summaries, only on the page. New comments on one of them and the milestones
// of times opened, downloads plus readings (10, 50, 100, 500, 1000). Never a mail, a push or anything outside the page. It shows only with an account
// and once the service answered: a service from before the avisos keeps it hidden. Opening it marks everything as read.
// The last answer is kept for two minutes, so going from page to page does not ask again each time.
(() => {
  const S = window.UTN_SERVICIO;
  if (!S?.hay) return;
  const AQUI = document.currentScript?.src || new URL('_/avisos.js', location.href).href;
  const GUARDADO = 'utn:avisos';
  const FRESCO = 2 * 60_000;
  const CADA = 5 * 60_000;

  const el = (tag, props = {}, ...hijos) => {
    const x = document.createElement(tag);
    Object.assign(x, props);
    x.append(...hijos);
    return x;
  };
  const SVG = 'http://www.w3.org/2000/svg';
  const campanita = () => {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'av-icono');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', 'M6 9a6 6 0 0 1 12 0c0 4.5 1.6 6.4 2.4 7.2.3.3.1.8-.3.8H3.9c-.4 0-.6-.5-.3-.8C4.4 15.4 6 13.5 6 9ZM9.8 20a2.3 2.3 0 0 0 4.4 0');
    s.append(p);
    return s;
  };

  const leerGuardado = () => {
    try {
      const g = JSON.parse(localStorage.getItem(GUARDADO));
      return g && g.usuario === S.usuario() && Array.isArray(g.datos?.avisos) ? g : null;
    } catch {
      return null;
    }
  };
  const guardar = (datos) => {
    try {
      localStorage.setItem(GUARDADO, JSON.stringify({ usuario: S.usuario(), cuando: Date.now(), datos }));
    } catch {
      /* Without storage it asks on every page. */
    }
  };
  const olvidar = () => {
    try {
      localStorage.removeItem(GUARDADO);
    } catch {
      /* Nothing kept. */
    }
  };

  const enlaceDe = (a) => {
    const u = new URL('../banco.html', AQUI);
    u.searchParams.set('materia', a.resumen.materia);
    if (a.tipo === 'comentario') u.searchParams.set('comentarios', '1');
    u.hash = `r-${a.resumen.id}`;
    return u.href;
  };
  const textoDe = (a) => {
    const titulo = `«${a.resumen.titulo}»`;
    if (a.tipo === 'vistas') return [titulo, ` ya se abrió ${Number(a.cantidad).toLocaleString('es-AR')} veces.`];
    return Number(a.cantidad) > 1 ? [`${a.cantidad} comentarios nuevos en `, titulo, '.'] : ['Comentaron tu resumen ', titulo, '.'];
  };
  const hace = (iso) => {
    const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
    if (!Number.isFinite(min)) return '';
    if (min < 1) return 'recién';
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ayer' : `hace ${d} días`;
  };

  let datos = null;
  let pedido = null;
  const cajas = [];

  const panel = el('div', { className: 'av-panel', id: 'avPanel' });
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Avisos');
  panel.popover = 'auto';
  const lista = el('ul', { className: 'av-lista' });
  panel.append(el('p', { className: 'av-titulo', textContent: 'Avisos' }), lista);
  let abiertoDesde = null;

  const pintarBoton = () => {
    const n = Math.max(0, Number(datos?.sin_leer) || 0);
    for (const { boton, numero } of cajas) {
      boton.closest('.av-caja').hidden = !datos || !S.usuario();
      numero.textContent = n > 9 ? '9+' : String(n);
      numero.hidden = n === 0;
      boton.setAttribute('aria-label', n ? `Avisos, ${n} sin leer` : 'Avisos');
    }
  };
  const pintarLista = (estado) => {
    if (estado === 'cargando') {
      lista.setAttribute('aria-busy', 'true');
      lista.replaceChildren(...[0, 1].map(() => el('li', { className: 'av-item av-esqueleto' }, el('span'), el('span'))));
      return;
    }
    lista.removeAttribute('aria-busy');
    if (estado === 'error') {
      lista.replaceChildren(el('li', { className: 'av-vacio', textContent: 'No se pudieron traer los avisos. Probá en un rato.' }));
      return;
    }
    const avisos = datos?.avisos || [];
    if (!avisos.length) {
      lista.replaceChildren(el('li', { className: 'av-vacio', textContent: 'Te avisamos acá cuando comenten tus resúmenes o se abran muchas veces.' }));
      return;
    }
    lista.replaceChildren(...avisos.map((a) => {
      const nuevo = !a.leido;
      const enlace = el('a', { className: 'av-enlace', href: enlaceDe(a) }, el('span', { className: 'av-texto' }, ...textoDe(a)), el('span', { className: 'av-cuando', textContent: hace(a.actualizado) }));
      if (nuevo) enlace.prepend(el('span', { className: 'vh', textContent: 'Nuevo. ' }));
      return el('li', { className: `av-item${nuevo ? ' av-nuevo' : ''}` }, enlace);
    }));
  };

  const traer = async ({ forzar = false } = {}) => {
    if (!S.usuario()) {
      datos = null;
      pintarBoton();
      return null;
    }
    const g = leerGuardado();
    if (g && !forzar && Date.now() - g.cuando < FRESCO) {
      datos = g.datos;
      pintarBoton();
      return datos;
    }
    if (g && !datos) {
      datos = g.datos;
      pintarBoton();
    }
    pedido ??= S.pedir('avisos', { cuenta: true }).finally(() => {
      pedido = null;
    });
    const r = await pedido;
    if (r.ok && Array.isArray(r.datos?.avisos)) {
      datos = r.datos;
      guardar(datos);
    } else if (r.status === 404 || r.status === 401) {
      // A service without avisos, or no session any more: the bell hides.
      datos = null;
      olvidar();
    }
    pintarBoton();
    return r.ok ? datos : null;
  };

  const marcarLeidos = () => {
    const sinLeer = (datos?.avisos || []).filter((a) => !a.leido);
    if (!sinLeer.length || !Number(datos?.sin_leer)) return;
    const hasta = Math.max(...sinLeer.map((a) => Number(a.id)));
    S.pedir('avisos-leidos', { json: { hasta }, cuenta: true, keepalive: true });
    // The list keeps the «new» look while it is open; the number goes now.
    datos = { ...datos, sin_leer: 0, avisos: datos.avisos.map((a) => ({ ...a, leido: true })) };
    guardar(datos);
    pintarBoton();
  };

  const ubicar = (boton) => {
    const r = boton.getBoundingClientRect();
    const ancho = Math.min(352, innerWidth - 16);
    panel.style.width = `${ancho}px`;
    panel.style.top = `${Math.round(r.bottom + 8)}px`;
    panel.style.left = `${Math.round(Math.max(8, Math.min(r.right - ancho, innerWidth - ancho - 8)))}px`;
  };
  // The bell is the popover's invoker: the browser opens and closes it, and a click on the bell is not a click outside.
  const preparar = (boton) => {
    abiertoDesde = boton;
    ubicar(boton);
    if (datos) pintarLista();
    else pintarLista('cargando');
  };
  const alAbrir = async () => {
    abiertoDesde?.setAttribute('aria-expanded', 'true');
    const nuevos = await traer({ forzar: true });
    if (!panel.matches(':popover-open')) return;
    if (!nuevos && !datos) pintarLista('error');
    else pintarLista();
    marcarLeidos();
  };
  panel.addEventListener('toggle', (e) => {
    if (e.newState === 'open') {
      alAbrir();
      return;
    }
    abiertoDesde?.setAttribute('aria-expanded', 'false');
    // Closed with Escape or the button: focus goes back to the bell. A click elsewhere keeps where it went.
    if (abiertoDesde && (!document.activeElement || document.activeElement === document.body || panel.contains(document.activeElement))) abiertoDesde.focus();
  });
  addEventListener('resize', () => {
    if (abiertoDesde && panel.matches(':popover-open')) ubicar(abiertoDesde);
  });

  // One bell before each account button of the page.
  const armar = () => {
    document.querySelectorAll('[data-cuenta]').forEach((cuenta) => {
      if (cuenta.previousElementSibling?.classList.contains('av-caja')) return;
      const numero = el('span', { className: 'av-numero', hidden: true });
      numero.setAttribute('aria-hidden', 'true');
      const boton = el('button', { type: 'button', className: `${cuenta.className} av-boton` }, campanita(), numero);
      boton.setAttribute('aria-expanded', 'false');
      boton.setAttribute('aria-controls', 'avPanel');
      boton.popoverTargetElement = panel;
      boton.addEventListener('click', () => {
        if (!panel.matches(':popover-open')) preparar(boton);
      });
      const caja = el('span', { className: 'av-caja', hidden: true }, boton);
      cuenta.before(caja);
      cajas.push({ boton, numero });
    });
    if (cajas.length) document.body.append(panel);
  };

  armar();
  if (!cajas.length) return;
  traer();
  addEventListener('utn:sesion', () => {
    if (!S.usuario()) {
      olvidar();
      if (panel.matches(':popover-open')) panel.hidePopover();
    }
    datos = null;
    traer({ forzar: true });
  });
  let ultima = Date.now();
  const alVolver = () => {
    if (document.hidden || Date.now() - ultima < CADA) return;
    ultima = Date.now();
    traer();
  };
  document.addEventListener('visibilitychange', alVolver);
  setInterval(alVolver, CADA);
})();
