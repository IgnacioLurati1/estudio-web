// Consultron in El Santo Resumen: questions about the summary that is open, answered by Gemini (Google's free plan)
// through the function of Super CVG in this same service (supercvg-consultron), which falls back to Groq and counts 15
// questions a day per browser. What goes is the question, the last few turns and the parts of the summary that answer
// it, picked here: never the whole site, never anything of the account. Nothing is kept here but the number of this
// browser (made at random) and how many questions are left today.
//
// Where: on the study pages of each subject (a round button with reading aloud and the bookmarks), where it answers
// with that page and the topics of the rest of the subject; and in the bank, beside a PDF or an HTML open in its reader
// (banco.js calls window.UTN_CONSULTRON.abrir), where it answers with that summary alone. Everything from the model or a
// summary goes in through textContent.
(() => {
  const S = window.UTN_SERVICIO;
  if (!S?.hay || !S.consultron) return;
  const AQUI = document.currentScript?.src || new URL('_/consultron.js', location.href).href;
  if (!document.querySelector('link[href*="consultron.css"]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = new URL('consultron.css', AQUI).href;
    document.head.append(l);
  }

  const CLAVE = 'utn-consultron';
  const POR_DIA = 15;
  const ESPERA_MS = 45000;
  // What of the summary goes with each question, in characters: the function takes 24 000 per message.
  const TOPE_FRAGMENTOS = 16000;
  const TROZO = 1400;
  // Turns of the talk that go with a new question (each one is a question and its answer).
  const VUELTAS = 3;

  const el = (tag, clase, texto) => {
    const x = document.createElement(tag);
    if (clase) x.className = clase;
    if (texto !== undefined) x.textContent = texto;
    return x;
  };
  const SVG = 'http://www.w3.org/2000/svg';
  const trazo = (d) => {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    s.append(p);
    return s;
  };
  const GLOBO = 'M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17h-1A1.5 1.5 0 0 1 3 15.5V7a1.5 1.5 0 0 1 1.5-1.5zM8.5 11.3h.01M12 11.3h.01M15.5 11.3h.01';
  const CRUZ = 'M7 7l10 10M17 7L7 17';

  // ----- This browser: its random number and the questions left on Google's day (California, when the 15 restart).
  const diaDeGoogle = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const leerEstado = () => {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE));
      return v && typeof v === 'object' ? v : {};
    } catch {
      return {};
    }
  };
  const guardarEstado = (cambio) => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify({ ...leerEstado(), ...cambio }));
    } catch {
      /* Without storage, the number lasts while the page is open. */
    }
  };
  let numeroSuelto = null;
  const dispositivo = () => {
    const d = leerEstado().dispositivo;
    if (typeof d === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d)) return d;
    numeroSuelto ||= crypto.randomUUID();
    guardarEstado({ dispositivo: numeroSuelto });
    return numeroSuelto;
  };
  const quedanHoy = () => {
    const e = leerEstado();
    return e.dia === diaDeGoogle() && Number.isInteger(e.quedan) ? e.quedan : null;
  };

  // ----- Text. A summary is cut in pieces of about TROZO letters, at the end of a paragraph or a line when it can.
  const plano = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const VACIAS = new Set('que con los las del por para una uno unos unas como cual cuales cuando donde esta este esto estos estas eso esos esas ese esa son ser fue sus mas pero sin sobre entre desde hasta hay muy tambien todo toda todos todas otro otra otros otras porque explicame explica explicar decime dame hace haceme cuanto cuanta cuantos cuantas the and que'.split(' '));
  const palabras = (s) => [...new Set(plano(s).match(/[a-z0-9ñ]{3,}/g) || [])].filter((p) => !VACIAS.has(p)).map((p) => (p.length > 6 ? p.slice(0, 6) : p));
  const cortar = (texto, max = TROZO) => {
    const t = texto.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (t.length <= max) return t ? [t] : [];
    const partes = [];
    let resto = t;
    while (resto.length > max) {
      const corte = Math.max(resto.lastIndexOf('\n', max), resto.lastIndexOf('. ', max) + 1);
      const en = corte > max * 0.5 ? corte : max;
      partes.push(resto.slice(0, en).trim());
      resto = resto.slice(en).trim();
    }
    if (resto) partes.push(resto);
    return partes;
  };

  // The text of an element as it reads: blocks on their own line, formulas by what they say (their TeX), and nothing
  // of the page's own controls.
  const FUERA = new Set(['SCRIPT', 'STYLE', 'BUTTON', 'NAV', 'svg', 'TEMPLATE', 'SELECT', 'INPUT', 'TEXTAREA', 'NOSCRIPT']);
  const BLOQUE = /^(P|DIV|LI|UL|OL|TR|TABLE|SECTION|ARTICLE|BLOCKQUOTE|PRE|FIGURE|FIGCAPTION|DT|DD|DL|H[1-6]|HEADER|FOOTER|ASIDE|DETAILS|SUMMARY|BR|HR)$/;
  const textoDe = (nodo) => {
    let out = '';
    const ir = (n) => {
      if (n.nodeType === 3) {
        out += n.data;
        return;
      }
      if (n.nodeType !== 1 || FUERA.has(n.nodeName) || n.hidden || n.getAttribute?.('aria-hidden') === 'true' && n.localName !== 'math') return;
      if (n.matches?.('.quiz, .toc, .vz-herr, .cn-panel, [data-no-consultron]')) return;
      if (n.localName === 'math') {
        const tex = n.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
        out += ` ${(tex || n.getAttribute('alttext') || n.textContent || '').trim()} `;
        return;
      }
      if (n.localName === 'td' || n.localName === 'th') out += ' | ';
      const bloque = BLOQUE.test(n.nodeName.toUpperCase());
      if (bloque) out += '\n';
      if (n.nodeName === 'LI') out += '- ';
      for (const h of n.childNodes) ir(h);
      if (bloque) out += '\n';
    };
    ir(nodo);
    return out.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  };

  // A study page: its sections, by their headings (h2 and h3 with an id), whole. Then what the search keeps of the
  // other pages of the subject (buscar.js: the first 900 letters of each topic), without the exams.
  const deLaPagina = () => {
    const main = document.getElementById('contenido');
    if (!main) return [];
    const nombre = document.querySelector('.nav a[aria-current="page"]')?.textContent.trim() || document.title.split(':')[0];
    const aqui = location.pathname.split('/').pop() || 'index.html';
    const titulos = [...main.querySelectorAll('h2[id], h3[id]')];
    const trozos = [];
    const sumar = (titulo, id, texto) => cortar(texto).forEach((t) => trozos.push({ texto: t, donde: titulo ? `${nombre}, «${titulo}»` : nombre, enlace: id ? `${aqui}#${id}` : aqui, aqui: true }));
    if (!titulos.length) sumar('', '', textoDe(main));
    else {
      const r = document.createRange();
      r.setStart(main, 0);
      r.setEndBefore(titulos[0]);
      const antes = el('div');
      antes.append(r.cloneContents());
      sumar('', '', textoDe(antes));
      titulos.forEach((h, i) => {
        const rango = document.createRange();
        rango.setStartAfter(h);
        if (titulos[i + 1]) rango.setEndBefore(titulos[i + 1]);
        else rango.setEnd(main, main.childNodes.length);
        const caja = el('div');
        caja.append(rango.cloneContents());
        sumar(h.textContent.trim(), h.id, `${h.textContent.trim()}\n${textoDe(caja)}`);
      });
    }
    for (const b of Array.isArray(window.UTN_BUSCAR) ? window.UTN_BUSCAR : []) {
      if (!b || typeof b.p !== 'string' || b.p === aqui || b.p.startsWith('ej-')) continue;
      trozos.push({ texto: `${b.t}\n${b.x}`, donde: `${b.pn}, «${b.t}»`, enlace: `${b.p}#${b.id}`, aqui: false });
    }
    return trozos;
  };

  // The pieces that answer best: the ones with the most words of the question (rare words weigh more), the page open
  // first when they tie. All of it, if it fits.
  // Returns what goes (in the summary's order) and the three that match best, to point at under the answer.
  const elegir = (trozos, consulta) => {
    const ps = palabras(consulta);
    const suyas = trozos.map((t) => new Set(palabras(`${t.donde || ''} ${t.texto}`)));
    const peso = new Map(ps.map((p) => [p, Math.log(1 + trozos.length / (1 + suyas.filter((s) => s.has(p)).length))]));
    const puntos = trozos.map((t, i) => ps.reduce((n, p) => n + (suyas[i].has(p) ? peso.get(p) : 0), 0));
    const orden = trozos.map((t, i) => i).sort((a, b) => puntos[b] - puntos[a] || (trozos[b].aqui ? 1 : 0) - (trozos[a].aqui ? 1 : 0) || a - b);
    const mejores = orden.filter((i) => puntos[i] > 0).slice(0, 3).map((i) => trozos[i]);
    if (trozos.reduce((n, t) => n + t.texto.length, 0) <= TOPE_FRAGMENTOS) return { enviados: trozos, mejores };
    const elegidos = [];
    let usado = 0;
    for (const i of orden) {
      if (usado + trozos[i].texto.length > TOPE_FRAGMENTOS) continue;
      elegidos.push(i);
      usado += trozos[i].texto.length;
    }
    return { enviados: elegidos.sort((a, b) => a - b).map((i) => trozos[i]), mejores };
  };

  const INSTRUCCIONES = [
    'Sos Consultron, el ayudante de estudio de El Santo Resumen, un sitio de resúmenes para alumnos de Ingeniería en Sistemas de la UTN Facultad Regional Rosario.',
    'Contestá solo con lo que dicen los fragmentos del resumen que siguen. Si no alcanza para contestar, decilo en una oración y sugerí qué parte del resumen leer. No inventes datos, fechas ni fórmulas.',
    'Hablá en castellano rioplatense, de vos, claro y corto: unas pocas oraciones o una lista breve. Usá **negrita** solo para lo clave.',
    'Escribí las fórmulas en texto simple, sin LaTeX (por ejemplo: f(x) = x^2 + 1).',
    'Si te piden resolver un ejercicio o una consigna de examen con datos nuevos, no lo resuelvas: explicá el concepto y el método como los presenta el resumen.',
  ].join(' ');
  const armarSistema = (fuente, trozos) => {
    const partes = trozos.map((t, i) => `[${i + 1}] ${t.donde || fuente.titulo}\n${t.texto}`);
    return `${INSTRUCCIONES}\n\nEl resumen: ${fuente.titulo}.\n\n${partes.join('\n\n')}`;
  };

  // ----- What the model writes, drawn as paragraphs and lists, with bold and code: only through textContent.
  const enLinea = (padre, texto) => {
    const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
    let desde = 0;
    for (const m of texto.matchAll(re)) {
      if (m.index > desde) padre.append(texto.slice(desde, m.index));
      padre.append(m[1] !== undefined ? el('strong', '', m[1]) : el('code', '', m[2]));
      desde = m.index + m[0].length;
    }
    if (desde < texto.length) padre.append(texto.slice(desde));
  };
  const pintarRespuesta = (texto) => {
    const caja = el('div', 'cn-texto');
    let lista = null;
    for (const crudo of texto.replace(/\r/g, '').split('\n')) {
      const linea = crudo.trim();
      if (!linea) {
        lista = null;
        continue;
      }
      const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(linea);
      if (item) {
        const numerada = /^\d/.test(linea);
        if (!lista || (lista.localName === 'ol') !== numerada) {
          lista = el(numerada ? 'ol' : 'ul');
          caja.append(lista);
        }
        const li = el('li');
        enLinea(li, item[1]);
        lista.append(li);
        continue;
      }
      lista = null;
      const p = el('p');
      enLinea(p, linea.replace(/^#{1,6}\s+/, ''));
      if (/^#{1,6}\s/.test(linea)) p.className = 'cn-subtitulo';
      caja.append(p);
    }
    return caja;
  };

  // ----- The panel: one for the page. Not modal: the summary stays readable and scrollable beside it.
  const MENSAJES = {
    tope_alumno: `Por hoy no te quedan preguntas. Mañana tenés ${POR_DIA} más.`,
    agotado: 'Por hoy Consultron ya no contesta en ningún lado. Probá mañana.',
    red: 'Sin internet, Consultron no puede contestar.',
    grande: 'La pregunta es muy larga. Probá con una más corta.',
    sinTexto: 'Este resumen no trae texto para leer, puede que sea de fotos. Consultron no puede contestar sobre él.',
    otro: 'Consultron no responde. Probá de nuevo en un rato.',
  };
  let panel = null;
  let fuente = null;
  let charla = [];
  let desde = null;
  let pidiendo = null;
  let serie = 0;

  const armarPanel = () => {
    serie += 1;
    const p = el('section', 'cn-panel');
    p.id = 'cnPanel';
    p.hidden = true;
    p.setAttribute('aria-labelledby', `cnTitulo${serie}`);
    const cabeza = el('div', 'cn-cabeza');
    const titulos = el('div', 'cn-titulos');
    const h = el('h2', 'cn-titulo', 'Consultron');
    h.id = `cnTitulo${serie}`;
    const sobre = el('p', 'cn-sobre');
    titulos.append(h, sobre);
    const cerrarB = el('button', 'cn-cerrar');
    cerrarB.type = 'button';
    cerrarB.setAttribute('aria-label', 'Cerrar Consultron');
    cerrarB.append(trazo(CRUZ));
    cabeza.append(titulos, cerrarB);
    const lista = el('div', 'cn-charla');
    lista.setAttribute('role', 'log');
    lista.setAttribute('aria-live', 'polite');
    lista.tabIndex = 0;
    lista.setAttribute('aria-label', 'Charla con Consultron');
    const form = el('form', 'cn-form');
    const label = el('label', 'vh', 'Tu pregunta');
    label.htmlFor = `cnPregunta${serie}`;
    const campo = el('textarea', 'cn-campo');
    campo.id = `cnPregunta${serie}`;
    campo.rows = 1;
    campo.maxLength = 2000;
    campo.placeholder = 'Escribí tu pregunta';
    campo.enterKeyHint = 'send';
    const enviar = el('button', 'b-pri cn-enviar', 'Preguntar');
    enviar.type = 'submit';
    form.append(label, campo, enviar);
    const pie = el('p', 'cn-pie');
    p.append(cabeza, lista, form, pie);

    const crecer = () => {
      campo.style.height = 'auto';
      campo.style.height = `${Math.min(campo.scrollHeight, 160)}px`;
    };
    campo.addEventListener('input', crecer);
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        // While an answer is coming, Enter waits: only the button stops it.
        if (!pidiendo) form.requestSubmit();
      }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (pidiendo) {
        pidiendo.abort();
        return;
      }
      const q = campo.value.trim();
      if (!q) {
        campo.focus();
        return;
      }
      campo.value = '';
      crecer();
      preguntar(q);
    });
    cerrarB.addEventListener('click', () => cerrar(true));
    p.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      cerrar(true);
    });
    return { p, sobre, lista, campo, enviar, pie };
  };

  const pintarPie = () => {
    const quedan = quedanHoy();
    panel.pie.replaceChildren(
      'Contesta Gemini, de Google, con partes de este resumen. Tus preguntas no se guardan acá. ',
      el('a', '', 'Más sobre tu privacidad'),
      quedan === null ? '.' : quedan === 0 ? '. No te quedan preguntas hoy.' : `. Te ${quedan === 1 ? 'queda 1 pregunta' : `quedan ${quedan} preguntas`} hoy.`,
    );
    const a = panel.pie.querySelector('a');
    a.href = new URL('../privacidad.html#consultron', AQUI).href;
  };

  // Ideas to start, from the page: the topic being read and a quick review.
  const sugerencias = () => {
    const caja = el('div', 'cn-vacio');
    caja.append(el('p', 'cn-vacio-texto', fuente.ayuda || 'Preguntale lo que no te quedó claro. Contesta con lo que dice este resumen.'));
    const ideas = [];
    const tema = fuente.tema?.();
    if (tema) ideas.push(`Explicame «${tema}» con un ejemplo`);
    ideas.push('Haceme 3 preguntas para repasar esto');
    ideas.push(fuente.clave.startsWith('banco:') ? '¿Qué es lo más importante para estudiar?' : '¿Qué es lo más importante para el final?');
    const fila = el('div', 'cn-ideas');
    for (const idea of ideas) {
      const b = el('button', 'cn-idea', idea);
      b.type = 'button';
      b.addEventListener('click', () => preguntar(idea));
      fila.append(b);
    }
    caja.append(fila);
    return caja;
  };

  const burbuja = (quien, contenido) => {
    const b = el('div', `cn-msg cn-${quien}`);
    b.append(el('p', 'vh', quien === 'alumno' ? 'Vos:' : 'Consultron:'));
    if (typeof contenido === 'string') b.append(el('p', 'cn-texto', contenido));
    else b.append(contenido);
    panel.lista.append(b);
    b.scrollIntoView({ block: 'nearest' });
    return b;
  };

  const fuentesDe = (usados) => {
    const vistos = new Set();
    const lista = el('ul', 'cn-fuentes');
    for (const t of usados) {
      if (!t.donde || vistos.has(t.donde) || vistos.size >= 3) continue;
      vistos.add(t.donde);
      const li = el('li');
      if (t.enlace) {
        const a = el('a', '', t.donde);
        a.href = t.enlace;
        li.append(a);
      } else li.textContent = t.donde;
      lista.append(li);
    }
    if (!vistos.size) return null;
    const caja = el('div', 'cn-de');
    caja.append(el('p', 'cn-de-titulo', 'Para leer más'), lista);
    return caja;
  };

  const esperando = (si) => {
    panel.enviar.textContent = si ? 'Frenar' : 'Preguntar';
    panel.enviar.className = si ? 'b-sec cn-enviar' : 'b-pri cn-enviar';
    panel.lista.setAttribute('aria-busy', String(si));
  };

  async function preguntar(q) {
    if (!panel || pidiendo) return;
    panel.lista.querySelector('.cn-vacio')?.remove();
    const mia = burbuja('alumno', q);
    // Lines of the answer still to come, while it thinks.
    const renglones = el('div', 'cn-espera');
    renglones.append(el('p', 'vh', 'Pensando la respuesta'), ...['94%', '82%', '58%'].map((ancho) => {
      const r = el('span', 'esq');
      r.style.setProperty('--ancho', ancho);
      r.setAttribute('aria-hidden', 'true');
      return r;
    }));
    const pensando = burbuja('consultron', renglones);
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort('tiempo'), ESPERA_MS);
    pidiendo = corte;
    esperando(true);
    let motivo = 'otro';
    let texto = '';
    let usados = [];
    try {
      if (!navigator.onLine) throw Object.assign(new Error('red'), { motivo: 'red' });
      const trozos = await fuente.trozos();
      if (!trozos.length) throw Object.assign(new Error('sin texto'), { motivo: 'sinTexto' });
      const anterior = charla.filter((m) => m.rol === 'alumno').slice(-1)[0]?.texto || '';
      const elegidos = elegir(trozos, `${q} ${anterior}`);
      usados = elegidos.mejores;
      const mensajes = [{ rol: 'sistema', texto: armarSistema(fuente, elegidos.enviados).slice(0, 23000) }, ...charla.slice(-VUELTAS * 2), { rol: 'alumno', texto: q }];
      const r = await fetch(S.consultron, {
        method: 'POST',
        // As text: the browser sends it without asking first (no preflight).
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ dispositivo: dispositivo(), mensajes }),
        credentials: 'omit',
        signal: corte.signal,
      });
      const datos = await r.json().catch(() => null);
      if (Number.isInteger(datos?.quedan)) guardarEstado({ quedan: datos.quedan, dia: diaDeGoogle() });
      if (r.ok && datos?.ok && typeof datos.texto === 'string' && datos.texto.trim()) texto = datos.texto.trim();
      else motivo = MENSAJES[datos?.motivo] ? datos.motivo : 'otro';
    } catch (e) {
      motivo = corte.signal.aborted ? (corte.signal.reason === 'tiempo' ? 'otro' : 'frenado') : e?.motivo || 'otro';
    }
    clearTimeout(reloj);
    pidiendo = null;
    if (!panel) return;
    esperando(false);
    pensando.remove();
    if (texto) {
      charla.push({ rol: 'alumno', texto: q }, { rol: 'consultron', texto: texto.slice(0, 6000) });
      const r = el('div');
      r.append(pintarRespuesta(texto));
      const de = fuentesDe(usados);
      if (de) r.append(de);
      burbuja('consultron', r);
      // A long answer is read from its start: the question goes to the top.
      mia.scrollIntoView({ block: 'start' });
    } else if (motivo !== 'frenado') {
      burbuja('consultron', MENSAJES[motivo]).classList.add('cn-falla');
      // The question comes back to the field, to send it again.
      if (!panel.campo.value && motivo !== 'sinTexto') panel.campo.value = q;
    }
    pintarPie();
  }

  const alCambiarPantalla = () => {
    // A reader in full screen shows only itself: the panel goes inside it, and back to the page after.
    if (!panel) return;
    const destino = document.fullscreenElement?.contains(desde) ? document.fullscreenElement : document.body;
    if (panel.p.parentNode === destino) return;
    // Moving it drops the focus: it comes back where it was, if it was inside.
    const foco = panel.p.contains(document.activeElement) ? document.activeElement : null;
    destino.append(panel.p);
    foco?.focus({ preventScroll: true });
  };
  document.addEventListener('fullscreenchange', alCambiarPantalla);

  function cerrar(enfocar) {
    if (!panel || panel.p.hidden) return;
    pidiendo?.abort();
    const p = panel.p;
    p.dataset.saliendo = '1';
    const fin = () => {
      if (!p.dataset.saliendo) return;
      delete p.dataset.saliendo;
      p.hidden = true;
    };
    p.addEventListener('transitionend', fin, { once: true });
    setTimeout(fin, 220);
    desde?.setAttribute('aria-expanded', 'false');
    if (enfocar) desde?.focus();
    fuente?.alCerrar?.();
  }

  /** Opens the panel for a summary. `f`: { clave, titulo, trozos: async () => [{ texto, donde?, enlace? }], tema?,
   * ayuda?, alCerrar? }; `boton`: what opened it (aria-expanded, and the focus comes back to it). The same summary
   * keeps its talk; another one starts a new one. */
  function abrir(f, boton) {
    panel ||= armarPanel();
    if (!panel.p.isConnected) document.body.append(panel.p);
    if (fuente?.clave !== f.clave) {
      pidiendo?.abort();
      charla = [];
      panel.lista.replaceChildren();
    }
    if (desde && desde !== boton) desde.setAttribute('aria-expanded', 'false');
    fuente = f;
    desde = boton;
    alCambiarPantalla();
    panel.sobre.textContent = `Sobre ${f.titulo}`;
    if (!panel.lista.children.length) panel.lista.append(sugerencias());
    pintarPie();
    delete panel.p.dataset.saliendo;
    panel.p.hidden = false;
    boton?.setAttribute('aria-controls', panel.p.id);
    boton?.setAttribute('aria-expanded', 'true');
    // On a touch screen the keyboard would cover the sheet: the focus goes to the talk, and the field opens it when touched.
    (matchMedia('(pointer: coarse)').matches ? panel.lista : panel.campo).focus({ preventScroll: true });
  }
  const abierto = (f) => Boolean(panel && !panel.p.hidden && fuente?.clave === f?.clave);
  window.UTN_CONSULTRON = { abrir, cerrar: () => cerrar(false), abierto, textoDe, cortar };

  // ----- On a study page: the round button beside reading aloud and the bookmarks.
  if (!document.body.hasAttribute('data-con-consultron')) return;
  const titulo = document.querySelector('.nav a[aria-current="page"]')?.textContent.trim() || document.title.split(':')[0];
  const materia = document.querySelector('.b-materia')?.textContent.trim() || '';
  let trozosPagina = null;
  // The topic being read: the last heading above the top third of the screen.
  const tema = () => {
    const marca = innerHeight / 3;
    let t = '';
    for (const h of document.querySelectorAll('#contenido h2[id], #contenido h3[id]')) if (h.getBoundingClientRect().top < marca) t = h.textContent.trim();
    return t;
  };
  const deEstaPagina = {
    clave: `pagina:${location.pathname}`,
    titulo: materia ? `«${titulo}», de ${materia}` : `«${titulo}»`,
    trozos: async () => (trozosPagina ||= deLaPagina()),
    tema,
  };
  const herramientas = () => {
    let h = document.querySelector('.vz-herr');
    if (!h) {
      h = el('div', 'vz-herr');
      h.setAttribute('role', 'region');
      h.setAttribute('aria-label', 'Leer y señalar');
      document.body.append(h);
    }
    return h;
  };
  const boton = el('button', 'vz-b cn-abrir');
  boton.type = 'button';
  boton.setAttribute('aria-label', 'Preguntarle a Consultron');
  boton.title = 'Preguntarle a Consultron';
  boton.setAttribute('aria-expanded', 'false');
  boton.append(trazo(GLOBO));
  boton.addEventListener('click', () => (abierto(deEstaPagina) ? cerrar(true) : abrir(deEstaPagina, boton)));
  // After the others have put theirs (they run deferred too): Consultron goes first, the farthest from the edge.
  const poner = () => herramientas().prepend(boton);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poner);
  else poner();
})();
