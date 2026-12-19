// Christmas decoration, only until December 30th 2026 (after that this file does nothing and can be removed from the
// pages). A string of lights hanging from the bar on every page, a Santa hat on the title of the home page and light
// snow over its hero. Its styles live in fiestas.css, loaded only while it runs. Nothing moves with «Sin animaciones»
// or reduced motion, and nothing prints.
(() => {
  const FIN = new Date(2026, 11, 31); // midnight at the start of the 31st: the 30th is the last day
  if (new Date() >= FIN) return;
  const d = document.documentElement;
  const yo = document.currentScript && document.currentScript.src;
  if (!yo) return;
  d.dataset.fiestas = '';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('fiestas.css', yo).href;
  // Nothing is drawn before its styles arrive: on a cold load the hat showed up as a huge black shape meanwhile.
  const estilos = new Promise((listo, fallo) => {
    css.onload = listo;
    css.onerror = fallo;
  });
  document.head.appendChild(css);

  const SVG = 'http://www.w3.org/2000/svg';
  const crear = (tag, attrs) => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const quieto = () => d.hasAttribute('data-quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The lights: one scallop of wire every ~84 px, with a bulb at its lowest point and two on its sides.
  const guirnalda = (barra) => {
    const caja = document.createElement('div');
    caja.className = 'fi-guirnalda';
    caja.setAttribute('aria-hidden', 'true');
    barra.appendChild(caja);
    let ancho = 0;
    const dibujar = () => {
      const w = Math.round(caja.clientWidth);
      if (!w || w === ancho) return;
      ancho = w;
      const n = Math.max(3, Math.round(w / 84));
      const paso = w / n;
      const svg = crear('svg', { width: w, height: 26, viewBox: `0 0 ${w} 26` });
      let cable = 'M0 1';
      const focos = [];
      for (let i = 0; i < n; i++) {
        const x0 = i * paso;
        cable += ` Q${x0 + paso / 2} 19 ${x0 + paso} 1`;
        // Points on the quadratic curve at t = .25, .5 and .75.
        for (const t of [0.25, 0.5, 0.75]) {
          const x = x0 + paso * t;
          const y = 2 * (1 - t) * t * 18 + 1;
          const giro = (0.5 - t) * -70;
          focos.push([x, y, giro]);
        }
      }
      svg.appendChild(crear('path', { d: cable, class: 'fi-cable' }));
      focos.forEach(([x, y, giro], i) => {
        const g = crear('g', { class: `fi-foco fi-c${i % 4}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${giro.toFixed(0)})` });
        g.style.animationDelay = `${((i * 0.37) % 2.4).toFixed(2)}s`;
        g.appendChild(crear('circle', { class: 'fi-halo', cx: 0, cy: 7, r: 7 }));
        g.appendChild(crear('rect', { class: 'fi-casquillo', x: -2, y: 0, width: 4, height: 3, rx: 0.8 }));
        g.appendChild(crear('ellipse', { class: 'fi-vidrio', cx: 0, cy: 7, rx: 3.1, ry: 4.6 }));
        svg.appendChild(g);
      });
      caja.replaceChildren(svg);
    };
    dibujar();
    new ResizeObserver(dibujar).observe(caja);
  };

  // A Santa hat on the «El Santo Resumen» of the home page.
  const gorro = (h1) => {
    const svg = crear('svg', { class: 'fi-gorro', viewBox: '0 0 100 80', 'aria-hidden': 'true' });
    svg.appendChild(crear('path', { class: 'fi-gorro-rojo', d: 'M14 62 C20 34 40 10 66 8 C80 7 90 16 92 30 C86 24 78 22 72 26 C68 38 76 52 84 60 Z' }));
    svg.appendChild(crear('path', { class: 'fi-gorro-sombra', d: 'M66 8 C80 7 90 16 92 30 C86 24 78 22 72 26 C70 18 68 12 66 8 Z' }));
    svg.appendChild(crear('rect', { class: 'fi-gorro-blanco', x: 6, y: 56, width: 84, height: 18, rx: 9, transform: 'rotate(-4 48 65)' }));
    svg.appendChild(crear('circle', { class: 'fi-gorro-blanco', cx: 91, cy: 32, r: 8.5 }));
    h1.prepend(svg);
  };

  // Light snow over the home page hero: few flakes, they stop while the hero is out of view or motion is off.
  const nieve = (heroe, h1) => {
    const lienzo = document.createElement('canvas');
    lienzo.className = 'fi-nieve';
    lienzo.setAttribute('aria-hidden', 'true');
    heroe.appendChild(lienzo);
    const ctx = lienzo.getContext('2d');
    if (!ctx) return;
    let copos = [];
    let w = 0;
    let h = 0;
    let visible = true;
    let cuadro = 0;
    let antes = 0;
    const medir = () => {
      const r = devicePixelRatio || 1;
      w = heroe.clientWidth;
      h = heroe.clientHeight;
      lienzo.width = Math.round(w * r);
      lienzo.height = Math.round(h * r);
      ctx.setTransform(r, 0, 0, r, 0, 0);
      const cuantos = Math.min(70, Math.round((w * h) / 16000));
      while (copos.length < cuantos) copos.push(nuevo(true));
      copos.length = cuantos;
    };
    const nuevo = (enCualquierLado) => ({
      x: Math.random() * w,
      y: enCualquierLado ? Math.random() * h : -6,
      r: 1 + Math.random() * 2.2,
      v: 14 + Math.random() * 22,
      fase: Math.random() * Math.PI * 2,
    });
    const correr = () => !quieto() && visible && !document.hidden;
    const paso = (t) => {
      cuadro = 0;
      if (!correr()) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      const dt = Math.min(0.05, antes ? (t - antes) / 1000 : 0);
      antes = t;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = d.dataset.tema === 'noche' ? '#fff' : getComputedStyle(h1).color;
      ctx.globalAlpha = d.dataset.tema === 'noche' ? 0.75 : 0.32;
      ctx.beginPath();
      for (const c of copos) {
        c.y += c.v * dt;
        c.fase += dt * 0.9;
        const x = c.x + Math.sin(c.fase) * 8;
        if (c.y > h + 6) Object.assign(c, nuevo(false));
        ctx.moveTo(x + c.r, c.y);
        ctx.arc(x, c.y, c.r, 0, Math.PI * 2);
      }
      ctx.fill();
      cuadro = requestAnimationFrame(paso);
    };
    const seguir = () => {
      if (cuadro || !correr()) return;
      antes = 0;
      cuadro = requestAnimationFrame(paso);
    };
    medir();
    new ResizeObserver(() => {
      medir();
      seguir();
    }).observe(heroe);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      seguir();
    }).observe(heroe);
    new MutationObserver(seguir).observe(d, { attributes: true, attributeFilter: ['data-quieto', 'data-tema'] });
    document.addEventListener('visibilitychange', seguir);
    seguir();
  };

  const armar = () => {
    document.querySelectorAll('header.barra').forEach(guirnalda);
    const h1 = document.getElementById('inTitulo');
    const heroe = document.querySelector('.in-heroe');
    if (h1) gorro(h1);
    if (heroe && h1) nieve(heroe, h1);
  };
  // Without its styles (they failed to load) the page goes without decoration.
  const empezar = () => estilos.then(armar, () => {});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar);
  else empezar();
})();
