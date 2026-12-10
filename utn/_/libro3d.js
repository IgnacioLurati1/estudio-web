// El Santo Libro in 3D: a spiral-bound notebook with hard covers, open on the table. Same paper, lights and coil as the
// summary of the home page. The sheets bend as they turn with quick_flipbook (libro/flipbook.mjs); the covers are solid
// boards that swing around the coil. Only a window of sheets around the open pages has a mesh; the rest are two blocks
// of paper, so a book of thousands of messages costs the same as one of ten. Each face is painted on a canvas by
// libro-hoja.js, and only the faces that can be seen keep a texture.
//
// Axes: x to the right (the coil at x = 0), y up (the table is the plane y = 0), z toward whoever looks. 1 unit = 100 mm.
// For the room around the book (aula3d.js):
//   Book: paper A4, 210 x 297 mm (ANCHO 2.1 x ALTO 2.97). Hard covers 213 x 301 mm, 3 mm thick (TAPA). It lies centered on
//   the origin: open it covers x -2.134..2.134 and z -1.505..1.505; closed, only x 0.004..2.134 (the front cover swings
//   over to the right). Height from y = 0 to 6 mm plus the paper (0.16 mm a sheet, at least 14 sheets: about 8 mm).
//   Camera: PerspectiveCamera, fov 30°, near 0.5, far 80. It looks at (cx, 0.041, 0) from straight in front (no turn
//   around y), tilted down 72° below the horizon for the open spread and 80° for one page (phones, writing, engraving):
//   position (cx, 0.041 + sin(e) d, cos(e) d). cx is 0 for the open spread, ±1.07 for one page, 1.07 for the closed book.
//   d is the closest distance at which the corners fit. Measured: open spread d = 6.22, camera at (0, 5.96, 1.92), the
//   same at 800 x 600 and 1280 x 720 (the canvas is wide, so the height decides); one page on a 390 x 780 phone d = 7.09,
//   camera at (±1.07, 7.03, 1.23). Seen from that high, behind the book there is mostly the table top. Since the pen
//   (below) went in, the framings of the book also keep the strip in front of it up to z = BIROME.z + 0.16, so the camera
//   sits a little further back than those measures; writing and engraving leave it out.
//   The canvas fills the window. While the writing panel is open, `hueco` is the part of the window it covers (on the
//   right, or the bottom half on a phone): the camera frames the free part with setViewOffset and the panel covers the
//   rest of the same picture.
// Pen: a generic crystal ballpoint, 150 × 8 mm (hexagonal clear barrel 8 mm across the flats, 133 long; white tip cone
// 13; brass point 2; blue end plug), no brand and no letters. It lies on a flat of the barrel on the plane y = 0, along x,
// in front of the right page (BIROME), turned a little. On a phone it follows the page on screen. A click on it is
// `alBirome`.
import * as T from './three/three.module.min.js';
import { FlipBook } from './libro/flipbook.mjs';
import { armarAula, gpuDeVerdad } from './aula3d.js';

const H = globalThis.window?.UTN_LIBRO_HOJA;
const ANCHO = 2.1;
const ALTO = 2.97;
const TAPA = { grueso: 0.03, ancho: ANCHO + 0.034, alto: ALTO + 0.04, x0: 0.004 };
const VENTANA = 6;
const MIN_HOJAS = 14;
const PASO = 0.0635;
const VUELTAS = Math.floor((ALTO - 0.08) / PASO);
const ELEVACION = { libro: 72, pagina: 80 };
// A press that moves more than UMBRAL px is not a tap. Pages turn with the arrows or a tap on a page, never dragging.
const UMBRAL = 12;
// Where the pen lies, its turn around y and how much it rises under the mouse (5 mm).
export const BIROME = { x: 1.0, z: 1.76, giro: 0.1, alza: 0.05 };

const suave = (x) => x * x * (3 - 2 * x);
const salida = (x) => 1 - (1 - x) ** 3;
const entre = (a, b, x) => Math.min(b, Math.max(a, x));

// The book's own flip: the same pages and bends, with each sheet at its real height (the stacks rest on the covers, the
// covers on the table) and a bend direction that follows the hand smoothly, so dragging back and forth never snaps the
// paper to the other side.
class Libro extends FlipBook {
  constructor() {
    super({ flipDuration: 0.5, yBetweenPages: 0.0008, pageSubdivisions: 20 });
    this.sentido = 1;
    this.inicio = 0;
    this.altura = () => 0;
  }
  flipPages() {
    const t = this.pages.length;
    const e = this._currentProgress % 1;
    const s = Math.floor(this._currentProgress);
    for (let r = 0; r < t; r++) {
      const a = this.pages[r];
      const l = s < r ? 0 : s > r ? 1 : e;
      a.flip(l, this.sentido || 1, 0);
      a.position.y = this.altura(this.inicio + r, l < 0.5 ? 0 : (l - 0.5) / 0.5) / this.scale.y;
    }
  }
}

// The pen, apart so the tests can measure it. Its parts go along y and the body turns to lie along x: a flat of the
// hexagon ends up underneath, on y = 0. `mapa` is the soft shadow's texture and `mapaBrillo` the glow's.
export function armarBirome(T, mapa = null, mapaBrillo = null) {
  const grupo = new T.Group();
  const cuerpo = new T.Group();
  cuerpo.rotation.z = -Math.PI / 2;
  const R = 0.04 / Math.cos(Math.PI / 6);
  const pieza = (geo, mat, y, nombre) => {
    const m = new T.Mesh(geo, mat);
    m.position.y = y;
    m.name = nombre;
    cuerpo.add(m);
    return m;
  };
  const brillo = new T.Color('#ffe45c');
  const barril = new T.MeshStandardMaterial({ color: '#e4edf4', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.4, depthWrite: false, flatShading: true, emissive: brillo, emissiveIntensity: 0 });
  const blanco = new T.MeshStandardMaterial({ color: '#f4f4ef', roughness: 0.45, emissive: brillo, emissiveIntensity: 0 });
  // Barrel from y -0.665 to 0.665, tip toward +y (+x once lying down), plug at the back: 1.50 from end to end.
  pieza(new T.CylinderGeometry(R, R, 1.33, 6), barril, 0, 'barril').renderOrder = 2;
  pieza(new T.CylinderGeometry(0.0135, 0.0135, 0.78, 10), new T.MeshStandardMaterial({ color: '#1b2f86', roughness: 0.3 }), 0.24, 'tinta');
  pieza(new T.CylinderGeometry(0.0135, 0.0135, 0.5, 10), new T.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.35, transparent: true, opacity: 0.7 }), -0.4, 'tubo').renderOrder = 1;
  pieza(new T.CylinderGeometry(0.009, 0.034, 0.13, 18), blanco, 0.73, 'punta');
  pieza(new T.CylinderGeometry(0.0015, 0.009, 0.022, 10), new T.MeshStandardMaterial({ color: '#c9a24c', roughness: 0.3, metalness: 0.85 }), 0.8, 'bolita');
  pieza(new T.CylinderGeometry(0.035, 0.034, 0.06, 18), new T.MeshStandardMaterial({ color: '#1f3a9e', roughness: 0.5 }), -0.66, 'tapon');
  grupo.add(cuerpo);
  cuerpo.position.y = 0.04;
  // Its shadow stays on the table when it rises.
  const sombra = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: mapa, transparent: true, depthWrite: false, opacity: 0.8 }));
  sombra.rotation.x = -Math.PI / 2;
  sombra.scale.set(1.75, 0.22, 1);
  sombra.position.set(0.05, 0.0012, 0.03);
  sombra.name = 'sombra';
  grupo.add(sombra);
  // Under the mouse, a soft yellow glow on the table around it, like a highlighter's.
  const halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: mapaBrillo, color: '#ffe45c', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2;
  halo.scale.set(1.95, 0.36, 1);
  halo.position.set(0.06, 0.0025, 0);
  halo.name = 'halo';
  halo.visible = false;
  grupo.add(halo);
  // What the mouse and the finger hit: wider than the pen, invisible.
  const blanco3d = new T.Mesh(new T.BoxGeometry(1.7, 0.3, 0.42), new T.MeshBasicMaterial({ visible: false }));
  blanco3d.position.y = 0.1;
  blanco3d.name = 'blanco';
  grupo.add(blanco3d);
  grupo.position.set(BIROME.x, 0, BIROME.z);
  grupo.rotation.y = BIROME.giro;
  return { grupo, cuerpo, barril, blanco, sombra, blanco3d, halo };
}

export async function armar(caja, fuente, avisar, { alBirome } = {}) {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)');
  const quieto = () => reducido.matches || document.documentElement.hasAttribute('data-quieto');
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const lienzo = renderer.domElement;
  lienzo.className = 'sl-lienzo';
  caja.append(lienzo);
  const angosta = () => caja.clientWidth < 620;
  // Faces in a phone are 768 wide: a third of the memory, and still sharp at that size.
  const TEX = angosta() ? 768 : 1024;
  const anis = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // What draws the frames (further down), here so nothing reaches them before they exist.
  let enVista = true;
  let cuadro = 0;
  let cuadros = 0;
  let previo = performance.now();
  let grabado = null;
  let bloqueado = false;

  const escena = new T.Scene();
  const camara = new T.PerspectiveCamera(30, 1, 0.5, 80);
  // The classroom around the book (aula3d.js), only with a real GPU: in software (Brave without hardware acceleration,
  // some old machines) the page keeps its light background.
  const aula = gpuDeVerdad(renderer.getContext()) ? armarAula(T, { noche: document.documentElement.dataset.tema === 'noche', liviana: angosta() }) : null;
  if (aula) {
    escena.add(aula.grupo, ...aula.luces);
    escena.background = aula.fondo;
    escena.fog = aula.niebla;
    camara.far = 160;
    caja.classList.add('sl-con-aula');
    renderer.shadowMap.enabled = !angosta();
  }
  // The book's own lights; with the room they only keep the paper white.
  const hemi = new T.HemisphereLight('#dfe8ff', '#0b1636', aula ? 0.5 : 1.4);
  escena.add(hemi);
  const sol = new T.DirectionalLight('#fff6e8', aula ? 0.9 : 2.2);
  sol.position.set(-4, 7, 5);
  escena.add(sol);
  const contra = new T.DirectionalLight('#9db8ff', aula ? 0 : 1.1);
  contra.position.set(5, 2, -4);
  escena.add(contra);

  const todo = new T.Group();
  escena.add(todo);

  // Paper and the edge of the stacks, as on the home page.
  const cantos = (() => {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#eef1f7';
    g.fillRect(0, 0, 32, 512);
    for (let y = 0; y < 512; y += 3) {
      g.fillStyle = y % 6 ? '#dfe4ee' : '#f7f9fc';
      g.fillRect(0, y, 32, 1);
    }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  })();
  const lado = new T.MeshStandardMaterial({ map: cantos, roughness: 0.95 });
  const papelArriba = new T.MeshStandardMaterial({ color: '#f3f5fa', roughness: 0.92 });

  const lienzoCara = () => {
    const c = document.createElement('canvas');
    c.width = TEX;
    c.height = Math.round((TEX * H.ALTO) / H.ANCHO);
    return c;
  };
  const material = (c) => {
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = anis;
    return new T.MeshStandardMaterial({ map: t, roughness: 0.9 });
  };

  // The covers: boards with thickness, blue on every side, the title outside the front one. Always there: the front one
  // swings over the coil from the right (closed) to the left (open).
  const tapa = new T.MeshStandardMaterial({ color: '#1f3a9e', roughness: 0.8 });
  const portada = (() => {
    const c = lienzoCara();
    const g = c.getContext('2d');
    H.pintar(g, H.preparar(g, { tipo: 'portada', lado: 'der' }));
    return material(c);
  })();
  const caja1 = new T.BoxGeometry(1, 1, 1);
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z.
  const tapaAtras = new T.Mesh(caja1, tapa);
  const tapaFrente = new T.Mesh(caja1, [tapa, tapa, portada, tapa, tapa, tapa]);
  const giro = new T.Group();
  giro.add(tapaFrente);
  todo.add(tapaAtras, giro);
  for (const t of [tapaAtras, tapaFrente]) t.scale.set(TAPA.ancho, TAPA.grueso, TAPA.alto);
  const tapas = [tapaAtras, tapaFrente, giro];

  const libro = new Libro();
  libro.scale.set(ANCHO, ANCHO, ALTO);
  todo.add(libro);

  // Blocks: the sheets before the window (left) and after it (right), on the covers.
  const pilaIzq = new T.Mesh(caja1, [lado, lado, papelArriba, lado, lado, lado]);
  const pilaDer = new T.Mesh(caja1, [lado, lado, papelArriba, lado, lado, lado]);
  todo.add(pilaIzq, pilaDer);

  // A soft shadow on the table.
  const sombra = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(6, 12, 30, .45)');
    r.addColorStop(1, 'rgba(6, 12, 30, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.001;
    return m;
  })();
  todo.add(sombra);

  const { grupo: birome, cuerpo, barril, blanco, sombra: sombraBirome, blanco3d, halo } = armarBirome(
    T,
    sombra.material.map,
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const g = c.getContext('2d');
      g.shadowColor = '#fff';
      g.shadowBlur = 16;
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(28, 27, 200, 10, 5);
      g.fill();
      return new T.CanvasTexture(c);
    })(),
  );
  todo.add(birome);
  // 0 resting, 1 under the mouse.
  let sobre = false;
  let alzar = 0;
  const rayo = new T.Raycaster();
  const ndc = new T.Vector2();
  const tocaBirome = (e) => {
    const r = lienzo.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    return rayo.intersectObject(blanco3d, false).length > 0;
  };
  // The closed book under the pointer: a tap opens it.
  const tocaLibro = (e) => {
    if (Math.round(p) !== 0 || girando) return false;
    const r = lienzo.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    return rayo.intersectObject(todo, true).length > 0;
  };
  // A page of the open book under the pointer: -1 on the left half of what is on screen (the left page of the spread, or
  // the left half of the page on a phone), 1 on the right half, 0 off the book or while writing.
  const tocaHoja = (e) => {
    if (Math.round(destino) < 1 || escribiendo || bloqueado) return 0;
    const r = lienzo.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    const toque = rayo.intersectObject(todo, true).find((t) => t.object !== sombra && !birome.getObjectById(t.object.id));
    if (!toque) return 0;
    const x = todo.worldToLocal(toque.point.clone()).x;
    const centro = angosta() ? (ladoFoco === 'izq' && Math.round(destino) > 1 ? -1 : 1) * (TAPA.x0 + TAPA.ancho / 2) : 0;
    return x < centro ? -1 : 1;
  };
  const ponerSobre = (s) => {
    if (s === sobre) return;
    sobre = s;
    lienzo.classList.toggle('sl-sobre-birome', s);
    pedir();
  };

  // The coil, along the spine, around the middle of the book's thickness.
  const aroMat = new T.MeshStandardMaterial({ color: '#dfe4ee', roughness: 0.35, metalness: 0.1 });
  let aro = null;
  const armarAro = (radio, centro) => {
    class Helice extends T.Curve {
      getPoint(u, out = new T.Vector3()) {
        const t = u * VUELTAS * Math.PI * 2;
        return out.set(radio * Math.sin(t), centro + radio * Math.cos(t), ALTO / 2 - 0.04 - (t / (Math.PI * 2)) * PASO);
      }
    }
    if (aro) {
      aro.geometry.dispose();
      todo.remove(aro);
    }
    aro = new T.Mesh(new T.TubeGeometry(new Helice(), VUELTAS * 20, 0.009, 6, false), aroMat);
    todo.add(aro);
  };

  const colores = () => {
    const noche = document.documentElement.dataset.tema === 'noche';
    sombra.material.opacity = noche ? 0.9 : 0.55;
    aula?.ponerNoche(noche);
    pedir();
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Faces. Face 0 is the outside of the cover and 1 its inside (both on the board). Face f >= 2 is paper page f - 1:
  // sheet k has page 2k + 1 in front (a right page) and 2k + 2 behind (a left one).
  const caraDe = (f) => {
    const ladoDe = f % 2 ? 'izq' : 'der';
    const pg = fuente.pagina(f - 1);
    return pg ? { tipo: 'pagina', lado: ladoDe, numero: f - 1, entradas: pg.entradas, clave: pg.clave } : { tipo: 'blanca', lado: ladoDe };
  };
  const clave = (c) => `${c.tipo}|${c.lado}|${c.numero ?? ''}|${c.clave ?? ''}`;

  // Blank sheets for faces nobody sees, one per side.
  const blancas = Object.fromEntries(['der', 'izq'].map((l) => {
    const c = lienzoCara();
    const g = c.getContext('2d');
    H.pintar(g, H.preparar(g, { tipo: 'blanca', lado: l }));
    return [l, material(c)];
  }));

  // Slots with their own canvas, reused: face -> { lienzo, mat, clave }.
  const ranuras = [];
  const enUso = new Map();
  const LIBRES = 8;
  const dibujarCara = (r, c) => {
    const g = r.lienzo.getContext('2d');
    H.pintar(g, H.preparar(g, c));
    r.mat.map.needsUpdate = true;
    r.clave = clave(c);
  };
  const ranura = (f) => {
    let r = enUso.get(f);
    if (!r) {
      r = ranuras.find((x) => x.cara === undefined);
      if (!r && ranuras.length < LIBRES) {
        const l = lienzoCara();
        r = { lienzo: l, mat: material(l) };
        ranuras.push(r);
      }
      if (!r) return null;
      r.cara = f;
      r.clave = '';
      enUso.set(f, r);
    }
    const c = caraDe(f);
    if (r.clave !== clave(c) && !r.grabando) dibujarCara(r, c);
    return r;
  };

  // ---------------------------------------------------------------------------------------------------------------
  // The book's state: p is the open spread, a number (3.4 means turning from 3 to 4). Spread 0 is the closed book; from
  // 0 to 1 the cover turns, and sheet k turns from k + 1 to k + 2. Spread s shows faces 2s - 1 and 2s.
  let hojas = MIN_HOJAS;
  let inicio = 0;
  let p = 0;
  // Closed until the Abrir button: messages arriving do not open it.
  let cerrado = true;
  let destino = 0;
  let esp = 0.0016;
  let papel = MIN_HOJAS * esp;
  const pliegoDePagina = (n) => (n <= 0 ? 0 : n % 2 ? (n + 1) / 2 : n / 2 + 1);
  const ultimaPagina = () => Math.max(1, fuente.paginas());
  const hasta = () => pliegoDePagina(ultimaPagina());
  const medidas = () => {
    hojas = Math.max(MIN_HOJAS, Math.ceil(ultimaPagina() / 2) + 4);
    esp = Math.min(0.0016, 0.6 / hojas);
    papel = hojas * esp;
  };
  medidas();
  // Height of sheet h, from its place on the right stack (l = 0) to its place on the left one (l = 1).
  libro.altura = (h, l) => {
    const der = TAPA.grueso + (hojas - 1 - h) * esp + esp / 2;
    const izq = TAPA.grueso + h * esp + esp / 2;
    return der + l * (izq - der);
  };
  const alto = () => 2 * TAPA.grueso + papel;

  const acomodarBloques = () => {
    const G = TAPA.grueso;
    const centro = G + papel / 2;
    tapaAtras.position.set(TAPA.x0 + TAPA.ancho / 2, G / 2, 0);
    giro.position.set(0, centro, 0);
    tapaFrente.position.set(TAPA.x0 + TAPA.ancho / 2, papel / 2 + G / 2, 0);
    giro.rotation.z = Math.PI * entre(0, 1, p);
    const izq = inicio;
    const der = Math.max(0, hojas - inicio - VENTANA);
    const hIzq = Math.max(0.0001, izq * esp);
    const hDer = Math.max(0.0001, der * esp);
    pilaIzq.scale.set(ANCHO - 0.02, hIzq, ALTO);
    pilaIzq.position.set(-ANCHO / 2, G + hIzq / 2, 0);
    pilaIzq.visible = izq > 0;
    pilaDer.scale.set(ANCHO - 0.02, hDer, ALTO);
    pilaDer.position.set(ANCHO / 2, G + hDer / 2, 0);
    pilaDer.visible = der > 0;
    const abierto = entre(0, 1, p);
    sombra.scale.set(TAPA.ancho * (1 + abierto) + 1.0, TAPA.alto + 1.0, 1);
    sombra.position.x = (TAPA.ancho / 2) * (1 - abierto);
    const grueso = Math.round(alto() * 100);
    if (aro?.userData.grueso !== grueso) {
      armarAro(alto() / 2 + 0.035, centro);
      aro.userData.grueso = grueso;
    }
  };

  // Puts the right materials on the sheets of the window and gives the faces nobody sees back their slots.
  const vestir = () => {
    const visibles = new Set();
    for (const s of [Math.floor(p), Math.ceil(p)]) for (let f = 2 * s - 3; f <= 2 * s + 2; f++) if (f >= 2 && f < 2 * hojas + 2) visibles.add(f);
    for (const [f, r] of enUso) {
      if (!visibles.has(f) && !r.grabando) {
        enUso.delete(f);
        r.cara = undefined;
      }
    }
    [...libro].forEach((pag, j) => {
      const hoja = inicio + j;
      for (const [f, indice] of [[2 * hoja + 2, 1], [2 * hoja + 3, 0]]) {
        const r = visibles.has(f) ? ranura(f) : null;
        pag.setPageMaterial(r ? r.mat : blancas[f % 2 ? 'izq' : 'der'], indice);
      }
    });
  };

  const ubicar = () => {
    inicio = entre(0, Math.max(0, hojas - VENTANA), Math.round(p) - 4);
    libro.inicio = inicio;
    libro.progress = entre(0, VENTANA, p - 1 - inicio);
    acomodarBloques();
    vestir();
    pedir();
  };

  libro.setPages(Array.from({ length: VENTANA * 2 }, (_, k) => blancas[k % 2 ? 'izq' : 'der']));
  // setPages puts its materials a few microtasks later; the real ones go after it.
  await new Promise((r) => setTimeout(r, 0));

  // ---------------------------------------------------------------------------------------------------------------
  // Camera. «libro»: the whole book. «pagina»: one page (phones, writing, engraving). The framing follows the book as
  // the cover opens; between framings the camera travels.
  const camActual = { pos: new T.Vector3(0, 8, 3), mira: new T.Vector3() };
  let camViaje = null;
  let foco = 'libro';
  let ladoFoco = 'der';
  const medida = { ancho: 1, alto: 1 };
  // The closest distance at which every corner fits on screen, found by halving.
  const prueba = new T.PerspectiveCamera();
  const punto = new T.Vector3();
  const encuadre = () => {
    const cerca = foco !== 'libro' || angosta();
    const elev = T.MathUtils.degToRad(cerca ? ELEVACION.pagina : ELEVACION.libro);
    const abierto = entre(0, 1, p);
    const izq = cerca && ladoFoco === 'izq' && p > 0.5;
    const x0 = cerca ? (izq ? -TAPA.ancho - TAPA.x0 : TAPA.x0) : -TAPA.ancho * abierto;
    const x1 = cerca ? (izq ? -TAPA.x0 : TAPA.x0 + TAPA.ancho) : TAPA.x0 + TAPA.ancho;
    const cx = (x0 + x1) / 2;
    const mira = new T.Vector3(cx, TAPA.grueso + papel / 2, 0);
    const puntos = [];
    for (const x of [x0, x1]) for (const z of [foco === 'libro' ? BIROME.z + 0.16 : TAPA.alto / 2, -TAPA.alto / 2]) for (const y of [0, alto()]) puntos.push([x, y, z]);
    prueba.fov = camara.fov;
    prueba.aspect = camara.aspect;
    prueba.updateProjectionMatrix();
    const cabe = (d) => {
      prueba.position.set(cx, mira.y + Math.sin(elev) * d, Math.cos(elev) * d);
      prueba.lookAt(mira);
      prueba.updateMatrixWorld();
      return puntos.every(([x, y, z]) => {
        punto.set(x, y, z).project(prueba);
        return Math.abs(punto.x) <= 0.95 && Math.abs(punto.y) <= 0.93 && punto.z < 1;
      });
    };
    let lejos = 60;
    let cerca2 = 1;
    for (let k = 0; k < 22; k++) {
      const d = (lejos + cerca2) / 2;
      if (cabe(d)) lejos = d;
      else cerca2 = d;
    }
    // With the room, the closed book is seen from lower and further, with the classroom behind; opening the cover
    // brings the camera down to read.
    const salon = aula && !angosta() ? 1 - abierto : 0;
    const e2 = T.MathUtils.lerp(elev, T.MathUtils.degToRad(26), salon);
    const d2 = lejos * T.MathUtils.lerp(1, 3.4, salon);
    const pos = new T.Vector3(cx, mira.y + Math.sin(e2) * d2, Math.cos(e2) * d2);
    // Looking past the book toward the blackboard, so the book sits low in the frame and the room fills the rest.
    return { pos, mira: mira.clone().add(new T.Vector3(0, 2.2 * salon, -7 * salon)), x0, x1 };
  };
  const mover = (inmediato) => {
    camViaje = inmediato || quieto() ? null : { desde: { pos: camActual.pos.clone(), mira: camActual.mira.clone() }, t: 0, dura: 0.7 };
    if (!camViaje) {
      const fin = encuadre();
      camActual.pos.copy(fin.pos);
      camActual.mira.copy(fin.mira);
    }
    pedir();
  };

  // The part of the window the writing panel covers, in px: where it is going and where it is now.
  const hueco = { der: 0, abajo: 0 };
  const huecoAhora = { der: 0, abajo: 0 };
  const aplicarHueco = () => {
    const w = Math.max(1, medida.ancho - huecoAhora.der);
    const h = Math.max(1, medida.alto - huecoAhora.abajo);
    camara.aspect = w / h;
    if (huecoAhora.der || huecoAhora.abajo) camara.setViewOffset(w, h, 0, 0, medida.ancho, medida.alto);
    else camara.clearViewOffset();
    camara.updateProjectionMatrix();
  };
  const acomodar = () => {
    medida.ancho = Math.max(1, caja.clientWidth);
    medida.alto = Math.max(1, caja.clientHeight);
    renderer.setSize(medida.ancho, medida.alto, false);
    aplicarHueco();
    mover(true);
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Turning. `ir` sets where to go; each frame moves p toward it. Far jumps land one spread before and turn the last.
  let girando = null;
  let escribiendo = false;
  // While writing, the page of the draft: it can move to the next page when the message grows.
  const alBorrador = () => {
    const f = fuente.lugarBorrador() + 1;
    const l = f % 2 ? 'izq' : 'der';
    if (pliegoDe(f) === Math.round(destino) && l === ladoFoco) return false;
    ladoFoco = l;
    ir(pliegoDe(f));
    return true;
  };
  // On a phone the book shows one page: 0 is the closed cover, n the paper page n. The inside of the cover is skipped.
  const paginaFoco = () => {
    const s = Math.round(destino);
    if (s <= 0) return 0;
    return ladoFoco === 'izq' && s > 1 ? 2 * s - 2 : 2 * s - 1;
  };
  const anunciar = () => {
    const s = Math.round(p);
    const una = angosta();
    const n = paginaFoco();
    avisar?.({ pliego: s, hasta: hasta(), lado: una ? (s > 1 ? ladoFoco : 'der') : '', antes: una ? n > (cerrado ? 0 : 1) : s > (cerrado ? 0 : 1), despues: una ? n < ultimaPagina() : s < hasta() });
  };
  const ir = (s, { inmediato = false, dura = 0 } = {}) => {
    const fin = entre(0, hasta(), Math.round(s));
    if (inmediato || quieto()) {
      if (fin >= 1) cerrado = false;
      p = destino = fin;
      girando = null;
      ubicar();
      anunciar();
      return;
    }
    if (!cerrado && fin < 1) {
      anunciar();
      return;
    }
    if (fin >= 1) cerrado = false;
    // From the closed book the cover opens first, at its own pace, and then the jump.
    if (Math.round(p) === 0 && fin > 1) {
      ir(1);
      setTimeout(() => ir(fin), 1650);
      return;
    }
    if (Math.abs(fin - p) > 1.5) {
      p = fin - Math.sign(fin - p);
      ubicar();
    }
    destino = fin;
    libro.sentido = Math.sign(fin - p) || libro.sentido;
    const tapa = Math.min(p, fin) < 1;
    girando = { desde: p, t: 0, dura: dura || (tapa ? 1.6 : 0.55 * Math.max(0.6, Math.abs(fin - p))) };
    pedir();
  };
  const pliegoDe = (f) => (f % 2 ? (f + 1) / 2 : f / 2);
  // Goes to page n on a phone: the camera moves to the other page of the spread, or the sheet turns.
  const aPagina = (n) => {
    const fin = entre(0, ultimaPagina(), n);
    const s = pliegoDePagina(fin);
    ladoFoco = fin > 1 && fin % 2 === 0 ? 'izq' : 'der';
    if (s !== Math.round(destino)) ir(s);
    mover();
    anunciar();
  };
  function paso(dir) {
    if (!angosta()) ir(Math.round(destino) + dir);
    else aPagina(paginaFoco() + dir);
  }

  // A tap opens the book, the pen's panel or turns the page toward the side tapped. Dragging does nothing.
  let arrastre = null;
  lienzo.addEventListener('pointerdown', (e) => {
    if (arrastre || bloqueado || e.button !== 0) return;
    arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, movido: false, birome: tocaBirome(e) };
    try {
      lienzo.setPointerCapture(e.pointerId);
    } catch {
      /* A pointer that is already gone. */
    }
  });
  lienzo.addEventListener('pointermove', (e) => {
    const a = arrastre;
    if (!a) {
      if (e.pointerType === 'mouse') {
        ponerSobre(tocaBirome(e));
        lienzo.classList.toggle('sl-sobre-libro', !sobre && (tocaLibro(e) || tocaHoja(e) !== 0));
      }
      return;
    }
    if (a.id !== e.pointerId) return;
    // A mouse that let go outside the window: nothing more is dragged.
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
      soltar(e, true);
      return;
    }
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) >= UMBRAL) a.movido = true;
  });
  function soltar(e, cancelar = e.type === 'pointercancel') {
    const a = arrastre;
    if (!a || a.id !== e.pointerId) return;
    arrastre = null;
    if (a.movido || cancelar || e.type !== 'pointerup') return;
    // A tap on the pen: the writing panel. On the closed book: open it. On a page: the next one toward that side.
    if (a.birome && tocaBirome(e)) alBirome?.();
    else if (tocaLibro(e)) {
      lienzo.classList.remove('sl-sobre-libro');
      abrirLibro();
    } else {
      const dir = tocaHoja(e);
      if (dir) paso(dir);
    }
  }
  lienzo.addEventListener('pointerup', (e) => soltar(e));
  lienzo.addEventListener('pointercancel', (e) => soltar(e, true));
  lienzo.addEventListener('lostpointercapture', (e) => soltar(e, true));
  lienzo.addEventListener('pointerleave', () => ponerSobre(false));

  // ---------------------------------------------------------------------------------------------------------------
  // Frames only when something changes: turning, dragging, engraving, the camera, size or theme. A still book
  // draws nothing, and nothing at all off screen or with the tab hidden (a phone's battery).
  const visible = () => enVista && !document.hidden;
  function pedir() {
    if (!cuadro && visible()) cuadro = requestAnimationFrame(dibujar);
  }
  function dibujar(ahora) {
    cuadro = 0;
    cuadros += 1;
    const dt = Math.max(0, Math.min(0.05, (ahora - previo) / 1000));
    previo = ahora;
    let sigue = false;
    if (girando) {
      girando.t = Math.min(1, girando.t + dt / girando.dura);
      p = T.MathUtils.lerp(girando.desde, destino, salida(girando.t));
      if (girando.t >= 1) {
        girando = null;
        p = destino;
        anunciar();
      } else sigue = true;
      ubicar();
    }
    // The panel's gap and the pen under the mouse, toward where they are going.
    if (huecoAhora.der !== hueco.der || huecoAhora.abajo !== hueco.abajo) {
      const k = quieto() ? 1 : 1 - Math.exp(-dt * 12);
      for (const l of ['der', 'abajo']) {
        huecoAhora[l] += (hueco[l] - huecoAhora[l]) * k;
        if (Math.abs(hueco[l] - huecoAhora[l]) < 0.5) huecoAhora[l] = hueco[l];
      }
      aplicarHueco();
      if (huecoAhora.der !== hueco.der || huecoAhora.abajo !== hueco.abajo) sigue = true;
    }
    const meta = sobre ? 1 : 0;
    if (alzar !== meta) {
      alzar = quieto() ? meta : entre(0, 1, alzar + (meta ? 1 : -1) * (dt / 0.16));
      if (alzar !== meta) sigue = true;
    }
    const k2 = suave(alzar);
    cuerpo.position.y = 0.04 + (quieto() ? 0 : BIROME.alza * k2);
    sombraBirome.material.opacity = 0.8 - 0.3 * k2;
    barril.emissiveIntensity = 0.9 * k2;
    blanco.emissiveIntensity = 0.3 * k2;
    halo.material.opacity = 0.55 * k2;
    halo.visible = k2 > 0;
    const fin = encuadre();
    aula?.enfocar(fin.pos.distanceTo(fin.mira));
    if (camViaje) {
      camViaje.t = Math.min(1, camViaje.t + dt / camViaje.dura);
      const k = suave(camViaje.t);
      camActual.pos.lerpVectors(camViaje.desde.pos, fin.pos, k);
      camActual.mira.lerpVectors(camViaje.desde.mira, fin.mira, k);
      if (camViaje.t >= 1) camViaje = null;
      else sigue = true;
    } else {
      camActual.pos.copy(fin.pos);
      camActual.mira.copy(fin.mira);
    }
    if (grabado) {
      const t = ahora - grabado.inicio;
      const g = grabado.ranura.lienzo.getContext('2d');
      H.pintar(g, grabado.plan, t >= grabado.plan.duracion ? Infinity : t);
      grabado.ranura.mat.map.needsUpdate = true;
      if (t >= grabado.plan.duracion) {
        const listo = grabado.listo;
        grabado.ranura.grabando = false;
        grabado.ranura.clave = clave(grabado.cara);
        grabado = null;
        listo();
      } else sigue = true;
    }
    camara.position.copy(camActual.pos);
    camara.lookAt(camActual.mira);
    // On a phone the pen lies in front of the page on screen.
    birome.position.x = angosta() ? camActual.mira.x : BIROME.x;
    renderer.render(escena, camara);
    caja.classList.add('sl-listo');
    if (sigue) pedir();
  }

  new ResizeObserver(acomodar).observe(caja);
  const volver = () => {
    previo = performance.now();
    pedir();
  };
  new IntersectionObserver(([e]) => {
    enVista = e.isIntersecting;
    volver();
  }).observe(caja);
  document.addEventListener('visibilitychange', volver);
  new MutationObserver(colores).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema', 'data-quieto'] });
  reducido.addEventListener('change', pedir);

  colores();
  acomodar();
  // The book starts closed on the desk and opens only with the Abrir button (ir to 1 or more); then it goes to the
  // last written page.
  const alFinal = () => {
    medidas();
    const n = Math.max(1, fuente.escritas());
    ladoFoco = n > 1 && n % 2 === 0 ? 'izq' : 'der';
    if (cerrado) return;
    ir(pliegoDePagina(n), { inmediato: true });
  };
  ir(0, { inmediato: true });
  // The Abrir button: the cover opens at its pace and then the last written page.
  const abrirLibro = () => {
    medidas();
    ir(pliegoDePagina(Math.max(1, fuente.escritas())));
  };

  // ---------------------------------------------------------------------------------------------------------------
  return {
    get pliego() {
      return Math.round(p);
    },
    hasta,
    ir,
    alFinal,
    abrir: abrirLibro,
    anunciar,
    anterior: () => paso(-1),
    siguiente: () => paso(1),
    // New messages or a new draft: thickness, window and faces.
    refrescar: () => {
      medidas();
      if (escribiendo && alBorrador()) mover();
      else if (Math.round(destino) > hasta()) ir(hasta());
      else ubicar();
    },
    // While writing, the page where the message goes comes close and shows the draft; false goes back to the book.
    escribir: (prendido) => {
      escribiendo = prendido;
      if (prendido) {
        foco = 'pagina';
        medidas();
        alBorrador();
      } else foco = 'libro';
      mover();
      ubicar();
    },
    // The message at `posicion` is engraved in its place on its page, with the camera close. Resolves when the ink is
    // dry.
    grabar: (posicion) =>
      new Promise((listo) => {
        medidas();
        const f = fuente.lugar(posicion) + 1;
        ladoFoco = f % 2 ? 'izq' : 'der';
        foco = 'pagina';
        ir(pliegoDe(f), { inmediato: Math.abs(pliegoDe(f) - p) > 1 });
        mover();
        const r = ranura(f);
        const cara = caraDe(f);
        const k = cara.entradas?.findIndex((e) => e.i === posicion) ?? -1;
        if (!r || quieto() || k < 0) {
          pedir();
          setTimeout(listo, 0);
          return;
        }
        // Until the ink starts, the page shows the messages that were already there.
        r.grabando = true;
        const g = r.lienzo.getContext('2d');
        const plan = H.preparar(g, { ...cara, anima: k });
        H.pintar(g, plan, 0);
        r.mat.map.needsUpdate = true;
        bloqueado = true;
        // The ink starts once the page has arrived and the camera is close.
        setTimeout(() => {
          grabado = {
            ranura: r,
            cara,
            plan,
            inicio: performance.now(),
            listo: () => {
              bloqueado = false;
              setTimeout(() => {
                foco = 'libro';
                mover();
              }, 900);
              listo();
            },
          };
          pedir();
        }, 750);
      }),
    // The part of the window the writing panel covers, in px ({ der, abajo }); zeros when it closes.
    hueco: ({ der = 0, abajo = 0 } = {}) => {
      hueco.der = Math.max(0, Math.min(medida.ancho * 0.7, der));
      hueco.abajo = Math.max(0, Math.min(medida.alto * 0.7, abajo));
      if (quieto()) {
        Object.assign(huecoAhora, hueco);
        aplicarHueco();
      }
      pedir();
    },
    // Width on screen, in px, of what the camera frames (the page while writing) once the panel is in place; the
    // writing panel sits right beside it.
    anchoEncuadre: () => {
      // Measured as it will be once open, also while the cover is still turning.
      const ahora = p;
      p = Math.max(1, destino);
      const fin = encuadre();
      p = ahora;
      const w = Math.max(1, medida.ancho - hueco.der);
      const h = Math.max(1, medida.alto - hueco.abajo);
      const c = new T.PerspectiveCamera(camara.fov, w / h, camara.near, camara.far);
      c.position.copy(fin.pos);
      c.lookAt(fin.mira);
      c.updateMatrixWorld();
      let a = Infinity;
      let b = -Infinity;
      for (const x of [fin.x0, fin.x1]) for (const z of [TAPA.alto / 2, -TAPA.alto / 2]) {
        const q = new T.Vector3(x, 0, z).project(c);
        a = Math.min(a, q.x);
        b = Math.max(b, q.x);
      }
      return ((b - a) / 2) * w;
    },
    // For the tests and the captures: the middle of the pen on screen, in page px.
    // For the tests: the middle of the closed book on screen, in page px.
    libro: () => {
      const r = lienzo.getBoundingClientRect();
      const c = new T.Vector3(TAPA.x0 + TAPA.ancho / 2, 0, 0).project(camara);
      return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
    },
    birome: () => {
      const r = lienzo.getBoundingClientRect();
      const c = new T.Vector3();
      birome.updateMatrixWorld(true);
      cuerpo.getWorldPosition(c);
      c.project(camara);
      return { x: r.left + ((c.x + 1) / 2) * r.width, y: r.top + ((1 - c.y) / 2) * r.height };
    },
    get sobreBirome() {
      return sobre;
    },
    // For the tests: the canvas of a face as it is painted now.
    lienzoDe: (f) => enUso.get(f)?.lienzo || null,
    // For the tests: the face drawn again without animation, on its same canvas (two canvases can round strokes
    // differently).
    estatica: (f) => {
      const r = enUso.get(f);
      if (r) dibujarCara(r, caraDe(f));
      return r?.lienzo || null;
    },
    // For the tests and the captures: the book at p, still.
    posar: (x) => {
      girando = null;
      camViaje = null;
      p = destino = entre(0, hasta(), x);
      ubicar();
    },
    get progreso() {
      return p;
    },
    // For the tests: whether each piece of the covers is on screen.
    tapas: () => tapas.map((o) => o.visible && o.parent !== null && (o.parent === todo || o.parent.parent === todo)),
    get giroTapa() {
      return giro.rotation.z;
    },
    get camara() {
      return { pos: camara.position.toArray(), mira: camActual.mira.toArray(), d: camara.position.distanceTo(camActual.mira) };
    },
    // For the tests: frames drawn so far.
    get cuadros() {
      return cuadros;
    },
    get grabando() {
      return Boolean(grabado);
    },
    pedir,
  };
}
