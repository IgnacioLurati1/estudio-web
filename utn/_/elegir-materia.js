// Subject pickers you can type into. Every <select data-buscable> becomes a text field with a list that filters as you
// write («ana», «sistemas op», «am1», «bd»). The select stays in the page, hidden, and keeps being the source of truth:
// the page's own scripts read it, set it and listen to its change event as before. ARIA 1.2 combobox with a listbox.
(() => {
  'use strict';
  const PROTO = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const INDICE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  const VACIAS = new Set(['de', 'del', 'y', 'la', 'las', 'los', 'el', 'a', 'en', 'con', 'para']);
  const ROMANOS = { i: '1', ii: '2', iii: '3', iv: '4' };
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // What students write: initials, with the roman numeral as a digit (Análisis Matemático I: «am1», «ami»).
  const siglas = (texto) => {
    const palabras = norm(texto).split(' ').filter((p) => p && !VACIAS.has(p));
    const conNumero = palabras.map((p) => ROMANOS[p] || p[0]).join('');
    return [palabras.map((p) => p[0]).join(''), conNumero];
  };
  let n = 0;

  const armar = (sel) => {
    if (sel.dataset.buscableListo) return;
    sel.dataset.buscableListo = '1';
    n += 1;
    const id = sel.id || `elegir${n}`;
    const caja = document.createElement('div');
    caja.className = 'mb';
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.id = `${id}Buscar`;
    campo.className = 'mb-campo';
    campo.autocomplete = 'off';
    campo.spellcheck = false;
    campo.setAttribute('autocapitalize', 'off');
    campo.setAttribute('enterkeyhint', 'done');
    campo.setAttribute('role', 'combobox');
    campo.setAttribute('aria-autocomplete', 'list');
    campo.setAttribute('aria-expanded', 'false');
    const lista = document.createElement('ul');
    lista.id = `${id}Lista`;
    lista.className = 'mb-lista';
    lista.setAttribute('role', 'listbox');
    lista.hidden = true;
    campo.setAttribute('aria-controls', lista.id);
    const estado = document.createElement('p');
    estado.className = 'vh';
    estado.setAttribute('role', 'status');

    // The label points to the field. The select leaves the tab order and the accessibility tree.
    const etiqueta = sel.id && document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
    if (etiqueta) { etiqueta.htmlFor = campo.id; lista.setAttribute('aria-labelledby', etiqueta.id || (etiqueta.id = `${id}Rotulo`)); }
    else if (sel.getAttribute('aria-label')) { campo.setAttribute('aria-label', sel.getAttribute('aria-label')); lista.setAttribute('aria-label', sel.getAttribute('aria-label')); }
    sel.parentNode.insertBefore(caja, sel);
    caja.append(campo, lista, estado, sel);
    sel.classList.add('mb-oculto');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');

    // The options, read once: value, text, group and what a search matches against.
    const opciones = [...sel.options].map((o) => ({ v: o.value, t: o.textContent.trim(), g: o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '', n: norm(o.textContent), s: siglas(o.textContent) }));
    // «Elegí la materia» is a prompt, not a choice: it becomes the placeholder and never shows in the list.
    const indicacion = opciones[0] && opciones[0].v === '' && /^eleg/i.test(opciones[0].t) ? opciones.shift() : null;
    const vacia = opciones.find((o) => o.v === '');
    if (indicacion) campo.placeholder = indicacion.t;
    else if (vacia) campo.placeholder = vacia.t;

    let visibles = [];
    let activa = -1;
    const textoDe = (v) => opciones.find((o) => o.v === v)?.t ?? '';
    const mostrarElegida = () => { campo.value = sel.value === '' && (indicacion || vacia) ? '' : textoDe(sel.value); };

    const filtrar = (q) => {
      const t = norm(q);
      if (!t) return opciones;
      const partes = t.split(' ');
      const pegado = t.replace(/ /g, '');
      return opciones
        .map((o) => {
          const palabras = o.n.split(' ');
          let puntos = 0;
          if (o.s.includes(pegado)) puntos = 3;
          else if (partes.every((p) => palabras.some((w) => w.startsWith(p)))) puntos = 2;
          else if (partes.every((p) => o.n.includes(p))) puntos = 1;
          return [o, puntos];
        })
        .filter(([, p]) => p)
        .sort((a, b) => b[1] - a[1])
        .map(([o]) => o);
    };

    const pintar = (q) => {
      visibles = filtrar(q);
      const conGrupos = !norm(q);
      let grupo = null;
      let html = '';
      visibles.forEach((o, i) => {
        if (conGrupos && o.g && o.g !== grupo) { grupo = o.g; html += `<li class="mb-grupo" role="presentation">${o.g}</li>`; }
        html += `<li class="mb-op" role="option" id="${lista.id}-${i}" data-i="${i}" aria-selected="${o.v === sel.value}">${o.t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`;
      });
      lista.innerHTML = html || '<li class="mb-nada" role="presentation">No hay materias con ese nombre.</li>';
      estado.textContent = visibles.length ? `${visibles.length} ${visibles.length === 1 ? 'materia' : 'materias'}` : 'No hay materias con ese nombre.';
      activar(norm(q) && visibles.length ? 0 : visibles.findIndex((o) => o.v === sel.value));
    };

    const activar = (i) => {
      activa = i;
      lista.querySelectorAll('.mb-op').forEach((li) => li.classList.toggle('mb-activa', +li.dataset.i === i));
      const li = lista.querySelector(`[data-i="${i}"]`);
      if (li) { campo.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
      else campo.removeAttribute('aria-activedescendant');
    };

    const abrir = () => {
      if (!lista.hidden) return;
      lista.hidden = false;
      caja.classList.add('mb-abierta');
      campo.setAttribute('aria-expanded', 'true');
      pintar(campo.dataset.escrito === '1' ? campo.value : '');
    };
    const cerrar = () => {
      lista.hidden = true;
      caja.classList.remove('mb-abierta');
      campo.setAttribute('aria-expanded', 'false');
      campo.removeAttribute('aria-activedescendant');
      campo.dataset.escrito = '';
    };

    const elegir = (o) => {
      const antes = PROTO.get.call(sel);
      PROTO.set.call(sel, o.v);
      mostrarElegida();
      cerrar();
      if (antes !== o.v) {
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };

    // Leaving the field: an exact name counts as chosen, an empty field goes back to «all» (or the prompt), anything else
    // goes back to what was chosen.
    const confirmar = () => {
      if (lista.hidden && campo.dataset.escrito !== '1') return;
      const t = norm(campo.value);
      const exacta = opciones.find((o) => o.n === t);
      if (exacta) elegir(exacta);
      else if (!t && (vacia || indicacion)) elegir(vacia || { v: '' });
      else { mostrarElegida(); cerrar(); }
    };

    campo.addEventListener('focus', () => campo.select());
    campo.addEventListener('click', abrir);
    campo.addEventListener('input', () => { campo.dataset.escrito = '1'; if (lista.hidden) abrir(); else pintar(campo.value); });
    campo.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (lista.hidden) { abrir(); return; }
        if (!visibles.length) return;
        const paso = ev.key === 'ArrowDown' ? 1 : -1;
        activar(activa < 0 ? (paso > 0 ? 0 : visibles.length - 1) : Math.min(visibles.length - 1, Math.max(0, activa + paso)));
      } else if (ev.key === 'Enter') {
        if (!lista.hidden && visibles[activa]) { ev.preventDefault(); elegir(visibles[activa]); }
        else if (!lista.hidden) { ev.preventDefault(); confirmar(); }
      } else if (ev.key === 'Escape') {
        if (!lista.hidden) { ev.preventDefault(); ev.stopPropagation(); mostrarElegida(); cerrar(); }
      } else if (ev.key === 'Tab') {
        confirmar();
      } else if ((ev.key === 'Home' || ev.key === 'End') && !lista.hidden && ev.altKey) {
        ev.preventDefault();
        activar(ev.key === 'Home' ? 0 : visibles.length - 1);
      }
    });
    campo.addEventListener('blur', () => setTimeout(() => { if (!caja.contains(document.activeElement)) confirmar(); }, 0));
    // The list keeps the focus in the field: a press on an option chooses it without a blur in between.
    lista.addEventListener('pointerdown', (ev) => ev.preventDefault());
    lista.addEventListener('click', (ev) => {
      const li = ev.target.closest('.mb-op');
      if (li) elegir(visibles[+li.dataset.i]);
    });
    lista.addEventListener('pointermove', (ev) => {
      const li = ev.target.closest('.mb-op');
      if (li && +li.dataset.i !== activa) activar(+li.dataset.i);
    });
    document.addEventListener('pointerdown', (ev) => { if (!caja.contains(ev.target) && !lista.hidden) confirmar(); });

    // The page's scripts keep using the select: setting its value or index from code shows in the field, focus goes to the
    // field, and its error and disabled state are copied.
    Object.defineProperty(sel, 'value', { configurable: true, get() { return PROTO.get.call(this); }, set(v) { PROTO.set.call(this, v); mostrarElegida(); } });
    Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return INDICE.get.call(this); }, set(i) { INDICE.set.call(this, i); mostrarElegida(); } });
    sel.focus = (o) => campo.focus(o);
    const copiar = () => {
      ['aria-invalid', 'aria-describedby', 'aria-required'].forEach((a) => (sel.hasAttribute(a) ? campo.setAttribute(a, sel.getAttribute(a)) : campo.removeAttribute(a)));
      campo.disabled = sel.disabled;
    };
    new MutationObserver(copiar).observe(sel, { attributes: true, attributeFilter: ['aria-invalid', 'aria-describedby', 'aria-required', 'disabled'] });
    sel.addEventListener('change', mostrarElegida);
    copiar();
    mostrarElegida();
  };

  const todos = () => document.querySelectorAll('select[data-buscable]').forEach(armar);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todos);
  else todos();
})();
