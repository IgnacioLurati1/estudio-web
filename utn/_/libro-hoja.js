// El Santo Libro: the pages of the guest book. A message is a list of runs (tramos) with bold, italic and a highlighter
// colour; here it is cleaned, checked against the service's limits, laid out as a block, put on pages with the other
// messages (several per page, never one split in two) and painted on a canvas, with the animation of a message being
// engraved. Nothing here builds HTML: what a person wrote only ever reaches a canvas as text.
// The pure part works as a classic script (window.UTN_LIBRO_HOJA) and from Node, for the tests.
(function (raiz) {
  // One face per id. `tam` is the size on a 1024 px wide page (smaller only for a message that does not fit a page) and
  // `linea` the line height.
  const TIPOGRAFIAS = {
    clasica: { nombre: 'Clásica', familia: '"Santo Clasica", Georgia, serif', tam: 42, linea: 1.4, tinta: '#1d2438' },
    manuscrita: { nombre: 'Manuscrita', familia: '"Santo Manuscrita", "Segoe Print", cursive', tam: 54, linea: 1.18, tinta: '#1f3a9e' },
    maquina: { nombre: 'Máquina', familia: '"Santo Maquina", "Courier New", monospace', tam: 35, linea: 1.45, tinta: '#24242a' },
    redonda: { nombre: 'Redonda', familia: '"Santo Redonda", "Segoe UI", sans-serif', tam: 39, linea: 1.4, tinta: '#4a2a84' },
    caligrafia: { nombre: 'Caligrafía', familia: '"Santo Caligrafia", "Segoe Script", cursive', tam: 62, linea: 1.22, tinta: '#6b1f3c' },
    tiza: { nombre: 'Tiza', familia: '"Santo Tiza", "Segoe Print", cursive', tam: 43, linea: 1.38, tinta: '#f3f1e7' },
  };
  const ORDEN = ['clasica', 'manuscrita', 'maquina', 'redonda', 'caligrafia', 'tiza'];
  const COLORES = { amarillo: '#ffe45c', rosa: '#ffb6d1', verde: '#a4ebbb', celeste: '#a6d6ff' };
  const LIMITE = { caracteres: 600, saltos: 12, tramos: 200, firma: 40 };

  // Code points, as the service counts them.
  const largo = (t) => [...t].length;
  // Line ends become \n. Tabs are spaces. Control and direction characters go, so a message cannot reorder its page.
  const limpiar = (t) =>
    String(t ?? '')
      .replace(/\r\n?|[\u2028\u2029]/g, '\n')
      .replace(/\t/g, ' ')
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  const estilo = (x) => {
    const e = {};
    if (x?.b === true) e.b = true;
    if (x?.i === true) e.i = true;
    if (Object.hasOwn(COLORES, x?.r ?? '')) e.r = x.r;
    return e;
  };
  const igual = (a, b) => Boolean(a.b) === Boolean(b.b) && Boolean(a.i) === Boolean(b.i) && (a.r || '') === (b.r || '');

  // Clean runs: flags only when on, neighbours with the same look joined, empty ones out.
  const normalizar = (tramos) => {
    const salida = [];
    for (const x of Array.isArray(tramos) ? tramos : []) {
      const t = limpiar(typeof x?.t === 'string' ? x.t : '');
      if (!t) continue;
      const e = estilo(x);
      const ultimo = salida.at(-1);
      if (ultimo && igual(ultimo, e)) ultimo.t += t;
      else salida.push({ t, ...e });
    }
    return salida;
  };
  const texto = (tramos) => tramos.map((x) => x.t).join('');
  // Without the blanks at both ends, as the service keeps it.
  const recortar = (tramos) => {
    const t = normalizar(tramos).map((x) => ({ ...x }));
    while (t.length && !(t[0].t = t[0].t.replace(/^\s+/, ''))) t.shift();
    while (t.length && !(t.at(-1).t = t.at(-1).t.replace(/\s+$/, ''))) t.pop();
    return t;
  };
  const contar = (tramos) => {
    const t = texto(tramos);
    return { caracteres: largo(t), saltos: (t.match(/\n/g) || []).length, tramos: tramos.length };
  };
  // What keeps a message from being sent, by the contract of the service: '' when it can go.
  const problema = (tramos) => {
    const c = contar(tramos);
    if (!texto(tramos).trim()) return 'vacio';
    if (c.caracteres > LIMITE.caracteres) return 'largo';
    if (c.saltos > LIMITE.saltos) return 'saltos';
    if (c.tramos > LIMITE.tramos) return 'tramos';
    return '';
  };
  const firmaLimpia = (f) => [...limpiar(f).replace(/\n/g, ' ').trim()].slice(0, LIMITE.firma).join('');
  // A message as the service returns it, ready to paint. Anything it does not know is left out, never shown raw.
  const mensaje = (m) => {
    if (!m || typeof m !== 'object') return null;
    const contenido = normalizar(m.contenido);
    return {
      id: String(m.id ?? ''),
      creado: typeof m.creado === 'string' ? m.creado : '',
      firma: firmaLimpia(typeof m.firma === 'string' ? m.firma : ''),
      tipografia: Object.hasOwn(TIPOGRAFIAS, m.tipografia) ? m.tipografia : 'clasica',
      contenido: contenido.length ? contenido : [{ t: ' ' }],
    };
  };

  // The editor keeps one string and one look per UTF-16 unit. These go back and forth with the runs.
  const deTramos = (tramos) => {
    let t = '';
    const marcas = [];
    for (const x of normalizar(tramos)) {
      t += x.t;
      const e = estilo(x);
      for (let k = 0; k < x.t.length; k++) marcas.push(e);
    }
    return { texto: t, marcas };
  };
  const aTramos = (t, marcas) => {
    const crudos = [];
    for (let k = 0; k < t.length; k++) {
      const e = marcas[k] || {};
      const ultimo = crudos.at(-1);
      if (ultimo && igual(ultimo, e)) ultimo.t += t[k];
      else crudos.push({ t: t[k], ...estilo(e) });
    }
    return normalizar(crudos);
  };

  // Words, spaces and line breaks, each with its run's look.
  const fichas = (tramos) => {
    const salida = [];
    for (const x of tramos) {
      const e = estilo(x);
      for (const p of x.t.split(/(\n| +)/)) {
        if (!p) continue;
        salida.push({ t: p, tipo: p === '\n' ? 'salto' : p[0] === ' ' ? 'espacio' : 'palabra', ...e });
      }
    }
    return salida;
  };

  // Lines for a box of `ancho` x `alto`. `medir(texto, estilo, tam)` gives a width. The size goes down until it fits.
  const maquetar = (tramos, medir, { ancho, alto, tam, linea, minimo = tam * 0.34 }) => {
    const unidades = [];
    for (const f of fichas(tramos)) {
      const u = unidades.at(-1);
      if (f.tipo === 'palabra' && u?.tipo === 'palabra') u.partes.push(f);
      else unidades.push(f.tipo === 'palabra' ? { tipo: 'palabra', partes: [f] } : f);
    }
    let t = tam;
    for (;;) {
      const lh = Math.round(t * linea);
      const lineas = [[]];
      let x = 0;
      const poner = (f, w) => {
        lineas.at(-1).push({ ...f, x, w });
        x += w;
      };
      const nueva = () => {
        const l = lineas.at(-1);
        while (l.length && l.at(-1).tipo === 'espacio') l.pop();
        lineas.push([]);
        x = 0;
      };
      for (const u of unidades) {
        if (u.tipo === 'salto') {
          nueva();
          continue;
        }
        if (u.tipo === 'espacio') {
          if (x > 0) poner(u, medir(u.t, u, t));
          continue;
        }
        // A word can be made of runs with different looks («terminar» in bold and its full stop): it wraps whole.
        const ws = u.partes.map((f) => medir(f.t, f, t));
        const w = ws.reduce((a, b) => a + b, 0);
        if (x > 0 && x + w > ancho) nueva();
        if (w <= ancho) {
          u.partes.forEach((f, k) => poner(f, ws[k]));
          continue;
        }
        // A word longer than the line goes in pieces.
        for (const f of u.partes) {
          let pedazo = '';
          for (const c of f.t) {
            if (pedazo && x + medir(pedazo + c, f, t) > ancho) {
              poner({ ...f, t: pedazo }, medir(pedazo, f, t));
              nueva();
              pedazo = '';
            }
            pedazo += c;
          }
          if (pedazo) {
            const wp = medir(pedazo, f, t);
            if (x > 0 && x + wp > ancho) nueva();
            poner({ ...f, t: pedazo }, wp);
          }
        }
      }
      const l = lineas.at(-1);
      while (l.length && l.at(-1).tipo === 'espacio') l.pop();
      if (lineas.length * lh <= alto || t <= minimo) return { tam: t, alto: lh, lineas };
      t = Math.max(minimo, Math.floor(t * 0.94));
    }
  };

  const fecha = (iso) => {
    const f = new Date(iso);
    return Number.isNaN(f.getTime()) ? '' : f.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  // The animation: the text is written word by word as a pen would, each stretch glowing gold and cooling into ink.
  const TIEMPO = { glow: 650, firma: 420 };
  const tiempoTexto = (caracteres) => Math.min(2900, Math.max(1500, 1300 + caracteres * 3.4));

  // ---------------------------------------------------------------------------------------------------------------
  // Pages are 1024 x 1448 (ISO A4) in their own units, whatever the canvas size. Layout and pagination work only in
  // these units, so the same messages and the same letters give the same pages on any screen.
  const ANCHO = 1024;
  const ALTO = 1448;
  const LETRA = '"Bricolage Grotesque", "Segoe UI", sans-serif';
  const SERIF = '"Source Serif 4", Georgia, serif';
  const BIROME = '#1f3a9e';
  const PIZARRON = '#2b4237';

  // Where the text goes on each side. The spine is at x = 0 on a right page and at x = ANCHO on a left one. Both boxes are
  // CAJA_ANCHO wide, so a message measured once fits on either side.
  const caja = (lado) => (lado === 'izq' ? { x0: 70, x1: 884, margen: 922, hueco: ANCHO - 34, lomo: ANCHO } : { x0: 140, x1: 954, margen: 102, hueco: 34, lomo: 0 });
  const CAJA_ANCHO = 814;
  // Messages go from Y0 to Y1, one under the other, SEP apart (with a short stroke in the middle).
  const Y0 = 130;
  const Y1 = 1318;
  const SEP = 64;
  const PAD_TIZA = 30;
  const FECHA = { tam: 24, alto: 34 };

  const fuente = (tip, e, tam) => `${e.i ? 'italic ' : ''}${e.b ? 700 : 400} ${tam}px ${TIPOGRAFIAS[tip].familia}`;

  // One message laid out as a block: its lines, its signature and its date, and how tall it is. `medir(texto, font)` gives
  // a width. A message that does not fit an empty page gets smaller letters, so it is never split between two pages.
  const bloque = (m, medir, { hoy = false } = {}) => {
    const tip = TIPOGRAFIAS[m.tipografia] || TIPOGRAFIAS.clasica;
    const id = TIPOGRAFIAS[m.tipografia] ? m.tipografia : 'clasica';
    const pad = id === 'tiza' ? PAD_TIZA : 0;
    const tamFirma = Math.max(26, Math.round(tip.tam * 0.62));
    const firma = m.firma || 'Anónimo';
    const cuando = fecha(m.creado) || (hoy ? fecha(new Date().toISOString()) : '');
    const pie = 12 + Math.round(tamFirma * 1.2) + (cuando ? FECHA.alto : 0);
    const lay = maquetar(m.contenido, (t, e, tam) => medir(t, fuente(id, e, tam)), { ancho: CAJA_ANCHO - 2 * pad, alto: Y1 - Y0 - pie - 2 * pad, tam: tip.tam, linea: tip.linea });
    const alto = 2 * pad + lay.lineas.length * lay.alto + pie;
    return { m, tip: id, lay, pad, tamFirma, firma, cuando, wFirma: medir(firma, fuente(id, {}, tamFirma)), alto };
  };

  // Where a block goes after the pages there are: under the last message, or at the top of a new page when it does not
  // fit in what is left. { pagina (from 1), y }.
  const lugar = (paginas, b) => {
    const ultima = paginas.at(-1);
    const e = ultima?.at(-1);
    if (e && e.y + e.b.alto + SEP + b.alto <= Y1) return { pagina: paginas.length, y: e.y + e.b.alto + SEP };
    return { pagina: paginas.length + 1, y: Y0 };
  };
  // Blocks into pages, in order, each one where `lugar` says. The pages are lists of { i, y, b }, and `de` says the
  // page of each block.
  const paginar = (bloques) => {
    const paginas = [];
    const de = [];
    bloques.forEach((b, i) => {
      const l = lugar(paginas, b);
      if (l.pagina > paginas.length) paginas.push([]);
      paginas.at(-1).push({ i, y: l.y, b });
      de.push(l.pagina);
    });
    return { paginas, de };
  };

  // Same coil as the cover of the home page: holes 6 mm from the spine, one per 6.35 mm.
  const HUECOS = (() => {
    const paso = (0.0635 / 2.97) * ALTO;
    const n = Math.floor((ALTO - 40) / paso);
    return Array.from({ length: n }, (_, k) => 26 + k * paso + paso / 2);
  })();

  const azar = (semilla) => {
    let a = semilla >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const papel = (g, lado) => {
    const c = caja(lado);
    g.fillStyle = '#f8fafd';
    g.fillRect(0, 0, ANCHO, ALTO);
    g.strokeStyle = '#dbe3f2';
    g.lineWidth = 1.5;
    const lado2 = ANCHO / 42;
    g.beginPath();
    for (let x = lado2; x < ANCHO; x += lado2) {
      g.moveTo(x, 0);
      g.lineTo(x, ALTO);
    }
    for (let y = lado2; y < ALTO; y += lado2) {
      g.moveTo(0, y);
      g.lineTo(ANCHO, y);
    }
    g.stroke();
    g.strokeStyle = '#e0578f';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(c.margen, 0);
    g.lineTo(c.margen, ALTO);
    g.stroke();
    // The fold of the open notebook: a little shade next to the coil.
    const sombra = g.createLinearGradient(c.lomo, 0, c.lomo === 0 ? 70 : ANCHO - 70, 0);
    sombra.addColorStop(0, 'rgba(20, 30, 60, .16)');
    sombra.addColorStop(1, 'rgba(20, 30, 60, 0)');
    g.fillStyle = sombra;
    g.fillRect(c.lomo === 0 ? 0 : ANCHO - 70, 0, 70, ALTO);
    g.fillStyle = '#aeb8cc';
    for (const y of HUECOS) {
      g.beginPath();
      g.ellipse(c.hueco, y, 7, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
  };

  const numero = (g, lado, n) => {
    if (!n) return;
    const c = caja(lado);
    g.font = `400 30px ${SERIF}`;
    g.fillStyle = '#7a849c';
    g.textAlign = lado === 'izq' ? 'left' : 'right';
    g.textBaseline = 'alphabetic';
    g.fillText(String(n), lado === 'izq' ? c.x0 : c.x1, ALTO - 64);
    g.textAlign = 'left';
  };

  // Grain for chalk: the letters take it as their fill, so they look rubbed on the board.
  let granoHecho = null;
  const grano = (g) => {
    if (!granoHecho) {
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(96, 96) : Object.assign(document.createElement('canvas'), { width: 96, height: 96 });
      const h = c.getContext('2d');
      const r = azar(3);
      h.fillStyle = TIPOGRAFIAS.tiza.tinta;
      h.fillRect(0, 0, 96, 96);
      for (let k = 0; k < 900; k++) {
        h.fillStyle = `rgba(43, 66, 55, ${0.25 + r() * 0.55})`;
        h.fillRect(Math.floor(r() * 96), Math.floor(r() * 96), 1 + Math.floor(r() * 2), 1);
      }
      granoHecho = c;
    }
    return g.createPattern(granoHecho, 'repeat');
  };

  // Everything a face needs, measured once. `cara` is { tipo: portada | pagina | blanca, lado: der | izq, numero,
  // entradas: [{ y, b }] from paginar, anima: the entry being engraved or -1 }.
  const preparar = (g, cara) => {
    const plan = { cara, bloques: [], duracion: 0, anima: -1 };
    if (cara.tipo !== 'pagina') return plan;
    const c = caja(cara.lado);
    (cara.entradas || []).forEach((en, k) => {
      const b = en.b;
      const lay = b.lay;
      const x0 = c.x0 + b.pad;
      const bp = { b, y: en.y, piezas: [], bandas: [], extras: [], tiza: b.tip === 'tiza' };
      let total = 0;
      lay.lineas.forEach((l, n) => {
        const base = en.y + b.pad + lay.tam * 0.92 + n * lay.alto;
        for (const p of l) {
          const chars = largo(p.t);
          bp.piezas.push({ ...p, x: x0 + p.x, y: base, desde: total, chars });
          total += chars;
        }
      });
      // Highlights run under whole stretches: one band from the first word to the last of each colour on a line.
      for (const p of bp.piezas) {
        if (!p.r) continue;
        const bd = bp.bandas.at(-1);
        if (bd && bd.r === p.r && bd.y === p.y && Math.abs(bd.x + bd.w - p.x) < 0.5) {
          bd.w = p.x + p.w - bd.x;
          bd.hasta = p.desde + p.chars;
        } else bp.bandas.push({ r: p.r, x: p.x, y: p.y, w: p.w, desde: p.desde, hasta: p.desde + p.chars, tam: lay.tam });
      }
      bp.chars = total;
      bp.texto = tiempoTexto(total);
      const x1 = c.x1 - b.pad;
      const yFirma = en.y + b.pad + lay.lineas.length * lay.alto + 12 + Math.round(b.tamFirma * 0.95);
      bp.extras.push({ t: b.firma, font: fuente(b.tip, {}, b.tamFirma), x: x1, y: yFirma, w: b.wFirma });
      if (b.cuando) bp.extras.push({ t: b.cuando, font: `400 ${FECHA.tam}px ${SERIF}`, x: x1, y: yFirma + FECHA.alto - 4, w: CAJA_ANCHO / 2, suave: true });
      bp.duracion = bp.texto + TIEMPO.firma + TIEMPO.glow;
      bp.tinta = bp.tiza ? grano(g) : TIPOGRAFIAS[b.tip].tinta;
      plan.bloques.push(bp);
      if (k === cara.anima) {
        plan.anima = k;
        plan.duracion = bp.duracion;
      }
    });
    return plan;
  };

  // How far each word is written at time t (ms), from 0 to 1. Infinity paints the finished block.
  const avance = (bp, desde, chars, t) => {
    if (t === Infinity) return 1;
    const ini = (desde / Math.max(1, bp.chars)) * bp.texto;
    const dur = Math.max(40, (chars / Math.max(1, bp.chars)) * bp.texto);
    return Math.min(1, Math.max(0, (t - ini) / dur));
  };
  const calor = (bp, desde, chars, t) => {
    if (t === Infinity) return 0;
    const fin = ((desde + chars) / Math.max(1, bp.chars)) * bp.texto;
    return Math.min(1, Math.max(0, 1 - (t - fin) / TIEMPO.glow));
  };

  const banda = (g, x, y, w, tam, color, tiza) => {
    g.fillStyle = color;
    g.globalAlpha = tiza ? 0.42 : 0.72;
    g.beginPath();
    g.moveTo(x - 4, y - tam * 0.74);
    g.lineTo(x + w + 4, y - tam * 0.8);
    g.lineTo(x + w + 6, y + tam * 0.24);
    g.lineTo(x - 6, y + tam * 0.28);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  };

  // A chalk message is written on its own little board.
  const pizarron = (g, lado, y, alto) => {
    const c = caja(lado);
    g.save();
    g.fillStyle = PIZARRON;
    g.beginPath();
    g.roundRect(c.x0, y, CAJA_ANCHO, alto, 10);
    g.fill();
    g.clip();
    const r = azar(7);
    for (let k = 0; k < 10; k++) {
      const x = c.x0 + r() * CAJA_ANCHO;
      const yy = y + r() * alto;
      const rad = 50 + r() * 160;
      const gr = g.createRadialGradient(x, yy, 0, x, yy, rad);
      gr.addColorStop(0, `rgba(240, 240, 228, ${0.03 + r() * 0.04})`);
      gr.addColorStop(1, 'rgba(240, 240, 228, 0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, yy - rad, rad * 2, rad * 2);
    }
    g.restore();
  };

  const ORO = '#f2b705';
  const BRILLO = 'rgba(255, 196, 40, .9)';

  // One block at time t: Infinity paints it finished.
  const pintarBloque = (g, bp, lado, t, k) => {
    if (bp.tiza) pizarron(g, lado, bp.y, bp.b.alto);
    for (const b of bp.bandas) {
      // The band grows with the words it covers.
      let w = t === Infinity ? b.w : 0;
      if (t !== Infinity) {
        for (const p of bp.piezas) {
          if (p.y !== b.y || p.desde < b.desde || p.desde >= b.hasta) continue;
          const a = avance(bp, p.desde, p.chars, t);
          if (a > 0) w = a >= 1 && p.desde + p.chars === b.hasta ? b.w : Math.max(w, p.x + p.w * a - b.x);
        }
      }
      if (w > 0) banda(g, b.x, b.y, w, b.tam, COLORES[b.r], bp.tiza);
    }
    const tam = bp.b.lay.tam;
    g.textBaseline = 'alphabetic';
    g.fillStyle = bp.tinta;
    for (const p of bp.piezas) {
      if (p.tipo === 'espacio') continue;
      const a = avance(bp, p.desde, p.chars, t);
      if (a <= 0) continue;
      g.font = fuente(bp.b.tip, p, tam);
      if (a >= 1) {
        g.fillText(p.t, p.x, p.y);
        continue;
      }
      g.save();
      g.beginPath();
      g.rect(p.x - tam, p.y - tam * 1.6, tam + p.w * a, tam * 2.4);
      g.clip();
      g.fillText(p.t, p.x, p.y);
      g.restore();
    }
    const tf = t === Infinity ? 1 : Math.min(1, Math.max(0, (t - bp.texto) / TIEMPO.firma));
    for (const e of bp.extras) {
      if (tf <= 0) continue;
      g.font = e.font;
      g.fillStyle = e.suave ? (bp.tiza ? 'rgba(243, 241, 231, .7)' : '#5d6680') : bp.tinta;
      g.textAlign = 'right';
      if (tf >= 1) g.fillText(e.t, e.x, e.y);
      else {
        g.save();
        g.beginPath();
        g.rect(e.x - e.w - 40, e.y - 90, 40 + e.w * tf, 130);
        g.clip();
        g.fillText(e.t, e.x, e.y);
        g.restore();
      }
      g.textAlign = 'left';
    }
    // The gold of the fresh engraving, over the ink, fading as it cools.
    if (t === Infinity) return;
    g.save();
    g.fillStyle = ORO;
    g.shadowColor = BRILLO;
    g.shadowBlur = 22 * k;
    for (const p of bp.piezas) {
      if (p.tipo === 'espacio') continue;
      const a = avance(bp, p.desde, p.chars, t);
      const h = calor(bp, p.desde, p.chars, t);
      if (a <= 0 || h <= 0) continue;
      g.globalAlpha = h;
      g.font = fuente(bp.b.tip, p, tam);
      g.save();
      g.beginPath();
      g.rect(p.x - tam, p.y - tam * 1.6, tam + p.w * a, tam * 2.4);
      g.clip();
      g.fillText(p.t, p.x, p.y);
      g.restore();
    }
    const hf = tf <= 0 ? 0 : Math.min(1, Math.max(0, 1 - (t - bp.texto - TIEMPO.firma) / TIEMPO.glow));
    if (hf > 0) {
      g.globalAlpha = hf;
      g.textAlign = 'right';
      const e = bp.extras[0];
      g.font = e.font;
      g.beginPath();
      g.rect(e.x - e.w - 40, e.y - 90, 40 + e.w * tf, 130);
      g.clip();
      g.fillText(e.t, e.x, e.y);
    }
    g.restore();
  };

  // Paints the face at time t, which only moves the block being engraved. The whole page is redrawn, so any frame stands
  // on its own.
  const pintar = (g, plan, t = Infinity) => {
    const k = g.canvas.width / ANCHO;
    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    const { cara } = plan;
    if (cara.tipo === 'portada') portada(g);
    else {
      papel(g, cara.lado);
      numero(g, cara.lado, cara.numero);
      const c = caja(cara.lado);
      plan.bloques.forEach((bp, n) => {
        if (n > 0) {
          const ant = plan.bloques[n - 1];
          const y = ant.y + ant.b.alto + SEP / 2;
          g.strokeStyle = '#c5cee3';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo((c.x0 + c.x1) / 2 - 48, y);
          g.lineTo((c.x0 + c.x1) / 2 + 48, y);
          g.stroke();
        }
        pintarBloque(g, bp, cara.lado, n === plan.anima ? t : Infinity, k);
      });
    }
    g.restore();
  };

  // The outside of the front cover: the blue of the hard cover, with the title.
  const portada = (g) => {
    g.fillStyle = BIROME;
    g.fillRect(0, 0, ANCHO, ALTO);
    // A faint cloth grain, the same on every cover.
    const r = azar(11);
    g.fillStyle = 'rgba(255, 255, 255, .035)';
    for (let k = 0; k < 420; k++) g.fillRect(r() * ANCHO, r() * ALTO, 1 + r() * 60, 1.5);
    g.fillStyle = 'rgba(6, 14, 44, .55)';
    for (const y of HUECOS) {
      g.beginPath();
      g.ellipse(34, y, 7, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.textBaseline = 'alphabetic';
    g.font = `800 168px ${LETRA}`;
    const w = g.measureText('Libro').width;
    g.fillStyle = '#ffe45c';
    g.globalAlpha = 0.92;
    g.beginPath();
    g.moveTo(108, 498);
    g.lineTo(140 + w, 490);
    g.lineTo(146 + w, 640);
    g.lineTo(104, 646);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#f4f6fb';
    g.fillText('El Santo', 120, 420);
    g.fillStyle = BIROME;
    g.fillText('Libro', 124, 610);
  };

  const API = { TIPOGRAFIAS, ORDEN, COLORES, LIMITE, ANCHO, ALTO, Y0, Y1, SEP, CAJA_ANCHO, largo, limpiar, normalizar, recortar, texto, contar, problema, firmaLimpia, mensaje, deTramos, aTramos, fichas, maquetar, fecha, tiempoTexto, TIEMPO, fuente, bloque, lugar, paginar, preparar, pintar };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.UTN_LIBRO_HOJA = API;
})(typeof window === 'undefined' ? globalThis : window);
