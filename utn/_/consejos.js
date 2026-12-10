// The advice board: every piece of advice is a post-it on a cork board. All of them at once, the general ones or one
// subject's. Touching a post-it opens it big, with what helped, the stars and the report. «Pegar un consejo» opens a
// blank one: one per account and subject, plus one general. Nothing is uploaded here.
// Everything that comes from a person goes through textContent.
(() => {
  const S = window.UTN_SERVICIO;
  const C = window.UTN_CUENTA;
  const E = window.UTN_ESTRELLAS;
  const $ = (id) => document.getElementById(id);
  if (!S?.hay || !C || !E) return;
  $('coSin').hidden = true;
  $('coTodo').hidden = false;

  const fMateria = $('coMateria');
  const chips = [...document.querySelectorAll('[data-co-filtro]')];
  const lista = $('coLista');
  const cuenta = $('coCuenta');
  const vacio = $('coVacio');
  const falla = $('coFalla');
  const nota = $('coNota');
  const hoja = $('coNotaHoja');
  const escribir = $('coEscribir');
  const form = $('coForm');
  const para = $('coPara');
  const texto = $('coTexto');
  const opciones = $('coOpciones');
  const enviar = $('coEnviar');
  const salida = $('coSalida');
  const salidaForm = $('coFormSalida');
  const TOPE = 3;
  const TODAS = 'todas';
  // The service sends at most this many on «Todos» (TOPE_CONSEJOS_TODOS in reglas.ts).
  const TOPE_TODOS = 300;
  const GENERAL = 'general';
  const MOTIVOS = { 'datos-personales': 'Tiene datos personales', ofensivo: 'Es ofensivo', derechos: 'Copia material sin permiso' };
  const YA_NO = 'Ese consejo ya no está.';
  const YA_MATERIA = 'Ya dejaste tu consejo en esta materia. Si querés cambiarlo, borralo y escribí otro.';
  const YA_GENERAL = 'Ya dejaste tu consejo general. Si querés cambiarlo, borralo y escribí otro.';
  const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-quieto');
  let serie = 0;
  let materias = [];
  let actuales = [];
  // What the board shows: «todas», «general» or a subject's slug.
  let filtro = TODAS;
  // The post-it to animate when the list is painted again: the one just pasted.
  let recien = '';

  const el = (tag, clase, t) => {
    const x = document.createElement(tag);
    if (clase) x.className = clase;
    if (t !== undefined) x.textContent = t;
    return x;
  };
  const con = (tag, clase, ...hijos) => {
    const x = el(tag, clase);
    x.append(...hijos);
    return x;
  };
  const decir = (nodo, t, error) => {
    // An empty one is hidden by CSS (:empty), so a status that appears is still announced.
    nodo.textContent = t;
    if (error) nodo.dataset.error = '1';
    else nodo.removeAttribute('data-error');
  };
  const fecha = (t) => {
    const f = new Date(t);
    return Number.isNaN(f.getTime()) ? '' : f.toLocaleDateString('es-AR');
  };
  const sinControles = (t) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t);
  const materiaDe = (slug) => materias.find((m) => m.s === slug);
  // Names come from the subject list of the page itself, so they show even if materias.json did not arrive.
  const esMateria = (slug) => Boolean(slug) && [...fMateria.options].some((o) => o.value === slug);
  const nombreDe = (slug) => (slug === GENERAL ? 'Para toda la carrera' : esMateria(slug) ? [...fMateria.options].find((o) => o.value === slug).text : '');
  const de = (c) => c.usuario || 'anónimo';

  // Color and tilt come from the id, so a post-it keeps them between visits and filters.
  const COLORES = ['amarillo', 'rosa', 'verde', 'celeste', 'naranja'];
  const semilla = (id) => [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const vestir = (nodo, id) => {
    const h = semilla(id);
    nodo.dataset.color = COLORES[h % COLORES.length];
    nodo.style.setProperty('--giro', `${((h >> 3) % 9) * 0.5 - 2}deg`);
  };

  // Skeletons (.esq in utn.css) while the advice is on its way: post-its in grey with lines as long as words.
  const esq = (ancho) => {
    const s = el('span', 'esq', ' ');
    if (ancho) s.style.setProperty('--ancho', ancho);
    return s;
  };
  const PEDAZOS = [['8em', '10em', '7em', '9em', '6em'], ['10em', '7.5em', '9em', '5em'], ['9em', '8em', '10em', '8.5em', '7em', '4em']];
  const postitEsq = (_, i) => {
    const li = el('li', 'co-item ba-esq');
    li.setAttribute('aria-hidden', 'true');
    const p = el('div', 'co-postit');
    const t = el('p', 'co-texto');
    PEDAZOS[i % PEDAZOS.length].forEach((w, n) => t.append(...(n ? [' '] : []), esq(w)));
    p.append(con('p', 'co-tema', esq('7em')), t, con('p', 'co-firma', esq('6em')));
    li.append(p);
    return li;
  };
  const casillaEsq = (ancho) => con('span', 'ba-casilla', esq(), con('span', '', esq(ancho)));

  const denuncia = (id) => {
    serie += 1;
    const caja = el('details', 'ba-mas');
    caja.append(el('summary', '', 'Denunciar'));
    const f = el('form', 'ba-form-chico');
    const sel = el('select');
    sel.id = `coMotivo${serie}`;
    const et = el('label', '', 'Motivo');
    et.htmlFor = sel.id;
    Object.entries(MOTIVOS).forEach(([v, t]) => {
      const o = el('option', '', t);
      o.value = v;
      sel.append(o);
    });
    const b = el('button', 'b-sec', 'Enviar denuncia');
    b.type = 'submit';
    const estado = el('p', 'es-estado');
    estado.setAttribute('role', 'status');
    f.append(et, sel, b, estado);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      b.disabled = true;
      b.textContent = 'Enviando…';
      const r = await C.conCuenta('Para denunciar hace falta una cuenta.', () => S.pedir('denunciar', { json: { consejo: id, motivo: sel.value }, cuenta: true }));
      b.disabled = false;
      b.textContent = 'Enviar denuncia';
      if (r.cancelado) return;
      if (r.ok) {
        const hecho = el('p', 'es-estado', 'Denuncia enviada.');
        hecho.setAttribute('role', 'status');
        hecho.tabIndex = -1;
        caja.replaceWith(hecho);
        hecho.focus();
        return;
      }
      decir(estado, S.mensaje(r, { ...S.SIN_TEXTO, 404: YA_NO, 429: 'Hubo demasiadas denuncias seguidas. Probá de nuevo en un rato.' }), true);
    });
    caja.append(f);
    return caja;
  };

  // What helped this person: pages of the subject and summaries from the bank, as plain links.
  const sirvio = (c) => {
    const enlaces = [];
    const m = materiaDe(c.materia);
    (c.paginas || []).forEach((p) => {
      const pag = m?.p.find((x) => x[2] === p.id);
      if (!pag) return;
      const a = el('a', '', `${pag[1]}, resumen de la materia`);
      a.href = `${c.materia}/${pag[0]}`;
      enlaces.push(a);
    });
    (c.resumenes || []).forEach((r) => {
      const a = el('a', '', `${r.titulo}, del banco`);
      a.href = `banco.html?materia=${encodeURIComponent(c.materia)}#r-${encodeURIComponent(r.id)}`;
      enlaces.push(a);
    });
    if (!enlaces.length) return null;
    return con('div', 'co-sirvio', el('p', 'co-sirvio-t', 'Le sirvió'), con('ul', '', ...enlaces.map((a) => con('li', '', a))));
  };

  // The small line under the text: who and how it was voted.
  const puntaje = (c) => {
    const n = Number(c.n) || 0;
    return n ? `${E.uno(c.prom)} de 5, ${n === 1 ? '1 voto' : `${n} votos`}` : 'Sin votos';
  };

  // One post-it on the board. The text is cut at a few lines there; the button over the whole note opens it.
  const item = (c) => {
    const li = el('li', 'co-item');
    li.dataset.id = c.id;
    const p = el('article', 'co-postit');
    vestir(p, c.id);
    const tema = nombreDe(c.materia);
    if (tema && filtro === TODAS) p.append(el('p', 'co-tema', tema));
    p.append(el('p', 'co-texto', c.texto), el('p', 'co-firma', de(c)), el('p', 'co-puntos', puntaje(c)));
    const abrir = el('button', 'co-abrir');
    abrir.type = 'button';
    abrir.append(el('span', 'vh', `Abrir el consejo de ${de(c)}`));
    abrir.addEventListener('click', () => abrirNota(c, abrir));
    p.append(abrir);
    if (recien && recien === c.id) {
      p.classList.add('co-recien');
      recien = '';
    }
    li.append(p);
    return li;
  };

  // The votes this tab saved, per advice and account. They win over mis-votos, which was asked once and does not know
  // them, so a vote still shows as yours after the board is painted again.
  const hechos = new Map();
  const votoPropio = async (id) => {
    const hecho = hechos.get(id);
    if (hecho && hecho.de === S.usuario()) return hecho.n;
    return ((await C.misVotos()).consejos || {})[id];
  };

  // The post-it big, unstuck from the board: the whole text, what helped, the stars, and delete or report.
  let desde = null;
  let abierto = null;
  const abrirNota = (c, boton) => {
    desde = boton;
    abierto = c;
    vestir(hoja, c.id);
    const titulo = el('h2', 'co-tema', nombreDe(c.materia) || 'Consejo');
    titulo.id = 'coNotaT';
    const partes = [titulo, el('p', 'co-texto', c.texto), el('p', 'co-firma', [de(c), fecha(c.creado)].filter(Boolean).join(', '))];
    const s = sirvio(c);
    if (s) partes.push(s);
    const yo = S.usuario();
    if (yo && yo === c.usuario) {
      partes.push(el('p', 'co-puntos', `${puntaje(c)}. Los demás votan tu consejo.`));
      const b = el('button', 'b-sec b-chico', 'Borrar mi consejo');
      b.type = 'button';
      const estado = el('p', 'es-estado');
      estado.setAttribute('role', 'status');
      b.addEventListener('click', async () => {
        if (!window.confirm('¿Seguro?')) return;
        b.disabled = true;
        const r = await C.conCuenta('Para borrar tu consejo hace falta una cuenta.', () => S.pedir('borrar-consejo', { json: { id: c.id }, cuenta: true }));
        b.disabled = false;
        if (r.ok) {
          refrescar(c.materia);
          abierto = null;
          nota.close();
          await cargar();
          decir(salida, 'Consejo borrado. Podés pegar otro.');
          salida.focus();
          return;
        }
        if (!r.cancelado) decir(estado, S.mensaje(r, { ...S.SIN_TEXTO, 403: 'Solo podés borrar el tuyo.', 404: YA_NO }), true);
      });
      partes.push(con('div', 'co-acciones', b, estado));
    } else {
      const estrellas = E.crear({
        rotulo: `Votar el consejo de ${de(c)}`,
        pedir: async (cuantas) => {
          const r = await S.pedir('votar-consejo', { json: { id: c.id, estrellas: cuantas }, cuenta: true });
          if (r.ok) {
            hechos.set(c.id, { de: S.usuario(), n: cuantas });
            Object.assign(c, { n: r.datos?.n ?? c.n, prom: r.datos?.prom ?? c.prom });
            refrescar(c.materia);
          }
          return r;
        },
        mensajes: { 403: 'No podés votar tu propio consejo.', 404: YA_NO, 429: 'Votaste muchas veces seguidas. Probá de nuevo en un rato.' },
      });
      estrellas.pintar(c);
      votoPropio(c.id)
        .then((n) => estrellas.fijarPropio(n))
        .catch(() => {});
      partes.push(con('div', 'co-acciones', estrellas.caja, denuncia(c.id)));
    }
    hoja.replaceChildren(...partes);
    nota.showModal();
    hoja.scrollTop = 0;
  };
  // Closing puts the post-it back with the numbers of a vote just given, without asking the service again.
  nota.addEventListener('close', () => {
    const viejo = abierto && lista.querySelector(`li[data-id="${CSS.escape(abierto.id)}"]`);
    if (viejo) {
      const nuevo = item(abierto);
      viejo.replaceWith(nuevo);
      desde = nuevo.querySelector('.co-abrir');
    }
    abierto = null;
    desde?.focus();
  });

  // Either cache can hold the advice: the subject's own and the one of the whole board.
  const refrescar = (materia) => {
    S.refrescar('consejos', { materia: TODAS });
    if (materia) S.refrescar('consejos', { materia });
  };

  // A click on the backdrop closes both dialogs, and the X of the blank post-it too.
  [nota, escribir].forEach((d) =>
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    })
  );
  document.querySelectorAll('[data-co-cerrar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  escribir.addEventListener('close', () => $('coPegar').focus());

  const marcar = (nombre, valor, etiqueta) => {
    const l = el('label', 'ba-casilla');
    const i = el('input');
    i.type = 'checkbox';
    i.name = nombre;
    i.value = valor;
    l.append(i, el('span', '', etiqueta));
    return l;
  };
  // Up to three of each kind. The rest of that kind waits until one is unchecked.
  const topes = () => {
    ['coPag', 'coRes'].forEach((nombre) => {
      const todas = [...form.querySelectorAll(`input[name="${nombre}"]`)];
      const llenas = todas.filter((i) => i.checked).length >= TOPE;
      todas.forEach((i) => {
        i.disabled = llenas && !i.checked;
      });
    });
  };
  opciones.addEventListener('change', topes);

  // A general one marks nothing: no pages and no summaries to choose from.
  let vueltaOpciones = 0;
  const pintarOpciones = async () => {
    vueltaOpciones += 1;
    const esta = vueltaOpciones;
    const general = para.value === GENERAL;
    $('coSirvio').hidden = general;
    if (general) {
      opciones.replaceChildren();
      return;
    }
    const grupo = (titulo, filas) => con('div', 'co-grupo', el('p', 'co-grupo-t', titulo), ...filas);
    const paginas = (materiaDe(para.value)?.p || []).map(([, nombre, id]) => marcar('coPag', id, nombre));
    // The bank's summaries arrive later: three boxes in grey hold their place meanwhile.
    const filasEsq = [casillaEsq('16em'), casillaEsq('11em'), casillaEsq('14em')];
    filasEsq.forEach((f) => f.setAttribute('aria-hidden', 'true'));
    const espera = grupo('Resúmenes del banco', [...filasEsq, el('span', 'vh', 'Cargando los resúmenes del banco.')]);
    espera.setAttribute('aria-busy', 'true');
    opciones.replaceChildren(grupo('Páginas de la materia', paginas), espera);
    const r = await S.pedir('banco', { datos: { materia: para.value } });
    if (esta !== vueltaOpciones) return;
    const resumenes = Array.isArray(r.datos?.resumenes) ? r.datos.resumenes : [];
    const banco = resumenes.length ? resumenes.map((x) => marcar('coRes', x.id, x.titulo)) : [el('p', 'ba-ayuda', 'Todavía no hay resúmenes de esta materia en el banco.')];
    espera.replaceWith(grupo('Resúmenes del banco', banco));
    topes();
  };

  // When the board already shows the person's advice for that subject, the form says so instead of failing later.
  const pintarPara = () => {
    const general = para.value === GENERAL;
    document.querySelectorAll('[data-co-modo]').forEach((p) => {
      p.hidden = p.dataset.coModo !== (general ? GENERAL : 'materia');
    });
    document.querySelectorAll('[data-con-materia]').forEach((a) => {
      a.href = `subir.html${general ? '' : `?materia=${encodeURIComponent(para.value)}`}`;
    });
    const yo = S.usuario();
    const mio = yo && actuales.some((c) => c.usuario === yo && c.materia === para.value);
    decir(salidaForm, mio ? (general ? YA_GENERAL : YA_MATERIA) : '');
    enviar.disabled = Boolean(mio);
    pintarOpciones();
  };
  para.addEventListener('change', pintarPara);

  $('coPegar').addEventListener('click', () => {
    // The subject on the board is the one proposed. On «Todos», the general one.
    const v = filtro === TODAS ? GENERAL : filtro;
    if ([...para.options].some((o) => o.value === v) && para.value !== v) {
      para.value = v;
      form.querySelectorAll('input[type="checkbox"]').forEach((i) => {
        i.checked = false;
      });
    }
    marcarError('');
    pintarPara();
    escribir.showModal();
    texto.focus();
  });

  let vuelta = 0;
  let relojEsq = 0;
  let primera = true;
  const ponerEsqueleto = () => {
    lista.replaceChildren(...[0, 1, 2, 3, 4, 5].map(postitEsq));
    vacio.hidden = true;
    cuenta.replaceChildren(esq('9em'), el('span', 'vh', 'Cargando los consejos.'));
  };
  const contar = (n) => {
    if (!n) return '';
    if (filtro === GENERAL) return n === 1 ? '1 consejo general' : `${n} consejos generales`;
    if (filtro === TODAS) return n >= TOPE_TODOS ? `Los ${n} mejor votados` : n === 1 ? '1 consejo' : `${n} consejos`;
    return `${n === 1 ? '1 consejo' : `${n} consejos`} de ${nombreDe(filtro)}`;
  };
  async function cargar() {
    vuelta += 1;
    const esta = vuelta;
    falla.hidden = true;
    lista.setAttribute('aria-busy', 'true');
    clearTimeout(relojEsq);
    // The first skeleton is already up from the start. Later, the old board stays dimmed for 150 ms before it.
    if (!primera) relojEsq = setTimeout(ponerEsqueleto, 150);
    const pedido = filtro;
    const r = await S.pedir('consejos', { datos: { materia: pedido } });
    if (esta !== vuelta) return;
    clearTimeout(relojEsq);
    primera = false;
    lista.removeAttribute('aria-busy');
    const consejos = Array.isArray(r.datos?.consejos) ? r.datos.consejos : null;
    if (!r.ok || !consejos) {
      falla.hidden = false;
      $('coFallaTexto').textContent = `No se pudieron cargar los consejos. ${S.mensaje(r, { 404: 'El servicio todavía no tiene consejos.' })}`;
      lista.replaceChildren();
      vacio.hidden = true;
      cuenta.textContent = '';
      return;
    }
    // One subject's list does not say the subject of each one: it is the one asked for.
    actuales = consejos.map((c) => (c.materia ? c : { ...c, materia: pedido }));
    // The server already sorted them, best voted first.
    lista.replaceChildren(...actuales.map(item));
    vacio.textContent = pedido === TODAS ? 'Todavía no hay consejos. Pegá el primero.' : pedido === GENERAL ? 'Todavía no hay consejos generales. Pegá el primero.' : 'Todavía no hay consejos para esta materia. Pegá el primero.';
    vacio.hidden = actuales.length > 0;
    cuenta.textContent = contar(actuales.length);
  }
  $('coReintentar').addEventListener('click', cargar);

  const errorTexto = $('coTextoError');
  const marcarError = (t) => {
    errorTexto.textContent = t;
    errorTexto.hidden = !t;
    if (t) texto.setAttribute('aria-invalid', 'true');
    else texto.removeAttribute('aria-invalid');
  };
  texto.addEventListener('input', () => marcarError(''));

  const MENSAJES = {
    texto: 'El consejo tiene que tener de 10 a 1500 caracteres.',
    resumenes: 'Uno de los resúmenes que marcaste ya no está en el banco. Recargá la página y marcalos de nuevo.',
    paginas: 'Una de las páginas que marcaste no es de esta materia. Recargá la página y probá de nuevo.',
    429: 'Llegaste al tope de consejos por hoy. Probá de nuevo mañana.',
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    decir(salidaForm, '');
    const t = texto.value.trim();
    if ([...t].length < 10 || [...t].length > 1500) {
      marcarError(MENSAJES.texto);
      texto.focus();
      return;
    }
    if (!sinControles(t)) {
      marcarError('El texto tiene caracteres que no se pueden usar.');
      texto.focus();
      return;
    }
    const general = para.value === GENERAL;
    const elegidos = (nombre) => [...form.querySelectorAll(`input[name="${nombre}"]:checked`)].map((i) => i.value);
    const marcas = general ? {} : { resumenes: elegidos('coRes'), paginas: elegidos('coPag') };
    const materia = para.value;
    enviar.disabled = true;
    enviar.textContent = 'Pegando…';
    const r = await C.conCuenta('Para dejar un consejo hace falta una cuenta. Tu texto queda escrito.', () => S.pedir('aconsejar', { json: { materia, texto: t, ...marcas }, cuenta: true }));
    enviar.disabled = false;
    enviar.textContent = 'Pegar en el tablero';
    if (r.cancelado) return;
    if (r.ok) {
      form.reset();
      para.value = materia;
      topes();
      refrescar(materia);
      recien = quieto() ? '' : r.datos?.id || '';
      escribir.close();
      // The board moves to where the new post-it is, unless it is already showing it.
      if (filtro !== TODAS && filtro !== materia) ponerFiltro(materia, { cargarYa: false });
      await cargar();
      decir(salida, 'Pegado. Gracias por dejarlo.');
      salida.focus();
      return;
    }
    if (r.error === 'texto') {
      marcarError(MENSAJES.texto);
      texto.focus();
      return;
    }
    decir(salidaForm, S.mensaje(r, { ...MENSAJES, 'ya-aconsejaste': general ? YA_GENERAL : YA_MATERIA }), true);
    salidaForm.focus();
  });

  // The filter lives in the address too, so a link to one subject's advice keeps working.
  const ponerFiltro = (v, { cargarYa = true } = {}) => {
    filtro = v === GENERAL || esMateria(v) ? v : TODAS;
    chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.coFiltro === filtro)));
    fMateria.value = filtro === TODAS || filtro === GENERAL ? '' : filtro;
    fMateria.classList.toggle('co-elegida', Boolean(fMateria.value));
    history.replaceState(null, '', `${location.pathname}${filtro === TODAS ? '' : `?materia=${encodeURIComponent(filtro)}`}`);
    decir(salida, '');
    if (cargarYa) cargar();
  };
  chips.forEach((b) => b.addEventListener('click', () => ponerFiltro(b.dataset.coFiltro)));
  fMateria.addEventListener('change', () => ponerFiltro(fMateria.value || TODAS));
  // Another account: an open note may say «yours» for the wrong one, so it closes before the board is painted again.
  window.addEventListener('utn:sesion', () => {
    abierto = null;
    if (nota.open) nota.close();
    cargar();
  });

  // The board's place is taken now, before the list of subjects and the advice come.
  ponerEsqueleto();
  lista.setAttribute('aria-busy', 'true');
  fetch('_/materias.json', { credentials: 'omit' })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((datos) => {
      materias = Array.isArray(datos) ? datos : [];
      ponerFiltro(new URLSearchParams(location.search).get('materia') || TODAS);
    });
})();
