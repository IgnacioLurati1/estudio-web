// «Exámenes»: every exam of the career in one board, with its filters and the bars by year. Data: _/examenes.json,
// written by secciones.mjs from fuente/*/ejercicios.json, where each exam opens its own page in its subject, plus the ones
// students upload (the service's `examenes`, 031), which open their sheets here. Uploading goes in three steps, anonymous:
// every photo or PDF page is drawn again as a JPEG in this browser, so it leaves without its metadata.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const fechaLinda = (f) => (f ? f.split('-').reverse().join('/') : '');
  const POR_PAGINA = 30;
  const RELOJ = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5M12 2.5V5"/></svg>';
  const estado = { m: '', q: '', tipo: '', sol: false, nuevo: false, anio: '', ver: POR_PAGINA, alFinal: true };
  let D = null;
  let matPorSlug = new Map();

  // ----- The list -----
  // A small fixed tilt per exam, so the board looks pinned by hand but does not move between visits.
  const giro = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return ((Math.abs(h) % 7) - 3) * 0.45; };
  const fila = (e, { conMateria, previa } = {}) => {
    const mat = D.materias[e.m];
    const sellos = [
      e.r === 1 ? '<span class="xm-sello" data-m="sol">Con resolución</span>' : '',
      e.r === 2 ? '<span class="xm-sello" data-m="alumno">Resolución no oficial</span>' : '',
      e.v ? '<span class="xm-sello" data-m="viejo">Plan viejo</span>' : '',
    ].join('');
    const inst = e.g && !norm(e.t).includes(norm(e.g).replace(/ y .*/, '')) ? e.g : '';
    const fecha = e.f && !e.t.includes(fechaLinda(e.f)) ? fechaLinda(e.f) : '';
    const sub = [inst, fecha].filter(Boolean).join(', ');
    const subido = Boolean(e.id);
    const href = subido ? `?examen=${encodeURIComponent(e.id)}` : `${mat.slug}/ej-${encodeURIComponent(e.s)}.html`;
    const temas = e.te.slice(0, 5).map((t) => `<li>${esc(t)}</li>`).join('') + (e.te.length > 5 ? `<li class="xm-ex-mas">y ${e.te.length - 5} más</li>` : '');
    const titulo = previa ? esc(e.t) : `<a class="xm-abrir" href="${href}"${subido ? ` data-ver="${esc(e.id)}"` : ''}>${esc(e.t)}</a>`;
    return `<li class="xm-item"><article class="xm-ex" style="--giro: ${giro(e.s || e.t)}deg"><p class="xm-ex-cab"><span>UTN FRRO</span><span>${esc(mat.nombre)}</span></p><h3 class="xm-ex-t">${titulo}</h3>${sub ? `<p class="xm-ex-sub">${esc(sub)}</p>` : ''}${temas ? `<ul class="xm-ex-temas" aria-label="Temas">${temas}</ul>` : ''}<div class="xm-ex-pie">${e.sube ? `<p class="xm-firma">${esc(e.sube)}</p>` : ''}<div class="xm-sellos">${sellos}</div>${previa || subido ? '' : `<a class="xm-rendir" href="${href}#rendir" aria-label="Rendir con reloj: ${esc(e.t)}, ${esc(mat.nombre)}">${RELOJ}<span>Rendir con reloj</span></a>`}</div></article></li>`;
  };

  const pasa = (e, sinAnio) => {
    if (estado.m && D.materias[e.m].slug !== estado.m) return false;
    if (estado.tipo && e.k !== estado.tipo) return false;
    if (estado.sol && !e.r) return false;
    if (estado.nuevo && e.v) return false;
    if (!sinAnio && estado.anio && String(e.a || 'sin') !== estado.anio) return false;
    if (estado.q) {
      const texto = e._t || (e._t = norm(`${e.t} ${e.te.join(' ')} ${D.materias[e.m].nombre}`));
      if (!norm(estado.q).split(' ').every((p) => texto.includes(p))) return false;
    }
    return true;
  };

  const barras = (base) => {
    const cuenta = new Map();
    const viejos = new Map();
    for (const e of base) {
      const a = e.a ? String(e.a) : 'sin';
      cuenta.set(a, (cuenta.get(a) || 0) + 1);
      if (e.v) viejos.set(a, (viejos.get(a) || 0) + 1);
    }
    if (estado.anio && !cuenta.has(estado.anio)) estado.anio = '';
    const anios = [...cuenta.keys()].filter((a) => a !== 'sin').sort();
    if (cuenta.has('sin')) anios.push('sin');
    const max = Math.max(1, ...cuenta.values());
    let html = '';
    let corte = false;
    for (const a of anios) {
      if (!corte && a !== 'sin' && +a >= 2023 && anios.some((x) => x !== 'sin' && +x <= 2022)) {
        html += '<span class="xm-corte" aria-hidden="true"><span>Plan nuevo</span></span>';
        corte = true;
      }
      const n = cuenta.get(a);
      const nv = viejos.get(a) || 0;
      const viejo = nv === n;
      const nombre = a === 'sin' ? 'Sin año' : a;
      html += `<button type="button" class="xm-barra" data-anio="${a}" aria-pressed="${estado.anio === a}"${viejo ? ' data-viejo' : ''}><span class="xm-barra-n">${n}<span class="vh"> ${n === 1 ? "examen" : "exámenes"}${viejo ? ", plan viejo," : nv ? `, ${nv} del plan viejo,` : ""} de</span></span><span class="xm-barra-col" style="--h: ${(n / max).toFixed(3)}">${nv ? `<span class="xm-barra-viejo" style="--v: ${(nv / n).toFixed(3)}"></span>` : ""}</span><span class="xm-barra-a">${a === 'sin' ? 'Sin año' : a}</span></button>`;
    }
    const caja = $('xmBarras');
    caja.innerHTML = html;
    caja.toggleAttribute('data-elegido', !!estado.anio);
    caja.closest('section').hidden = anios.length < 2;
    const elegida = estado.anio && caja.querySelector('[aria-pressed="true"]');
    if (elegida) caja.scrollLeft = elegida.offsetLeft - caja.clientWidth / 2;
    else if (estado.alFinal) { caja.scrollLeft = caja.scrollWidth; estado.alFinal = false; }
  };

  const orden = (x, y) => (y.f || `${y.a || 0}`).localeCompare(x.f || `${x.a || 0}`) || x.t.localeCompare(y.t, 'es');

  const pintar = () => {
    const base = D.examenes.filter((e) => pasa(e, true));
    barras(base);
    const lista = base.filter((e) => pasa(e)).sort(orden);
    const conMateria = !estado.m;
    $('xmLista').innerHTML = lista.slice(0, estado.ver).map((e) => fila(e, { conMateria })).join('');
    $('xmLista').removeAttribute('aria-busy');
    $('xmNada').hidden = lista.length > 0;
    const n = lista.length;
    $('xmCuenta').textContent = n ? `${n} ${n === 1 ? 'examen' : 'exámenes'}${estado.anio ? ` de ${estado.anio === 'sin' ? 'año desconocido' : estado.anio}` : ''}` : 'Ningún examen con estos filtros';
    const faltan = n - estado.ver;
    $('xmMas').hidden = faltan <= 0;
    $('xmMas').textContent = `Ver ${Math.min(POR_PAGINA, faltan)} más`;
    const q = new URLSearchParams();
    if (estado.m) q.set('materia', estado.m);
    if (estado.tipo) q.set('tipo', estado.tipo === 'p' ? 'parciales' : 'finales');
    if (estado.anio) q.set('anio', estado.anio);
    if (estado.q) q.set('tema', estado.q);
    if (estado.sol) q.set('resueltos', '1');
    if (estado.nuevo) q.set('plan', 'nuevo');
    const examen = new URLSearchParams(location.search).get('examen');
    if (examen) q.set('examen', examen);
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
  };

  const prensar = (botones, elegido) => botones.forEach((b) => b.setAttribute('aria-pressed', String(b === elegido)));

  const filtros = () => {
    const q = new URLSearchParams(location.search);
    estado.m = matPorSlug.has(q.get('materia')) ? q.get('materia') : '';
    estado.tipo = { parciales: 'p', finales: 'f' }[q.get('tipo')] || '';
    estado.anio = q.get('anio') || '';
    estado.q = q.get('tema') || '';
    estado.sol = q.get('resueltos') === '1';
    estado.nuevo = q.get('plan') === 'nuevo';
    $('xmMateria').value = estado.m;
    $('xmBuscar').value = estado.q;
    const tipos = [...document.querySelectorAll('[data-tipo]')];
    prensar(tipos, tipos.find((b) => b.dataset.tipo === estado.tipo));
    $('xmSol').setAttribute('aria-pressed', String(estado.sol));
    $('xmNuevo').setAttribute('aria-pressed', String(estado.nuevo));

    const desde0 = () => { estado.ver = POR_PAGINA; pintar(); };
    $('xmMateria').addEventListener('change', (ev) => { estado.m = ev.target.value; estado.anio = ''; estado.alFinal = true; desde0(); });
    let t = 0;
    $('xmBuscar').addEventListener('input', (ev) => { clearTimeout(t); t = setTimeout(() => { estado.q = ev.target.value.trim(); desde0(); }, 140); });
    tipos.forEach((b) => b.addEventListener('click', () => { estado.tipo = b.dataset.tipo; prensar(tipos, b); desde0(); }));
    $('xmSol').addEventListener('click', (ev) => { estado.sol = !estado.sol; ev.currentTarget.setAttribute('aria-pressed', String(estado.sol)); desde0(); });
    $('xmNuevo').addEventListener('click', (ev) => { estado.nuevo = !estado.nuevo; ev.currentTarget.setAttribute('aria-pressed', String(estado.nuevo)); desde0(); });
    $('xmBarras').addEventListener('click', (ev) => {
      const b = ev.target.closest('.xm-barra');
      if (!b) return;
      estado.anio = estado.anio === b.dataset.anio ? '' : b.dataset.anio;
      desde0();
      $('xmBarras').querySelector(`[data-anio="${estado.anio || b.dataset.anio}"]`)?.focus();
    });
    $('xmMas').addEventListener('click', () => {
      const antes = estado.ver;
      estado.ver += POR_PAGINA;
      pintar();
      $('xmLista').children[antes]?.querySelector('a')?.focus();
    });
  };
  // ----- Uploaded exams: they come from the service and open their sheets in a dialog -----
  const S = window.UTN_SERVICIO;
  const PDFJS = new URL('pdfjs-6.5.438/', document.currentScript?.src || location.href).href;
  const ES_FINAL = /final|global/i;
  const subidos = new Map();
  const deServicio = (x) => {
    const mat = matPorSlug.get(x.materia);
    if (!mat || !Array.isArray(x.hojas) || !x.hojas.length || (!x.fecha && !x.anio)) return null;
    const anio = x.fecha ? +x.fecha.slice(0, 4) : x.anio || null;
    const cuando = x.fecha ? fechaLinda(x.fecha) : `${x.cuando ? `${x.cuando.toLowerCase()} de ` : ''}${x.anio}`;
    return {
      id: x.id, m: mat.i, s: x.id, t: `${x.instancia}, ${cuando}`, g: x.instancia, k: ES_FINAL.test(x.instancia) ? 'f' : 'p', f: x.fecha || '', a: anio,
      te: Array.isArray(x.temas) ? x.temas : [], r: x.sol === 1 ? 1 : x.sol === 2 ? 2 : 0, v: anio && anio <= 2022 ? 1 : 0, sube: 'Lo subió un alumno', hojas: x.hojas,
    };
  };
  const sumarSubidos = (lista) => {
    for (const x of lista) {
      const e = deServicio(x);
      if (e && !subidos.has(e.id)) {
        subidos.set(e.id, e);
        D.examenes.push(e);
      }
    }
  };

  const ver = $('xmVer');
  const abrirExamen = (id) => {
    const e = subidos.get(id);
    if (!e) return false;
    const mat = D.materias[e.m];
    $('xmVerT').textContent = e.t;
    $('xmVerSub').textContent = `${mat.nombre}. ${e.r === 1 ? 'Con la resolución de la cátedra. ' : e.r === 2 ? 'Con una resolución no oficial. ' : ''}Lo subió un alumno.`;
    $('xmVerHojas').innerHTML = e.hojas.map((h, i) => `<li><img src="${esc(h.url)}" alt="Hoja ${i + 1} de ${e.hojas.length}" width="${+h.ancho || 1200}" height="${+h.alto || 1600}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async"></li>`).join('');
    if (!ver.open) ver.showModal();
    ver.scrollTop = 0;
    return true;
  };
  const cerrarExamen = () => ver.open && ver.close();
  $('xmLista').addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-ver]');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    const q = new URLSearchParams(location.search);
    q.set('examen', a.dataset.ver);
    if (abrirExamen(a.dataset.ver)) history.pushState({ examen: a.dataset.ver }, '', `${location.pathname}?${q}`);
  });
  const verUno = (id) => {
    const q = new URLSearchParams(location.search);
    q.set('examen', id);
    if (abrirExamen(id)) history.pushState({ examen: id }, '', `${location.pathname}?${q}`);
  };
  $('xmVerCerrar').addEventListener('click', () => history.state?.examen ? history.back() : cerrarExamen());
  ver.addEventListener('close', () => {
    if (new URLSearchParams(location.search).has('examen')) {
      const q = new URLSearchParams(location.search);
      q.delete('examen');
      history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    }
  });
  window.addEventListener('popstate', () => {
    const id = new URLSearchParams(location.search).get('examen');
    if (id) abrirExamen(id);
    else cerrarExamen();
  });

  // ----- Upload -----
  const BORRADOR = 'utn:examenes:borrador';
  const MAX_HOJAS = 20;
  const LADO = 2000;
  const anunciar = (t) => { $('xfAnuncio').textContent = ''; setTimeout(() => { $('xfAnuncio').textContent = t; }, 30); };
  const rovingInst = () => {
    const todos = [...document.querySelectorAll('#xfInst .ba-chip')];
    const elegido = todos.find((x) => x.getAttribute('aria-checked') === 'true') || todos[0];
    todos.forEach((x) => { x.tabIndex = x === elegido ? 0 : -1; });
  };
  const dlg = $('xmDlg');
  const f = { paso: 0, hecho: [false, false, false], hojas: [] };
  const inst = () => document.querySelector('#xfInst [aria-checked="true"]')?.dataset.v || '';
  const solElegida = () => +document.querySelector('input[name="xfSol"]:checked').value;
  const temasElegidos = () => [...document.querySelectorAll('#xfTemas [aria-pressed="true"]')].map((b) => b.dataset.v);
  const hoyLocal = () => {
    const h = new Date();
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  };
  const tituloSubido = () => {
    const i = inst() || 'Examen';
    if (!$('xfSinDia').checked && $('xfFecha').value) return `${i}, ${fechaLinda($('xfFecha').value)}`;
    if ($('xfSinDia').checked) return `${i}, ${$('xfCuatri').value ? `${$('xfCuatri').value.toLowerCase()} de ` : ''}${$('xfAnio').value}`;
    return i;
  };

  const guardar = () => {
    try {
      localStorage.setItem(BORRADOR, JSON.stringify({ m: $('xfMateria').value, i: inst(), fecha: $('xfFecha').value, sinDia: $('xfSinDia').checked, anio: $('xfAnio').value, cuatri: $('xfCuatri').value, sol: solElegida(), temas: temasElegidos(), tapado: $('xfTapado').checked }));
    } catch { /* private mode: no draft */ }
  };
  const recuperar = () => {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(BORRADOR) || 'null'); } catch { b = null; }
    if (!b || typeof b !== 'object') return;
    $('xfMateria').value = matPorSlug.has(b.m) ? b.m : '';
    document.querySelectorAll('#xfInst .ba-chip').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.v === b.i)));
    $('xfFecha').value = typeof b.fecha === 'string' ? b.fecha : '';
    $('xfSinDia').checked = !!b.sinDia;
    if ([...$('xfAnio').options].some((o) => o.value === b.anio)) $('xfAnio').value = b.anio;
    $('xfCuatri').value = [...$('xfCuatri').options].some((o) => o.value === b.cuatri) ? b.cuatri : '';
    const sol = document.querySelector(`input[name="xfSol"][value="${[0, 1, 2].includes(b.sol) ? b.sol : 0}"]`);
    if (sol) sol.checked = true;
    $('xfTapado').checked = !!b.tapado;
    $('xfAprox').hidden = !b.sinDia;
    $('xfFecha').disabled = !!b.sinDia;
    rovingInst();
    f.temasGuardados = Array.isArray(b.temas) ? b.temas : [];
  };

  const enlaceDe = (e) => (e.id ? `?examen=${encodeURIComponent(e.id)}` : `${D.materias[e.m].slug}/ej-${encodeURIComponent(e.s)}.html`);
  const repetido = () => {
    const caja = $('xfRepetido');
    const mat = matPorSlug.get($('xfMateria').value);
    const fecha = $('xfSinDia').checked ? '' : $('xfFecha').value;
    const i = norm(inst());
    if (!mat || (!fecha && !i)) { caja.hidden = true; return; }
    const iguales = D.examenes.filter((e) => e.m === mat.i && ((fecha && e.f === fecha) || (!fecha && i && $('xfSinDia').checked && String(e.a) === $('xfAnio').value && norm(e.t).startsWith(i))));
    if (!iguales.length) { caja.hidden = true; return; }
    const e = iguales[0];
    caja.innerHTML = `Ya está <a href="${enlaceDe(e)}" target="_blank" rel="noopener">${esc(e.t)}</a>${iguales.length > 2 ? ` y ${iguales.length - 1} más parecidos` : iguales.length === 2 ? ' y otro parecido' : ''}. Si el tuyo es otro tema o de otra comisión, seguí igual.`;
    caja.hidden = false;
  };

  const temasDeMateria = () => {
    const mat = matPorSlug.get($('xfMateria').value);
    const cuenta = new Map();
    if (mat) D.examenes.filter((e) => e.m === mat.i).forEach((e) => e.te.forEach((t) => cuenta.set(t, (cuenta.get(t) || 0) + 1)));
    const temas = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([t]) => t);
    const elegidos = new Set(f.temasGuardados || temasElegidos());
    f.temasGuardados = null;
    $('xfTemas').innerHTML = temas.map((t) => `<button type="button" class="ba-chip" data-v="${esc(t)}" aria-pressed="${elegidos.has(t)}">${esc(t)}</button>`).join('');
    $('xfTemasCampo').hidden = !temas.length;
  };

  const previa = () => {
    const mat = matPorSlug.get($('xfMateria').value);
    if (!mat) { $('xfPrevia').innerHTML = ''; return; }
    const fecha = !$('xfSinDia').checked ? $('xfFecha').value : '';
    $('xfPrevia').innerHTML = fila({ m: mat.i, s: 'previa', t: tituloSubido(), f: fecha, a: fecha ? +fecha.slice(0, 4) : +$('xfAnio').value, te: temasElegidos(), r: solElegida(), v: 0, sube: 'Lo subió un alumno' }, { conMateria: true, previa: true });
  };

  const error = (id, texto, campo) => {
    $(id).textContent = texto;
    if (campo) campo.setAttribute('aria-invalid', texto ? 'true' : 'false');
    return !texto;
  };
  const valida = (paso) => {
    if (paso === 0) {
      const a = error('xfMateriaError', $('xfMateria').value ? '' : 'Elegí la materia.', $('xfMateria'));
      const b = error('xfInstError', inst() ? '' : 'Elegí la instancia.');
      if (!b) $('xfInst').setAttribute('aria-invalid', 'true');
      const fecha = $('xfFecha').value;
      const c = $('xfSinDia').checked || error('xfFechaError', !fecha ? 'Poné la fecha o marcá «No sé el día».' : fecha > hoyLocal() || fecha < '2005-01-01' ? 'Esa fecha no puede ser.' : '', $('xfFecha'));
      if (!a) $('xfMateria').focus();
      else if (!b) document.querySelector('#xfInst .ba-chip[tabindex="0"]').focus();
      else if (!c) $('xfFecha').focus();
      return a && b && c;
    }
    if (paso === 1) {
      const ok = error('xfArchivosError', f.hojas.length ? '' : 'Sumá al menos una foto o el PDF.');
      if (!ok) $('xfArchivos').focus();
      return ok;
    }
    const ok = error('xfTapadoError', $('xfTapado').checked ? '' : 'Antes de subirlo, tapá nombres y legajos.', $('xfTapado'));
    if (!ok) $('xfTapado').focus();
    return ok;
  };

  const irA = (paso) => {
    f.paso = paso;
    document.querySelectorAll('.xm-paso').forEach((p) => { p.hidden = +p.dataset.paso !== paso; });
    document.querySelectorAll('#xmPasos button').forEach((b, i) => {
      if (i === paso) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.disabled = i > paso && !f.hecho.slice(0, i).every(Boolean);
      b.toggleAttribute('data-hecho', f.hecho[i] && i !== paso);
    });
    $('xfAtras').hidden = paso === 0;
    $('xfSeguir').textContent = paso === 2 ? 'Subir el examen' : 'Seguir';
    error('xfEnvioError', '');
    if (paso === 2) { temasDeMateria(); previa(); }
    const destino = document.querySelector(`.xm-paso[data-paso="${paso}"]`).querySelector(paso === 1 ? '#xfArchivos' : paso === 2 ? 'input[name="xfSol"]:checked' : '.mb-campo, select, input:not(.vh), button.ba-chip[tabindex="0"]');
    destino?.focus();
  };

  const hojas = () => {
    $('xfHojas').innerHTML = f.hojas.map((h, i) => `<li class="xm-hoja"><div class="xm-hoja-img">${h.pdf ? '<b>PDF</b>' : `<img src="${h.url}" alt="" style="transform: rotate(${h.giro}deg)${h.giro % 180 ? ' scale(.75)' : ''}">`}</div><span>${h.pdf ? esc(h.nombre) : `Hoja ${i + 1}`}</span><div class="xm-hoja-acc">${h.pdf ? '' : `<button type="button" data-acc="izq" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Mover la hoja ${i + 1} antes que la ${i}">Antes</button><button type="button" data-acc="girar" data-i="${i}" aria-label="Girar la hoja ${i + 1}">Girar</button>`}<button type="button" data-acc="sacar" data-i="${i}" aria-label="Sacar ${h.pdf ? 'el PDF' : `la hoja ${i + 1}`}">Sacar</button></div></li>`).join('');
  };
  const sumar = (archivos) => {
    const lista = [...archivos];
    const esPdf = (a) => a.type === 'application/pdf' || /\.pdf$/i.test(a.name);
    const esFoto = (a) => a.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(a.name);
    const pdfs = lista.filter(esPdf);
    const fotos = lista.filter((a) => !esPdf(a) && esFoto(a));
    const otros = lista.filter((a) => !esPdf(a) && !esFoto(a));
    if (pdfs.length && (fotos.length || pdfs.length > 1 || f.hojas.length)) return error('xfArchivosError', 'Subí un PDF solo o fotos, no los dos juntos.');
    if (pdfs[0] && pdfs[0].size > 50 * 1024 * 1024) return error('xfArchivosError', 'El PDF pasa de 50 MB.');
    if (f.hojas.some((h) => h.pdf) && fotos.length) return error('xfArchivosError', 'Ya hay un PDF. Sacalo para subir fotos.');
    if (f.hojas.length + fotos.length > MAX_HOJAS) return error('xfArchivosError', `Entran hasta ${MAX_HOJAS} fotos.`);
    if (!pdfs.length && !fotos.length) return error('xfArchivosError', 'Ese archivo no es una foto ni un PDF.');
    error('xfArchivosError', otros.length ? `${otros.map((a) => a.name).join(', ')} no ${otros.length === 1 ? 'es una foto ni un PDF y quedó' : 'son fotos ni PDF y quedaron'} afuera.` : '');
    pdfs.forEach((a) => f.hojas.push({ pdf: true, nombre: a.name, archivo: a }));
    fotos.forEach((a) => {
      const hoja = { url: URL.createObjectURL(a), giro: 0, nombre: a.name, archivo: a };
      f.hojas.push(hoja);
      createImageBitmap(a).then((b) => b.close(), () => {
        const i = f.hojas.indexOf(hoja);
        if (i < 0) return;
        f.hojas.splice(i, 1);
        URL.revokeObjectURL(hoja.url);
        hojas();
        error('xfArchivosError', `No se pudo leer ${a.name}. Si es HEIC, sacale una captura o pasala a JPG.`);
      });
    });
    hojas();
    anunciar(`${f.hojas.length} ${f.hojas.length === 1 ? 'archivo' : 'archivos'} listos`);
    return true;
  };

  // Each sheet drawn again on a canvas, as a JPEG at most LADO pixels long: the photo leaves without EXIF, GPS or the
  // camera's name, and a PDF page without its author.
  const comoJpeg = async (fuente, ancho, alto, giro = 0) => {
    const escala = Math.min(1, LADO / Math.max(ancho, alto));
    const w = Math.round(ancho * escala);
    const h = Math.round(alto * escala);
    const lienzo = document.createElement('canvas');
    const vuelta = giro % 180 !== 0;
    lienzo.width = vuelta ? h : w;
    lienzo.height = vuelta ? w : h;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.translate(lienzo.width / 2, lienzo.height / 2);
    ctx.rotate((giro * Math.PI) / 180);
    ctx.drawImage(fuente, -w / 2, -h / 2, w, h);
    for (const calidad of [0.82, 0.7, 0.55]) {
      const blob = await new Promise((listo) => lienzo.toBlob(listo, 'image/jpeg', calidad));
      if (blob && blob.size <= 2.8 * 1024 * 1024) return blob;
    }
    throw new Error('grande');
  };
  let pdfjsListo = null;
  const cargarPdfjs = () => {
    pdfjsListo ||= import(`${PDFJS}pdf.min.mjs`).then((m) => {
      m.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
      return m;
    });
    pdfjsListo.catch(() => { pdfjsListo = null; });
    return pdfjsListo;
  };
  const hojasJpeg = async (avance) => {
    const salida = [];
    const pdf = f.hojas.find((h) => h.pdf);
    if (pdf) {
      const pdfjs = await cargarPdfjs();
      const tarea = pdfjs.getDocument({
        data: new Uint8Array(await pdf.archivo.arrayBuffer()),
        isEvalSupported: false,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
        wasmUrl: `${PDFJS}wasm/`,
        cMapUrl: `${PDFJS}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${PDFJS}standard_fonts/`,
        iccUrl: `${PDFJS}iccs/`,
      });
      try {
        const doc = await tarea.promise;
        if (doc.numPages > MAX_HOJAS) throw new Error('paginas');
        for (let n = 1; n <= doc.numPages; n++) {
          avance(n, doc.numPages);
          const pagina = await doc.getPage(n);
          const base = pagina.getViewport({ scale: 1 });
          const vista = pagina.getViewport({ scale: Math.min(3, LADO / Math.max(base.width, base.height)) });
          const lienzo = document.createElement('canvas');
          lienzo.width = Math.ceil(vista.width);
          lienzo.height = Math.ceil(vista.height);
          await pagina.render({ canvas: lienzo, viewport: vista, background: '#ffffff' }).promise;
          salida.push(await comoJpeg(lienzo, lienzo.width, lienzo.height));
          pagina.cleanup();
        }
      } finally {
        tarea.destroy();
      }
      return salida;
    }
    for (const [i, h] of f.hojas.entries()) {
      avance(i + 1, f.hojas.length);
      let imagen;
      try {
        imagen = await createImageBitmap(h.archivo, { imageOrientation: 'from-image' });
      } catch {
        const e = new Error('foto');
        e.nombre = h.nombre;
        throw e;
      }
      try {
        salida.push(await comoJpeg(imagen, imagen.width, imagen.height, h.giro));
      } finally {
        imagen.close();
      }
    }
    return salida;
  };

  const MENSAJES = {
    'tope-ip': 'Ya subiste 10 exámenes en la última hora. Probá de nuevo más tarde.',
    hoja: 'Una de las hojas no se pudo leer. Sacala y sumala de nuevo.',
    hojas: `Entran hasta ${MAX_HOJAS} fotos.`,
    fecha: 'Revisá la fecha.',
    'muy-grande': 'Las hojas pesan demasiado juntas. Probá con menos.',
  };
  const enviar = async () => {
    const boton = $('xfSeguir');
    f.enviando = true;
    $('xmCerrar').disabled = true;
    boton.disabled = true;
    $('xfAtras').disabled = true;
    error('xfEnvioError', '');
    let jpgs;
    try {
      jpgs = await hojasJpeg((n, de) => { boton.textContent = `Preparando hoja ${n} de ${de}`; });
    } catch (e) {
      f.enviando = false;
      $('xmCerrar').disabled = false;
      boton.disabled = false;
      $('xfAtras').disabled = false;
      boton.textContent = 'Subir el examen';
      const texto = e.message === 'paginas' ? `El PDF tiene más de ${MAX_HOJAS} páginas.` : e.message === 'foto' ? `No se pudo leer ${e.nombre}. Si es HEIC, sacale una captura o pasala a JPG.` : 'No se pudo preparar el archivo. Probá con fotos.';
      error('xfEnvioError', texto);
      return;
    }
    boton.textContent = 'Subiendo…';
    const form = new FormData();
    form.set('materia', $('xfMateria').value);
    form.set('instancia', inst());
    if ($('xfSinDia').checked) {
      form.set('anio', $('xfAnio').value);
      if ($('xfCuatri').value) form.set('cuando', $('xfCuatri').value);
    } else form.set('fecha', $('xfFecha').value);
    form.set('sol', String(solElegida()));
    temasElegidos().forEach((t) => form.append('tema', t));
    jpgs.forEach((b, i) => form.append('hoja', b, `hoja-${i + 1}.jpg`));
    const r = await S.pedir('examen-subir', { form, espera: 120000 });
    f.enviando = false;
    $('xmCerrar').disabled = false;
    boton.disabled = false;
    $('xfAtras').disabled = false;
    if (!r.ok) {
      boton.textContent = 'Subir el examen';
      error('xfEnvioError', MENSAJES[r.error] || S.mensaje(r));
      return;
    }
    // It shows at once, with the sheets from this browser; a reload brings the stored ones.
    const fecha = $('xfSinDia').checked ? null : $('xfFecha').value;
    const urls = jpgs.map((b) => URL.createObjectURL(b));
    sumarSubidos([{ id: r.datos.id, materia: $('xfMateria').value, instancia: inst(), fecha, anio: fecha ? null : +$('xfAnio').value, cuando: fecha ? null : $('xfCuatri').value || null, sol: solElegida(), temas: temasElegidos(), hojas: urls.map((url) => ({ url, ancho: 1200, alto: 1600 })) }]);
    pintar();
    f.terminado = true;
    f.terminadoEn = Date.now();
    f.subido = r.datos.id;
    try { localStorage.removeItem(BORRADOR); } catch { /* nothing to clean */ }
    document.querySelectorAll('.xm-paso').forEach((p) => { p.hidden = true; });
    $('xmPasos').hidden = true;
    $('xfAtras').hidden = true;
    boton.textContent = 'Subir otro';
    $('xfHecho').hidden = false;
    $('xfHecho').focus();
  };

  const abrir = () => {
    if (!f.terminado) recuperar();
    const m = estado.m || $('xfMateria').value;
    if (m) $('xfMateria').value = m;
    dlg.showModal();
    irA(f.terminado ? 0 : f.paso);
    repetido();
  };
  const reiniciar = () => {
    f.hojas.forEach((h) => h.url && URL.revokeObjectURL(h.url));
    Object.assign(f, { paso: 0, hecho: [false, false, false], hojas: [], terminado: false });
    $('xmForm').reset();
    $('xfMateria').value = '';
    document.querySelectorAll('#xfInst .ba-chip').forEach((x) => x.setAttribute('aria-checked', 'false'));
    rovingInst();
    $('xfAprox').hidden = true;
    $('xfFecha').disabled = false;
    $('xfHecho').hidden = true;
    $('xmPasos').hidden = false;
    hojas();
    $('xfRepetido').hidden = true;
    $('xfTemas').innerHTML = '';
    f.temasGuardados = null;
  };

  const subida = () => {
    $('xmSubir').hidden = false;
    document.querySelector('[data-con-subida]').hidden = false;
    rovingInst();
    $('xfFecha').max = hoyLocal();
    const anioHoy = new Date().getFullYear();
    $('xfAnio').innerHTML = Array.from({ length: anioHoy - 2005 + 1 }, (_, i) => `<option>${anioHoy - i}</option>`).join('');
    $('xmSubir').addEventListener('click', abrir);
    document.querySelector('[data-subir]').addEventListener('click', abrir);
    $('xmCerrar').addEventListener('click', () => { if (!f.enviando) dlg.close(); });
    dlg.addEventListener('cancel', (ev) => { if (f.enviando) ev.preventDefault(); });
    for (const d of [dlg, ver]) {
      d.addEventListener('click', (ev) => {
        if (ev.target !== d || (d === dlg && f.enviando)) return;
        const r = d.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) d.close();
      });
    }
    // Enter in a field moves on instead of closing the dialog.
    $('xmForm').addEventListener('submit', (ev) => { ev.preventDefault(); $('xfSeguir').click(); });
    dlg.addEventListener('close', () => { if (f.terminado) reiniciar(); $('xmSubir').focus(); });
    const alCambiar = () => { guardar(); if (f.paso === 0) repetido(); if (f.paso === 2) previa(); };
    $('xmForm').addEventListener('input', alCambiar);
    $('xmForm').addEventListener('change', alCambiar);
    $('xfInst').addEventListener('click', (ev) => {
      const b = ev.target.closest('.ba-chip');
      if (!b) return;
      document.querySelectorAll('#xfInst .ba-chip').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      rovingInst();
      error('xfInstError', '');
      $('xfInst').removeAttribute('aria-invalid');
      guardar();
      repetido();
    });
    $('xfInst').addEventListener('keydown', (ev) => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) return;
      ev.preventDefault();
      const todos = [...document.querySelectorAll('#xfInst .ba-chip')];
      const i = todos.indexOf(document.activeElement);
      const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? todos.length - 1 : (i + (ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : todos.length - 1)) % todos.length;
      todos[j].focus();
      todos[j].click();
    });
    $('xfMateria').addEventListener('change', () => error('xfMateriaError', '', $('xfMateria')));
    $('xfFecha').addEventListener('change', () => error('xfFechaError', '', $('xfFecha')));
    $('xfSinDia').addEventListener('change', (ev) => { $('xfAprox').hidden = !ev.target.checked; $('xfFecha').disabled = ev.target.checked; error('xfFechaError', '', $('xfFecha')); });
    $('xfTemas').addEventListener('click', (ev) => {
      const b = ev.target.closest('.ba-chip');
      if (!b) return;
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
      guardar();
      previa();
    });
    $('xfTapado').addEventListener('change', () => error('xfTapadoError', '', $('xfTapado')));
    $('xfArchivos').addEventListener('change', (ev) => { sumar(ev.target.files); ev.target.value = ''; });
    const zona = $('xfSoltar');
    zona.addEventListener('dragover', (ev) => { ev.preventDefault(); zona.setAttribute('data-encima', ''); });
    zona.addEventListener('dragleave', () => zona.removeAttribute('data-encima'));
    zona.addEventListener('drop', (ev) => { ev.preventDefault(); zona.removeAttribute('data-encima'); sumar(ev.dataTransfer.files); });
    $('xfHojas').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-acc]');
      if (!b) return;
      const i = +b.dataset.i;
      if (b.dataset.acc === 'sacar') { const [h] = f.hojas.splice(i, 1); if (h.url) URL.revokeObjectURL(h.url); }
      if (b.dataset.acc === 'izq') f.hojas.splice(i - 1, 0, f.hojas.splice(i, 1)[0]);
      if (b.dataset.acc === 'girar') f.hojas[i].giro = (f.hojas[i].giro + 90) % 360;
      hojas();
      anunciar({ sacar: 'Hoja sacada', izq: `Ahora es la hoja ${i}`, girar: 'Hoja girada' }[b.dataset.acc]);
      const otro = $('xfHojas').querySelector(`button[data-acc="${b.dataset.acc}"][data-i="${b.dataset.acc === 'izq' ? i - 1 : i}"]`) || $('xfHojas').querySelector('button') || $('xfArchivos');
      (otro.disabled ? $('xfHojas').querySelector('button:not(:disabled)') : otro)?.focus();
    });
    $('xmPasos').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-ir]');
      if (b && !b.disabled) irA(+b.dataset.ir);
    });
    $('xfAtras').addEventListener('click', () => irA(f.paso - 1));
    $('xfVerlo').addEventListener('click', () => {
      const id = f.subido;
      dlg.close();
      verUno(id);
    });
    $('xfSeguir').addEventListener('click', () => {
      if (f.terminado) { if (Date.now() - f.terminadoEn < 800) return; reiniciar(); irA(0); return; }
      if (!valida(f.paso)) return;
      f.hecho[f.paso] = true;
      if (f.paso < 2) { irA(f.paso + 1); return; }
      enviar();
    });
  };

  fetch('_/examenes.json').then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }).then(async (d) => {
    D = d;
    D.materias.forEach((m, i) => { m.i = i; });
    matPorSlug = new Map(D.materias.map((m) => [m.slug, m]));
    filtros();
    pintar();
    if (!S?.hay) return;
    subida();
    const r = await S.pedir('examenes');
    if (r.ok && Array.isArray(r.datos?.examenes)) {
      sumarSubidos(r.datos.examenes);
      pintar();
      const id = new URLSearchParams(location.search).get('examen');
      if (id) abrirExamen(id);
    }
  }).catch(() => {
    D = { materias: [], examenes: [] };
    $('xmLista').removeAttribute('aria-busy');
    $('xmLista').innerHTML = '';
    $('xmAnios').hidden = true;
    $('xmFalla').hidden = false;
  });
})();
