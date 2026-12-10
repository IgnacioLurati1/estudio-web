// ingresar.html: the classroom of El Santo Libro (aula3d.js) behind the sign-in, seen from the back of the room
// toward the blackboard. Same requirement as the book: WebGL on a real GPU. Without it the page keeps its background.
// It moves like the notebook of Super CVG's sign-in: a slow sway. Paused while the tab is hidden; still with reduced
// motion.
import * as T from './three/three.module.min.js';
import { armarAula, gpuDeVerdad } from './aula3d.js';

const empezar = () => {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
  } catch {
    return;
  }
  if (!gpuDeVerdad(renderer.getContext())) {
    renderer.dispose();
    return;
  }
  const angosta = () => innerWidth < 620;
  const noche = () => document.documentElement.dataset.tema === 'noche';
  const caja = document.createElement('div');
  caja.className = 'cu-salon';
  caja.setAttribute('aria-hidden', 'true');
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = !angosta();
  caja.append(renderer.domElement);

  const escena = new T.Scene();
  const aula = armarAula(T, { noche: noche(), liviana: angosta() });
  escena.add(aula.grupo, ...aula.luces);
  // The same light the book adds over the room (libro3d.js), so both look alike.
  escena.add(new T.HemisphereLight('#dfe8ff', '#0b1636', 0.5));
  const sol = new T.DirectionalLight('#fff6e8', 0.9);
  sol.position.set(-4, 7, 5);
  escena.add(sol);
  escena.background = aula.fondo;
  escena.fog = aula.niebla;
  // Haze as in the book: the board, about 80 away, about as clear as from the book.
  aula.enfocar(30);

  // Standing at the back of the room, in the middle, at the eyes of someone standing (1650 over the floor), looking at
  // the board. Super CVG's notebook sways 9 degrees every 18 s; here the view drifts a few steps side to side, slower
  // (30 s), and breathes a little. It does not follow the mouse: that distracts from the form.
  const camara = new T.PerspectiveCamera(48, 1, 0.5, 160);
  const BASE = { x: 0, y: -7.5 + 16.5, z: 36 };
  const MIRA = { x: 0, y: 6, z: -58 };
  const reducido = matchMedia('(prefers-reduced-motion: reduce)');
  const quieto = () => reducido.matches || document.documentElement.hasAttribute('data-quieto');
  const inicio = performance.now();
  const onda = (t, periodo) => Math.sin((2 * Math.PI * t) / periodo);
  const ponerCamara = (ahora) => {
    const q = quieto();
    const t = q ? 0 : (ahora - inicio) / 1000;
    const vaiven = onda(t, 30);
    camara.position.set(BASE.x + 5 * vaiven, BASE.y + 0.3 * onda(t, 12), BASE.z - 2 * onda(t, 41));
    camara.lookAt(MIRA.x + 2 * vaiven, MIRA.y, MIRA.z);
  };
  const medir = () => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    // On a narrow screen the board would leave the frame: a wider view keeps it in.
    camara.fov = w / h < 0.9 ? 64 : 48;
    camara.updateProjectionMatrix();
  };

  let raf = 0;
  const cuadro = (ahora) => {
    raf = 0;
    ponerCamara(ahora);
    renderer.render(escena, camara);
    if (!quieto() && !document.hidden) raf = requestAnimationFrame(cuadro);
  };
  const pedir = () => {
    if (raf || document.hidden) return;
    raf = requestAnimationFrame(cuadro);
  };

  document.body.prepend(caja);
  document.documentElement.classList.add('con-salon');
  medir();
  ponerCamara(performance.now());
  renderer.render(escena, camara);
  requestAnimationFrame(() => caja.classList.add('listo'));
  pedir();
  addEventListener('resize', () => {
    medir();
    pedir();
  });
  document.addEventListener('visibilitychange', pedir);
  reducido.addEventListener('change', pedir);
  addEventListener('utn:tema', () => {
    aula.ponerNoche(noche());
    pedir();
  });
};

// After the page and its form: the room never delays signing in.
const luego = () => (window.requestIdleCallback ? requestIdleCallback(empezar, { timeout: 1500 }) : setTimeout(empezar, 200));
if (document.readyState === 'complete') luego();
else addEventListener('load', luego, { once: true });
