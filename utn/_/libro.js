// El Santo Libro: the guest book for the 10,000 visits. Anyone writes a message, without an account, and it is engraved
// under the last one, or at the top of the next page when it does not fit. This file loads every message, puts them on
// pages (libro-hoja.js measures them with their letters), shows them as a 3D book that fills the window (libro3d.js),
// with the list as a layer over it, and runs the writing panel that the pen on the table opens. Without WebGL the list
// takes the window. What a person wrote reaches the page only through textContent and canvas text: never as HTML.
(() => {
  const S = window.UTN_SERVICIO;
  const H = window.UTN_LIBRO_HOJA;
  const $ = (id) => document.getElementById(id);
  const raiz = $('slLibro');
  if (!raiz || !H) return;
  const AQUI = document.currentScript?.src || new URL('_/libro.js', location.href).href;
  // Whoever is here already found the book: the one-time popup of menu.js does not show.
  try {
    localStorage.setItem('utn-libro-aviso', '1');
  } catch {
    /* Without storage the popup may show once more. */
  }

  // The service gives up to 200 messages at a time.
  const LOTE = 200;
  const POR_PAGINA = 10;
  const BORRADOR = 'utn:libro:borrador';

  const aviso = $('slAviso');
  const avisoTexto = $('slAvisoTexto');
  const reintentar = $('slReintentar');
  const escribirB = $('slEscribir');
  const cambiarVista = $('slVista');
  const textoCerrar = $('slTextoCerrar');
  const escena = $('slEscena');
  const nav = $('slNav');
  const anterior = $('slAnterior');
  const siguiente = $('slSiguiente');
  const pliegoT = $('slPliego');
  const leyendo = $('slLeyendo');
  const textoV = $('slTextoVista');
  const lista = $('slLista');
  const textoAnt = $('slTextoAnt');
  const textoSig = $('slTextoSig');
  const textoRango = $('slTextoRango');
  const hecho = $('slHecho');

  const el = (tag, clase, t) => {
    const x = document.createElement(tag);
    if (clase) x.className = clase;
    if (t !== undefined) x.textContent = t;
    return x;
  };
  const guardar = (k, v) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    } catch {
      /* Without storage the draft lives only while the page is open. */
    }
  };
  const leer = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-quieto');

  // ---------------------------------------------------------------------------------------------------------------
  // Letters. The faces are declared in libro.css and load the first time a page needs them. A page waits a little for
  // its letter and never forever: without it, the canvas draws with the fallback.
  const letrasListas = new Set();
  const cargandoLetras = new Map();
  const letra = (id) => {
    if (letrasListas.has(id)) return Promise.resolve();
    if (!cargandoLetras.has(id)) {
      const fam = H.TIPOGRAFIAS[id].familia.split(',')[0];
      const caras = ['400', '700', 'italic 400', 'italic 700'].map((c) => document.fonts.load(`${c} 40px ${fam}`, 'Aá'));
      cargandoLetras.set(
        id,
        Promise.race([Promise.all(caras), new Promise((r) => setTimeout(r, 4000))])
          .catch(() => {})
          .then(() => letrasListas.add(id)),
      );
    }
    return cargandoLetras.get(id);
  };
  const DEL_SITIO = ['800 168px "Bricolage Grotesque"', '400 30px "Source Serif 4"'];
  const letrasDelSitio = () => Promise.race([Promise.all(DEL_SITIO.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

  // ---------------------------------------------------------------------------------------------------------------
  // Messages: all of them, in order, and their pages. The layout is measured on a canvas in the page's own units, with the
  // letters loaded, so the pages come out the same on any screen.
  const libro = { total: 0, mensajes: [], estado: 'cargando', pag: { paginas: [], de: [] }, borr: null };
  const avisar = new Set();
  const cambio = () => avisar.forEach((f) => f());
  // Resolves the first time the messages arrive (or fail to).
  let alListo;
  const listos = new Promise((r) => {
    alListo = r;
  });
  const medidor = document.createElement('canvas').getContext('2d');
  let letraMedidor = '';
  const medir = (t, f) => {
    if (f !== letraMedidor) {
      medidor.font = f;
      letraMedidor = f;
    }
    return medidor.measureText(t).width;
  };
  const hechos = new Map();
  const bloqueDe = (m, i) => {
    const k = `${i}|${m.id}`;
    if (!hechos.has(k)) hechos.set(k, Object.assign(H.bloque(m, medir), { clave: k }));
    return hechos.get(k);
  };
  // The draft, where it would land: under the last message or on the next page.
  const ponerBorrador = () => {
    const m = fuente.borrador();
    if (!m) {
      libro.borr = null;
      return;
    }
    const b = Object.assign(H.bloque(m, medir, { hoy: true }), { clave: JSON.stringify([m.tipografia, m.firma, m.contenido]) });
    const l = H.lugar(libro.pag.paginas, b);
    libro.borr = { pagina: l.pagina, y: l.y, b };
  };
  const repaginar = () => {
    libro.pag = H.paginar(libro.mensajes.map(bloqueDe));
    ponerBorrador();
  };
  const traer = async (desde, hasta = Infinity) => {
    const r = await S.pedir('libro', { datos: { desde: String(desde), n: String(Math.min(LOTE, hasta - desde)) } });
    if (!r.ok || !Array.isArray(r.datos?.mensajes)) return { r, mensajes: null };
    return { r, mensajes: r.datos.mensajes.map(H.mensaje).filter(Boolean) };
  };
  // Every message, 200 at a time (three requests at once after the first), and their letters.
  const cargar = async () => {
    const primero = await traer(0);
    if (!primero.mensajes) return primero.r;
    const total = Math.max(0, Number.isInteger(primero.r.datos.total) ? primero.r.datos.total : primero.mensajes.length);
    const lotes = [primero.mensajes];
    const desdes = [];
    for (let d = LOTE; d < total; d += LOTE) desdes.push(d);
    let siguiente = 0;
    let falla = null;
    const trabajar = async () => {
      while (siguiente < desdes.length && !falla) {
        const k = siguiente++;
        const x = await traer(desdes[k], total);
        if (!x.mensajes) falla = x.r;
        else lotes[k + 1] = x.mensajes;
      }
    };
    await Promise.all([trabajar(), trabajar(), trabajar()]);
    if (falla) return falla;
    const todos = lotes.flat().slice(0, total);
    await Promise.all([...new Set(todos.map((m) => m.tipografia))].map(letra));
    libro.mensajes = todos;
    libro.total = todos.length;
    repaginar();
    return { ok: true };
  };
  const fuente = {
    total: () => libro.total,
    // Pages with messages, and the one of the draft while writing.
    escritas: () => libro.pag.paginas.length,
    lugarBorrador: () => (libro.borr ? libro.borr.pagina : Math.max(1, libro.pag.paginas.length)),
    paginas: () => Math.max(libro.pag.paginas.length, escribiendo ? fuente.lugarBorrador() : 0),
    lugar: (i) => libro.pag.de[i] || 1,
    // What page n (from 1) has: { entradas: [{ i, y, b }], clave }, or null when it is blank.
    pagina: (n) => {
      const entradas = [...(libro.pag.paginas[n - 1] || [])];
      if (libro.borr?.pagina === n) entradas.push({ i: 'borrador', y: libro.borr.y, b: libro.borr.b });
      return entradas.length ? { entradas, clave: entradas.map((e) => `${e.y}:${e.b.clave}`).join('|') } : null;
    },
    borrador: () => null,
    abierto: () => libro.estado === 'listo',
  };

  const mostrarAviso = (texto, conReintento = false) => {
    avisoTexto.textContent = texto;
    reintentar.hidden = !conReintento;
    aviso.hidden = !texto;
  };

  // ---------------------------------------------------------------------------------------------------------------
  // The text view: the messages with their format, ten per page, the newest page first.
  // null follows the last page, so a new message shows up where it lands.
  let paginaTexto = null;
  const formatear = (m) => {
    const p = el('p', 'sl-msj-texto');
    for (const x of m.contenido) {
      let nodo = document.createTextNode(x.t);
      if (x.i) {
        const e = el('em');
        e.append(nodo);
        nodo = e;
      }
      if (x.b) {
        const e = el('strong');
        e.append(nodo);
        nodo = e;
      }
      if (x.r) {
        const e = el('mark');
        e.dataset.r = x.r;
        e.append(nodo);
        nodo = e;
      }
      p.append(nodo);
    }
    return p;
  };
  const articulo = (m, i) => {
    const a = el('article', 'sl-msj');
    a.dataset.tipografia = m.tipografia;
    if (libro.pag.de[i]) a.append(el('p', 'sl-msj-num', `Página ${libro.pag.de[i]}`));
    a.append(formatear(m));
    const pie = el('p', 'sl-msj-firma');
    pie.append(el('span', 'sl-msj-quien', m.firma || 'Anónimo'));
    const f = H.fecha(m.creado);
    if (f) pie.append(el('span', 'sl-msj-cuando', f));
    a.append(pie);
    return a;
  };
  const paginasTexto = () => Math.max(1, Math.ceil(libro.total / POR_PAGINA));
  const pintarTexto = () => {
    if (textoV.hidden) return;
    const ultima = paginasTexto() - 1;
    const actual = paginaTexto === null ? ultima : Math.min(paginaTexto, ultima);
    const desde = actual * POR_PAGINA;
    const hasta = Math.min(libro.total, desde + POR_PAGINA);
    lista.replaceChildren();
    lista.removeAttribute('aria-busy');
    if (libro.estado === 'cargando') {
      lista.setAttribute('aria-busy', 'true');
      for (let k = 0; k < 3; k++) {
        const li = el('li', 'sl-msj-esq');
        li.setAttribute('aria-hidden', 'true');
        ['90%', '70%', '40%'].forEach((w) => {
          const x = el('span', 'esq esq-bloque', ' ');
          x.style.setProperty('--ancho', w);
          x.style.setProperty('--alto', '1em');
          li.append(x);
        });
        lista.append(li);
      }
    } else if (!libro.total) lista.append(el('li', 'sl-vacio', libro.estado === 'listo' ? 'Todavía no hay mensajes.' : ''));
    for (let i = desde; i < hasta; i++) {
      const li = el('li');
      li.append(articulo(libro.mensajes[i], i));
      lista.append(li);
    }
    textoRango.textContent = libro.total ? `Mensajes ${desde + 1} a ${hasta} de ${libro.total}` : '';
    textoAnt.disabled = actual <= 0;
    textoSig.disabled = actual >= ultima;
    textoAnt.parentElement.hidden = libro.total <= POR_PAGINA;
  };
  const paginaActual = () => (paginaTexto === null ? paginasTexto() - 1 : paginaTexto);
  textoAnt.addEventListener('click', () => {
    paginaTexto = Math.max(0, paginaActual() - 1);
    pintarTexto();
    lista.focus();
  });
  textoSig.addEventListener('click', () => {
    paginaTexto = paginaActual() + 1 >= paginasTexto() - 1 ? null : paginaActual() + 1;
    pintarTexto();
    lista.focus();
  });

  // ---------------------------------------------------------------------------------------------------------------
  // The 3D book.
  const conWebgl = (() => {
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  })();
  // The book fills the window. The text view is a layer over it, or the whole window without 3D.
  let hay3d = conWebgl;
  let vista = hay3d ? 'libro' : 'texto';
  let tresD = null;
  let armando = null;

  const textoPliego = (s) => {
    if (s <= 0) return 'Tapa';
    if (s === 1) return 'Página 1';
    return `Páginas ${2 * s - 2} y ${2 * s - 1}`;
  };
  // What the open pages say, for screen readers, next to the drawing.
  const leerPliego = (s, lado) => {
    leyendo.replaceChildren();
    const paginas = s <= 0 ? [] : lado === 'izq' ? [2 * s - 2] : lado === 'der' ? [2 * s - 1] : [2 * s - 2, 2 * s - 1];
    for (const n of paginas) for (const e of libro.pag.paginas[n - 1] || []) leyendo.append(articulo(libro.mensajes[e.i], e.i));
  };
  let ultimoPase = null;
  const alPasar = (x) => {
    ultimoPase = x;
    const { pliego, lado, antes, despues } = x;
    // On a phone the book shows one page at a time.
    pliegoT.textContent = lado ? (pliego <= 0 ? 'Tapa' : `Página ${lado === 'izq' ? 2 * pliego - 2 : 2 * pliego - 1}`) : textoPliego(pliego);
    anterior.disabled = !antes;
    siguiente.disabled = !despues;
    leerPliego(pliego, lado);
  };

  const armar3d = () => {
    if (armando) return armando;
    const esq = el('span', 'esq esq-bloque sl-esq', ' ');
    escena.append(esq);
    escena.setAttribute('aria-busy', 'true');
    armando = Promise.all([letrasDelSitio(), import(new URL('libro3d.js', AQUI).href)])
      .then(([, m]) => m.armar(escena, fuente, alPasar, { alBirome: () => tomarBirome() }))
      .then((api) => {
        tresD = api;
        avisar.add(() => api.refrescar());
        // The skeleton stays until the pages are in, so the book does not jump under the eyes.
        return listos.then(() => {
          escena.removeAttribute('aria-busy');
          setTimeout(() => esq.remove(), 400);
          api.anunciar();
          return api;
        });
      })
      .catch((e) => {
        // Without the drawing the page still works, as text. The reason stays in the console for whoever looks.
        console.error('El Santo Libro 3D:', e);
        esq.remove();
        escena.removeAttribute('aria-busy');
        hay3d = false;
        ponerVista('texto');
        return null;
      });
    return armando;
  };

  const ponerVista = (v) => {
    vista = hay3d ? v : 'texto';
    const texto = vista === 'texto';
    raiz.dataset.vista = vista;
    raiz.toggleAttribute('data-sin3d', !hay3d);
    escena.hidden = !hay3d;
    nav.hidden = !hay3d || texto;
    textoV.hidden = !texto;
    textoCerrar.hidden = !hay3d;
    cambiarVista.hidden = !hay3d;
    cambiarVista.setAttribute('aria-expanded', String(texto && hay3d));
    if (hay3d) armar3d();
    if (texto) pintarTexto();
    actualizarPrevia();
  };
  const cerrarTexto = () => {
    ponerVista('libro');
    cambiarVista.focus();
  };
  cambiarVista.addEventListener('click', () => {
    if (vista === 'texto') return cerrarTexto();
    if (escribiendo) cerrar(false);
    ponerVista('texto');
    lista.focus();
  });
  textoCerrar.addEventListener('click', cerrarTexto);
  anterior.addEventListener('click', () => tresD?.anterior());
  siguiente.addEventListener('click', () => tresD?.siguiente());
  escena.addEventListener('keydown', (e) => {
    if (!tresD) return;
    const accion = { ArrowLeft: () => tresD.anterior(), ArrowRight: () => tresD.siguiente(), PageUp: () => tresD.anterior(), PageDown: () => tresD.siguiente(), Home: () => tresD.ir(tresD.pliego === 0 ? 0 : 1), Enter: () => tresD.pliego === 0 && tresD.abrir(), ' ': () => tresD.pliego === 0 && tresD.abrir(), End: () => tresD.ir(tresD.hasta()) }[e.key];
    if (!accion || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    accion();
  });
  avisar.add(() => {
    if (!textoV.hidden) pintarTexto();
    if (ultimoPase) leerPliego(ultimoPase.pliego, ultimoPase.lado);
  });

  // ---------------------------------------------------------------------------------------------------------------
  // The editor. One string and one look per character; the field is redrawn from them after every change, so whatever
  // is pasted or dropped arrives as plain text.
  const editor = $('slEditor');
  const campo = $('slCampo');
  const cuenta = $('slCuenta');
  const error = $('slError');
  const firma = $('slFirma');
  const grabarB = $('slGrabar');
  const cerrarB = $('slCerrar');
  const previa = $('slPrevia');
  const botonesFormato = [...editor.querySelectorAll('[data-formato]')];
  const botonesResaltar = [...editor.querySelectorAll('[data-resaltar]')];
  const radios = [...editor.querySelectorAll('input[name="slTipografia"]')];

  const modelo = { texto: '', marcas: [], tipografia: 'manuscrita' };
  let pendiente = null;
  const deshacer = [];
  const rehacer = [];
  let ultimoTipeo = 0;
  let escribiendo = false;
  let enviando = false;

  const tramos = () => H.aTramos(modelo.texto, modelo.marcas);
  const borradorActual = () => ({ id: 'borrador', creado: '', firma: H.firmaLimpia(firma.value), tipografia: modelo.tipografia, contenido: tramos() });
  fuente.borrador = () => (escribiendo && modelo.texto && letrasListas.has(modelo.tipografia) ? H.mensaje(borradorActual()) : null);

  const decir = (t) => {
    error.textContent = t;
    error.hidden = !t;
  };

  const seleccion = () => {
    const s = getSelection();
    if (!s.rangeCount || !campo.contains(s.anchorNode)) return { ini: modelo.texto.length, fin: modelo.texto.length };
    const r = s.getRangeAt(0);
    const hasta = (nodo, off) => {
      const x = document.createRange();
      x.setStart(campo, 0);
      x.setEnd(nodo, off);
      return x.toString().length;
    };
    const a = hasta(r.startContainer, r.startOffset);
    const b = hasta(r.endContainer, r.endOffset);
    return { ini: Math.min(a, b, modelo.texto.length), fin: Math.min(Math.max(a, b), modelo.texto.length) };
  };
  const lugar = (n) => {
    const andar = document.createTreeWalker(campo, NodeFilter.SHOW_TEXT);
    let resto = n;
    let ultimo = null;
    for (let t = andar.nextNode(); t; t = andar.nextNode()) {
      if (resto <= t.data.length) return [t, resto];
      resto -= t.data.length;
      ultimo = t;
    }
    return ultimo ? [ultimo, ultimo.data.length] : [campo, 0];
  };
  const ponerSeleccion = (ini, fin = ini) => {
    if (document.activeElement !== campo) return;
    const r = document.createRange();
    r.setStart(...lugar(ini));
    r.setEnd(...lugar(fin));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  };

  const dibujarCampo = () => {
    const partes = [];
    for (const x of tramos()) {
      const s = el('span', '', x.t);
      if (x.b) s.dataset.b = '1';
      if (x.i) s.dataset.i = '1';
      if (x.r) s.dataset.r = x.r;
      partes.push(s);
    }
    // A last line break shows its empty line only with something after it.
    if (!modelo.texto || modelo.texto.endsWith('\n')) {
      const fin = document.createElement('br');
      fin.dataset.fin = '1';
      partes.push(fin);
    }
    campo.replaceChildren(...partes);
    campo.dataset.vacio = modelo.texto ? '' : '1';
  };

  const estiloEn = (ini, fin) => {
    if (ini === fin) return pendiente || modelo.marcas[ini - 1] || modelo.marcas[ini] || {};
    const sel = modelo.marcas.slice(ini, fin).filter((_, k) => modelo.texto[ini + k] !== '\n');
    if (!sel.length) return {};
    return { b: sel.every((m) => m.b), i: sel.every((m) => m.i), r: sel.every((m) => m.r && m.r === sel[0].r) ? sel[0].r : '' };
  };
  const pintarBotones = () => {
    const { ini, fin } = seleccion();
    const e = estiloEn(ini, fin);
    botonesFormato.forEach((b) => b.setAttribute('aria-pressed', String(Boolean(e[b.dataset.formato]))));
    botonesResaltar.forEach((b) => b.setAttribute('aria-pressed', String((e.r || '') === b.dataset.resaltar && Boolean(b.dataset.resaltar))));
  };

  const contador = () => {
    const c = H.contar(tramos());
    cuenta.textContent = `${c.caracteres} de ${H.LIMITE.caracteres}`;
    cuenta.dataset.lleno = c.caracteres >= H.LIMITE.caracteres ? '1' : '';
    grabarB.disabled = enviando || H.problema(tramos()) !== '' || libro.estado !== 'listo';
  };

  // A flat page: the one where the message goes, with the messages already on it.
  const caraPlana = (n, anima = -1) => ({ tipo: 'pagina', lado: n % 2 ? 'der' : 'izq', numero: n, entradas: fuente.pagina(n)?.entradas || [], anima });
  let cuadroPrevia = 0;
  const pintarPrevia = () => {
    cuadroPrevia = 0;
    if (previa.hidden) return;
    const g = previa.getContext('2d');
    H.pintar(g, H.preparar(g, caraPlana(fuente.lugarBorrador())));
  };
  function actualizarPrevia() {
    // The 3D page shows the draft beside the panel. Without it, a flat page under the field does.
    previa.hidden = !escribiendo || (vista === 'libro' && Boolean(tresD));
    if (!cuadroPrevia) cuadroPrevia = requestAnimationFrame(pintarPrevia);
  }

  const guardarBorrador = () => {
    if (!modelo.texto && !firma.value) guardar(BORRADOR, null);
    else guardar(BORRADOR, { tramos: tramos(), tipografia: modelo.tipografia, firma: firma.value });
    escribirB.textContent = modelo.texto ? 'Seguir escribiendo' : 'Escribir en el libro';
  };

  const cambiado = () => {
    contador();
    pintarBotones();
    guardarBorrador();
    ponerBorrador();
    actualizarPrevia();
    tresD?.refrescar();
  };

  const foto = () => ({ texto: modelo.texto, marcas: modelo.marcas.slice(), ...seleccion() });
  const volverA = (f) => {
    modelo.texto = f.texto;
    modelo.marcas = f.marcas;
    dibujarCampo();
    ponerSeleccion(f.ini, f.fin);
    cambiado();
  };
  const recordar = (tipeo = false) => {
    const ahora = Date.now();
    if (!(tipeo && ahora - ultimoTipeo < 900)) deshacer.push(foto());
    if (deshacer.length > 100) deshacer.shift();
    rehacer.length = 0;
    ultimoTipeo = tipeo ? ahora : 0;
  };

  // Replaces [ini, fin) with `t`, cut to what still fits: 600 characters and 12 line breaks.
  const reemplazar = (ini, fin, t, marca, tipeo = false) => {
    let nuevo = H.limpiar(t);
    const resto = modelo.texto.slice(0, ini) + modelo.texto.slice(fin);
    const lugarLetras = H.LIMITE.caracteres - H.largo(resto);
    const lugarSaltos = H.LIMITE.saltos - (resto.match(/\n/g) || []).length;
    let saltos = 0;
    let cortado = '';
    nuevo = [...nuevo].map((c) => (c === '\n' && ++saltos > lugarSaltos ? ' ' : c)).join('');
    if (saltos > lugarSaltos) cortado = 'saltos';
    const letras = [...nuevo];
    if (letras.length > lugarLetras) {
      nuevo = letras.slice(0, Math.max(0, lugarLetras)).join('');
      cortado = 'largo';
    }
    if (!nuevo && ini === fin) {
      decir(cortado === 'saltos' ? 'No entran más saltos de línea.' : 'Llegaste a los 600 caracteres.');
      return;
    }
    recordar(tipeo);
    const e = marca || estiloEn(ini, ini);
    const limpio = { ...(e.b ? { b: true } : {}), ...(e.i ? { i: true } : {}), ...(e.r ? { r: e.r } : {}) };
    modelo.texto = resto.slice(0, ini) + nuevo + resto.slice(ini);
    modelo.marcas = [...modelo.marcas.slice(0, ini), ...Array.from({ length: nuevo.length }, () => limpio), ...modelo.marcas.slice(fin)];
    pendiente = null;
    dibujarCampo();
    ponerSeleccion(ini + nuevo.length);
    decir(cortado === 'largo' ? 'Llegaste a los 600 caracteres.' : cortado === 'saltos' ? 'No entran más saltos de línea.' : '');
    cambiado();
  };

  const formato = (k, valor) => {
    const { ini, fin } = seleccion();
    const actual = estiloEn(ini, fin);
    const poner = k === 'r' ? (actual.r === valor ? '' : valor) : !actual[k];
    if (ini === fin) {
      pendiente = { ...actual, [k]: poner };
      pintarBotones();
      campo.focus();
      return;
    }
    const antes = foto();
    recordar();
    modelo.marcas = modelo.marcas.map((m, n) => {
      if (n < ini || n >= fin) return m;
      const c = { ...m };
      if (poner) c[k] = poner;
      else delete c[k];
      return c;
    });
    if (tramos().length > H.LIMITE.tramos) {
      deshacer.pop();
      modelo.marcas = antes.marcas;
      decir('Hay demasiados cambios de formato en este mensaje.');
      return;
    }
    dibujarCampo();
    campo.focus();
    ponerSeleccion(ini, fin);
    decir('');
    cambiado();
  };

  // After the keyboard's own composition (accents on some phones, Asian input), the field is read back as it is.
  const leerCampo = () => {
    const { ini, fin } = seleccion();
    let t = '';
    const marcas = [];
    const andar = (nodo, e) => {
      for (const n of nodo.childNodes) {
        if (n.nodeType === 3) {
          t += n.data;
          for (let k = 0; k < n.data.length; k++) marcas.push(e);
        } else if (n.nodeName === 'BR') {
          if (!n.dataset.fin) {
            t += '\n';
            marcas.push(e);
          }
        } else if (n.nodeType === 1) {
          if (/^(DIV|P)$/.test(n.nodeName) && t && !t.endsWith('\n')) {
            t += '\n';
            marcas.push(e);
          }
          const d = n.dataset || {};
          andar(n, { ...e, ...(d.b ? { b: true } : {}), ...(d.i ? { i: true } : {}), ...(d.r ? { r: d.r } : {}) });
        }
      }
    };
    andar(campo, {});
    const limpio = H.deTramos(H.aTramos(t, marcas));
    const letras = [...limpio.texto];
    if (letras.length > H.LIMITE.caracteres) {
      const corte = letras.slice(0, H.LIMITE.caracteres).join('').length;
      limpio.texto = limpio.texto.slice(0, corte);
      limpio.marcas = limpio.marcas.slice(0, corte);
    }
    modelo.texto = limpio.texto;
    modelo.marcas = limpio.marcas;
    dibujarCampo();
    ponerSeleccion(Math.min(ini, modelo.texto.length), Math.min(fin, modelo.texto.length));
    cambiado();
  };

  const borrar = (e) => {
    let { ini, fin } = seleccion();
    const r = e.getTargetRanges?.()[0];
    if (r) {
      const hasta = (nodo, off) => {
        const x = document.createRange();
        x.setStart(campo, 0);
        x.setEnd(nodo, off);
        return x.toString().length;
      };
      ini = hasta(r.startContainer, r.startOffset);
      fin = hasta(r.endContainer, r.endOffset);
    } else if (ini === fin) {
      if (/Backward/.test(e.inputType) && ini > 0) ini -= /[\udc00-\udfff]/.test(modelo.texto[ini - 1]) ? 2 : 1;
      else if (/Forward/.test(e.inputType) && fin < modelo.texto.length) fin += /[\ud800-\udbff]/.test(modelo.texto[fin]) ? 2 : 1;
    }
    if (ini === fin) return;
    recordar();
    modelo.texto = modelo.texto.slice(0, ini) + modelo.texto.slice(fin);
    modelo.marcas = [...modelo.marcas.slice(0, ini), ...modelo.marcas.slice(fin)];
    dibujarCampo();
    ponerSeleccion(ini);
    decir('');
    cambiado();
  };

  campo.addEventListener('beforeinput', (e) => {
    const tipo = e.inputType;
    if (/Composition/.test(tipo)) return;
    e.preventDefault();
    const { ini, fin } = seleccion();
    if (tipo === 'insertText' || tipo === 'insertReplacementText') reemplazar(ini, fin, e.data ?? e.dataTransfer?.getData('text/plain') ?? '', null, tipo === 'insertText');
    else if (tipo === 'insertParagraph' || tipo === 'insertLineBreak') reemplazar(ini, fin, '\n');
    else if (tipo.startsWith('delete')) borrar(e);
    else if (tipo === 'historyUndo') deshacerUno();
    else if (tipo === 'historyRedo') rehacerUno();
    else if (tipo === 'formatBold') formato('b');
    else if (tipo === 'formatItalic') formato('i');
    // Pasting and dropping go through their own events, as plain text. Any other format is left out.
  });
  campo.addEventListener('compositionend', () => setTimeout(leerCampo, 0));
  campo.addEventListener('input', (e) => {
    if (!e.isComposing) leerCampo();
  });
  campo.addEventListener('paste', (e) => {
    e.preventDefault();
    const { ini, fin } = seleccion();
    reemplazar(ini, fin, e.clipboardData?.getData('text/plain') || '');
  });
  campo.addEventListener('drop', (e) => {
    e.preventDefault();
    const { ini, fin } = seleccion();
    reemplazar(ini, fin, e.dataTransfer?.getData('text/plain') || '');
  });
  const copiar = (e, cortar) => {
    const { ini, fin } = seleccion();
    if (ini === fin) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', modelo.texto.slice(ini, fin));
    if (cortar) reemplazar(ini, fin, '');
  };
  campo.addEventListener('copy', (e) => copiar(e, false));
  campo.addEventListener('cut', (e) => copiar(e, true));
  function deshacerUno() {
    const f = deshacer.pop();
    if (!f) return;
    rehacer.push(foto());
    volverA(f);
  }
  function rehacerUno() {
    const f = rehacer.pop();
    if (!f) return;
    deshacer.push(foto());
    volverA(f);
  }
  campo.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    const hacer = { b: () => formato('b'), i: () => formato('i'), z: () => (e.shiftKey ? rehacerUno() : deshacerUno()), y: () => rehacerUno() }[k];
    if (!hacer) return;
    e.preventDefault();
    hacer();
  });
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === campo) {
      pendiente = pendiente && seleccion().ini === seleccion().fin ? pendiente : null;
      pintarBotones();
    }
  });
  botonesFormato.forEach((b) => {
    // The field keeps its selection: the press does not take the focus away from it.
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => formato(b.dataset.formato));
  });
  botonesResaltar.forEach((b) => {
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => formato('r', b.dataset.resaltar));
  });
  const ponerTipografia = (id) => {
    modelo.tipografia = Object.hasOwn(H.TIPOGRAFIAS, id) ? id : 'manuscrita';
    campo.dataset.tipografia = modelo.tipografia;
    radios.forEach((r) => {
      r.checked = r.value === modelo.tipografia;
    });
    letra(modelo.tipografia).then(cambiado);
  };
  radios.forEach((r) => r.addEventListener('change', () => r.checked && ponerTipografia(r.value)));
  firma.maxLength = H.LIMITE.firma;
  firma.addEventListener('input', () => {
    guardarBorrador();
    ponerBorrador();
    actualizarPrevia();
    tresD?.refrescar();
  });

  // The panel floats over the book. The part of the window it covers goes to the 3D book, which frames the draft's
  // page in the rest. It goes out faster than it comes in (libro.css, data-saliendo).
  const enCelular = () => matchMedia('(max-width: 619px)').matches;
  const ponerHueco = () => {
    if (!tresD) return;
    if (!escribiendo) tresD.hueco({});
    else if (enCelular()) tresD.hueco({ abajo: innerHeight - editor.offsetTop });
    else {
      // The panel goes right beside the page, and the page and the panel are centered together in the window.
      editor.style.left = editor.style.right = '';
      tresD.hueco({ der: innerWidth - editor.offsetLeft + 16 });
      const pagina = tresD.anchoEncuadre?.() ?? 0;
      const panel = editor.offsetWidth;
      const juntos = pagina + 32 + panel;
      if (!pagina || juntos > innerWidth - 32) return;
      const desde = (innerWidth - juntos) / 2;
      editor.style.left = `${Math.round(desde + pagina + 32)}px`;
      editor.style.right = 'auto';
      tresD.hueco({ der: innerWidth - 2 * (desde + pagina / 2) });
    }
  };
  addEventListener('resize', () => escribiendo && ponerHueco());
  let saliendo = 0;
  // The pen gives the focus back to the book when the panel closes; the button, to itself.
  let delLibro = false;
  const abrir = (desdeBirome = false) => {
    if (libro.estado !== 'listo') return;
    if (hay3d && vista === 'texto') ponerVista('libro');
    delLibro = desdeBirome && hay3d;
    clearTimeout(saliendo);
    delete editor.dataset.saliendo;
    escribiendo = true;
    editor.hidden = false;
    raiz.dataset.escribiendo = '1';
    escribirB.setAttribute('aria-expanded', 'true');
    hecho.hidden = true;
    dibujarCampo();
    contador();
    ponerBorrador();
    actualizarPrevia();
    tresD?.escribir(true);
    ponerHueco();
    campo.focus({ preventScroll: true });
    ponerSeleccion(modelo.texto.length);
  };
  function tomarBirome() {
    if (escribiendo) campo.focus({ preventScroll: true });
    else abrir(true);
  }
  function cerrar(devolverFoco = true) {
    escribiendo = false;
    escribirB.setAttribute('aria-expanded', 'false');
    delete raiz.dataset.escribiendo;
    decir('');
    ponerBorrador();
    ponerHueco();
    tresD?.escribir(false);
    tresD?.refrescar();
    const sinMovimiento = quieto() || getComputedStyle(editor).transitionDuration.split(',').every((d) => parseFloat(d) === 0);
    if (sinMovimiento) editor.hidden = true;
    else {
      editor.dataset.saliendo = '1';
      saliendo = setTimeout(() => {
        editor.hidden = true;
        delete editor.dataset.saliendo;
      }, 180);
    }
    if (devolverFoco) (delLibro ? escena : escribirB).focus({ preventScroll: true });
  }
  escribirB.addEventListener('click', () => (escribiendo ? campo.focus() : abrir()));
  cerrarB.addEventListener('click', () => cerrar());
  // Escape closes the panel, or the text layer over the book.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (escribiendo && !enviando) {
      e.preventDefault();
      cerrar();
    } else if (hay3d && vista === 'texto') {
      e.preventDefault();
      cerrarTexto();
    }
  });

  // The service only sends codes. The words for each one are here.
  const SIGUE = ' Tu mensaje queda guardado acá.';
  const PROBLEMAS = {
    vacio: 'Escribí algo antes de grabarlo.',
    largo: 'El mensaje pasa los 600 caracteres.',
    caracteres: 'El mensaje pasa los 600 caracteres.',
    saltos: 'El mensaje tiene más de 12 saltos de línea.',
    tramos: 'Hay demasiados cambios de formato en este mensaje.',
  };
  const motivoDe = (r) => {
    if (r.status === 429) return r.motivo === 'dia' ? `El libro ya recibió todos los mensajes de hoy. Mañana podés grabar el tuyo.${SIGUE}` : `Ya dejaste tres mensajes hoy. Mañana podés escribir otro.${SIGUE}`;
    if (r.status === 404) return `El Santo Libro todavía no está abierto.${SIGUE}`;
    if (r.status === 413) return 'El mensaje es demasiado grande. Acortalo y probá de nuevo.';
    if (r.status === 400) {
      if (r.error === 'firma') return 'La firma no se pudo guardar. Probá con otra o dejala vacía.';
      if (r.error === 'contenido' && PROBLEMAS[r.motivo]) return PROBLEMAS[r.motivo];
      return 'El libro no aceptó este mensaje. Recargá la página y probá de nuevo.';
    }
    return S.mensaje(r) + SIGUE;
  };

  // A flat page that engraves the message in its place, when there is no 3D book beside the editor.
  const grabarEnPrevia = (posicion) =>
    new Promise((listo) => {
      previa.hidden = false;
      const g = previa.getContext('2d');
      const n = fuente.lugar(posicion);
      const cara = caraPlana(n);
      const plan = H.preparar(g, { ...cara, anima: cara.entradas.findIndex((e) => e.i === posicion) });
      if (quieto() || plan.anima < 0) {
        H.pintar(g, plan);
        listo();
        return;
      }
      const inicio = performance.now();
      const paso = (ahora) => {
        const t = ahora - inicio;
        H.pintar(g, plan, t >= plan.duracion ? Infinity : t);
        if (t >= plan.duracion) listo();
        else requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });

  // Messages written by others since the book was opened come before the new one.
  const ponerse = async (hasta) => {
    while (libro.mensajes.length < hasta) {
      const x = await traer(libro.mensajes.length, hasta);
      if (!x.mensajes?.length) return;
      await Promise.all([...new Set(x.mensajes.map((m) => m.tipografia))].map(letra));
      libro.mensajes.push(...x.mensajes.slice(0, hasta - libro.mensajes.length));
    }
  };

  grabarB.addEventListener('click', async () => {
    // The service trims the blanks at both ends before saving: the same here, so the page shows what it keeps.
    const contenido = H.recortar(tramos());
    const motivo = H.problema(contenido);
    if (motivo) {
      decir(PROBLEMAS[motivo]);
      return;
    }
    const quien = H.firmaLimpia(firma.value);
    enviando = true;
    grabarB.textContent = 'Grabando…';
    editor.setAttribute('aria-busy', 'true');
    contador();
    decir('');
    const r = await S.pedir('libro', { json: { ...(quien ? { firma: quien } : {}), tipografia: modelo.tipografia, contenido } });
    enviando = false;
    grabarB.textContent = 'Grabar';
    editor.removeAttribute('aria-busy');
    if (!r.ok || !Number.isInteger(r.datos?.posicion)) {
      decir(motivoDe(r));
      contador();
      return;
    }
    const m = H.mensaje({ id: r.datos.id, creado: new Date().toISOString(), firma: quien, tipografia: modelo.tipografia, contenido });
    // The draft is gone: it is in the book now.
    modelo.texto = '';
    modelo.marcas = [];
    deshacer.length = 0;
    rehacer.length = 0;
    firma.value = '';
    guardar(BORRADOR, null);
    escribirB.textContent = 'Escribir en el libro';
    await ponerse(r.datos.posicion);
    const posicion = libro.mensajes.length;
    libro.mensajes.push(m);
    libro.total = libro.mensajes.length;
    repaginar();
    const conLibro = vista === 'libro' && tresD;
    if (conLibro) {
      cerrar(false);
      escena.focus({ preventScroll: true });
      await tresD.grabar(posicion);
    } else {
      grabarB.disabled = true;
      cerrarB.disabled = true;
      await grabarEnPrevia(posicion);
      cerrarB.disabled = false;
      cerrar(false);
      paginaTexto = null;
    }
    cambio();
    avisarHecho(`Tu mensaje quedó en la página ${fuente.lugar(posicion)}.`, !conLibro);
  });
  // A note over the book for a while, without moving anything.
  let hechoVa = 0;
  function avisarHecho(t, enfocar) {
    clearTimeout(hechoVa);
    hecho.hidden = false;
    hecho.textContent = t;
    if (enfocar) hecho.focus({ preventScroll: true });
    hechoVa = setTimeout(() => {
      if (document.activeElement !== hecho) hecho.hidden = true;
    }, 7000);
  }
  hecho.addEventListener('blur', () => {
    clearTimeout(hechoVa);
    hechoVa = setTimeout(() => (hecho.hidden = true), 2500);
  });

  // ---------------------------------------------------------------------------------------------------------------
  // Start: every message, then the book opens on the last written page.
  const recuperar = () => {
    try {
      const b = JSON.parse(leer(BORRADOR));
      if (!b) return;
      const d = H.deTramos(b.tramos);
      const letras = [...d.texto];
      if (letras.length > H.LIMITE.caracteres) return;
      modelo.texto = d.texto;
      modelo.marcas = d.marcas;
      firma.value = H.firmaLimpia(b.firma || '');
      ponerTipografia(b.tipografia);
    } catch {
      /* An unreadable draft is left behind. */
    }
  };

  const empezar = async () => {
    mostrarAviso('');
    libro.estado = 'cargando';
    escribirB.disabled = true;
    pintarTexto();
    if (!S?.hay) libro.estado = 'sin';
    else {
      const r = await cargar();
      libro.estado = r?.ok ? 'listo' : r?.status === 404 ? 'sin' : 'error';
    }
    if (libro.estado === 'sin') mostrarAviso('El Santo Libro todavía no está abierto.');
    if (libro.estado === 'error') mostrarAviso('No se pudo abrir el libro. Revisá tu conexión y probá de nuevo.', true);
    escribirB.disabled = libro.estado !== 'listo';
    contador();
    cambio();
    tresD?.alFinal();
    alListo();
  };
  reintentar.addEventListener('click', () => empezar());

  ponerTipografia('manuscrita');
  recuperar();
  guardarBorrador();
  dibujarCampo();
  ponerVista(vista);
  empezar();

  // For the tests: what the editor would send, the pages, and the 3D book once it is up.
  window.UTN_LIBRO = {
    tramos,
    modelo,
    paginas: () => ({ de: libro.pag.de.slice(), entradas: libro.pag.paginas.map((p) => p.map((e) => ({ i: e.i, y: e.y, alto: e.b.alto }))) }),
    get tresD() {
      return tresD;
    },
    armando: () => armando,
  };
})();
