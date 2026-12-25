// El Santo Libro: the classroom around the book. The book rests on a student's desk in the third row of a UTN-like
// classroom, facing the blackboard; the room is quiet, warm and a little hazy so the book stays the protagonist.
// Static: built once, drawn only when the page asks. No animation, no downloads: boxes, cylinders and a lathe, merged
// by material, rows of desks and chairs as InstancedMesh, and four small textures painted into byte arrays.
//
// Axes and units as libro3d.js: x to the right, y up, z toward whoever looks; 1 unit = 100 mm. The top of the book's
// desk is the plane y = 0 and the book, centred on the origin, keeps x ±2.2, z ±1.6 and the halo behind it free.
//
// References (Wikimedia Commons, for proportions and colours only; not in the repo):
//  - «Buenos Aires - UBA - Aula Sociales.jpg» (CC BY-SA 3.0): high ceiling with beams, fluorescent tubes in rows,
//    ceiling fans, iron windows with a grid of panes along one wall, seats in rows.
//  - «Facultad de Humanidades y Artes (aula).jpg» (UNR, CC BY-SA 4.0): tables for two or more with black plastic
//    chairs, light stone tiles of about 400 mm, smooth light walls, fans.
//  - «Pizarrón del aula.jpg» (CC BY-SA 4.0): green board about 1200 × 3600 with a thin frame and a chalk tray, white
//    tiles below and cream paint above.
// Sizes used (mm): desk for two 1200 × 600 × 750 with a 25 top; chair seat at 450, back up to 850; board 1200 × 3600
// with its lower edge at 900; ceiling at 3000; windows 1800 × 1700 over a 1000 sill; door 900 × 2100; tiles up to
// 1000; floor tiles of 400; rows every 1500 and aisles of 1000; room 8000 × 10300. Mate 80 wide.

const PISO = -7.5;
const TECHO = PISO + 30;
const X0 = -40;
const X1 = 40;
const Z0 = -58;
const Z1 = 45;
const AZULEJO = PISO + 10;
const DINTEL = PISO + 27;
const PIZARRON = { ancho: 36, alto: 12, base: PISO + 9 };
const COLUMNAS = [-22, 0, 22];
const FILAS = [-30, -15, 0, 15, 30];
const VENTANAS = [-44, -20, 4, 28];
const VIGAS = [-33, -8, 17];
const LUZ_Z = [-45, -20.5, 4.5, 29];
const VENTILADORES = [[-11, -20.5], [11, -20.5], [-11, 4.5], [11, 4.5]];

// Day: sun through the windows on the left. Night: the tubes on, the windows dark. The haze starts «cerca» past the
// camera's distance to the book (see enfocar) and is full «lejos» past it: the desk stays sharp, the room fades.
const MODOS = {
  dia: { cielo: '#fff1dc', suelo: '#8c7660', hemi: 1.15, sol: '#ffe1b4', fuerza: 2.3, desde: [-10, 12, -3], fondo: '#d6cdbd', cerca: 3, lejos: 140, tubos: '#000000' },
  noche: { cielo: '#dde7ea', suelo: '#4a463f', hemi: 1, sol: '#f3f8f5', fuerza: 1.5, desde: [1.5, 14, 2.5], fondo: '#5c5a55', cerca: 3, lejos: 120, tubos: '#f2f8f6' },
};

// Small deterministic noise, so every visit paints the same classroom.
const azar = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x, y, s) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ruido = (x, y, s = 0) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y, s) => (ruido(x, y, s) + 0.5 * ruido(2 * x, 2 * y, s + 1) + 0.25 * ruido(4 * x, 4 * y, s + 2)) / 1.75;
const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Software WebGL (SwiftShader, llvmpipe, Microsoft Basic Render: Brave or Chrome with hardware acceleration off) draws
// a room this size at a few frames per second: then the page keeps its light background.
export function gpuDeVerdad(gl) {
  if (!gl) return false;
  const ext = gl.getExtension?.('WEBGL_debug_renderer_info');
  if (!ext) return true;
  const nombre = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(nombre);
}

export function armarAula(T, { noche = false, liviana = false } = {}) {
  const usados = new Set();
  const anotar = (x) => (usados.add(x), x);
  const grupo = new T.Group();
  grupo.name = 'aula';
  const color = new T.Color();
  const mano = new T.Object3D();

  // ---------------------------------------------------------------------------------------------------------------
  // Pieces: a box from its corners or a tube from its centre, painted with a vertex colour, then merged by material.
  const pintar = (g, hex) => {
    color.set(hex);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([color.r, color.g, color.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    return g;
  };
  const girar = (g, giro) => {
    if (giro?.x) g.rotateX(giro.x);
    if (giro?.z) g.rotateZ(giro.z);
    if (giro?.y) g.rotateY(giro.y);
    return g;
  };
  const bloque = (x0, y0, z0, x1, y1, z1, hex) => pintar(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex);
  const caja = (w, h, d, [x, y, z], hex, giro) => pintar(girar(new T.BoxGeometry(w, h, d), giro).translate(x, y, z), hex);
  const tubo = (r0, r1, largo, [x, y, z], hex, giro, lados = liviana ? 6 : 10) => pintar(girar(new T.CylinderGeometry(r0, r1, largo, lados), giro).translate(x, y, z), hex);
  const juntar = (lista) => {
    const partes = lista.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g));
    const out = new T.BufferGeometry();
    for (const nombre of Object.keys(partes[0].attributes)) {
      const tam = partes[0].attributes[nombre].itemSize;
      const a = new Float32Array(partes.reduce((s, p) => s + p.attributes[nombre].array.length, 0));
      let o = 0;
      for (const p of partes) {
        a.set(p.attributes[nombre].array, o);
        o += p.attributes[nombre].array.length;
      }
      out.setAttribute(nombre, new T.BufferAttribute(a, tam));
    }
    for (const g of new Set([...lista.filter(Boolean), ...partes])) g.dispose();
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return anotar(out);
  };
  const malla = (geo, mat, nombre) => {
    const m = new T.Mesh(geo, mat);
    m.name = nombre;
    grupo.add(m);
    return m;
  };
  const filas = (geo, mat, nombre, lugares) => {
    const m = new T.InstancedMesh(geo, mat, lugares.length);
    m.name = nombre;
    lugares.forEach(([x, y, z, giro = 0, tinte], i) => {
      mano.position.set(x, y, z);
      mano.rotation.set(0, giro, 0);
      mano.updateMatrix();
      m.setMatrixAt(i, mano.matrix);
      if (tinte) m.setColorAt(i, color.set(tinte));
    });
    m.computeBoundingBox();
    m.computeBoundingSphere();
    grupo.add(m);
    return m;
  };
  const lambert = (o) => anotar(new T.MeshLambertMaterial(o));

  // ---------------------------------------------------------------------------------------------------------------
  // Textures painted into bytes (no canvas: the same code runs in the tests).
  const textura = (w, h, pincel, repetir) => {
    const px = new Uint8Array(w * h * 4);
    pincel(px, w, h);
    const t = new T.DataTexture(px, w, h);
    t.colorSpace = T.SRGBColorSpace;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (repetir) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.needsUpdate = true;
    return anotar(t);
  };
  const poner = (px, o, r, g, b) => {
    px[o] = r;
    px[o + 1] = g;
    px[o + 2] = b;
    px[o + 3] = 255;
  };
  // Lightens (a > 0) or darkens (a < 0) one pixel.
  const marcar = (px, w, h, i, j, a) => {
    if (i < 0 || j < 0 || i >= w || j >= h) return;
    const o = (j * w + i) * 4;
    for (let k = 0; k < 3; k++) px[o + k] = a > 0 ? px[o + k] + (236 - px[o + k]) * a : px[o + k] * (1 + a);
  };
  const trazo = (px, w, h, x0, y0, x1, y1, a, grueso = 1, cortes = 0, s = 0) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const y = y0 + ((y1 - y0) * k) / n;
      if (cortes && ruido(k * 0.05, 0, s) < cortes) continue;
      for (let d = 0; d < grueso; d++) marcar(px, w, h, Math.round(x), Math.round(y + d), a);
    }
  };

  // The desk top: worn laminated wood, grain along the long side, a few scratches and the ring of a cup. The bottom
  // strip is the darker edge band: the sides of the top read only that strip.
  const BORDE = 0.03;
  const madera = textura(liviana ? 512 : 1024, liviana ? 256 : 512, (px, w, h) => {
    const borde = Math.round(h * BORDE);
    const k = w / 12;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4;
        if (j < borde) {
          const n = 0.92 + 0.08 * ruido(i * 0.2, j, 9);
          poner(px, o, 92 * n, 62 * n, 40 * n);
          continue;
        }
        const u = i / k;
        const v = (j - borde) / k;
        const g = v * 2.4 + fbm(u * 0.35, v * 0.9, 1) * 3 + Math.sin(u * 0.5) * 0.3;
        const figura = 0.5 + 0.5 * Math.sin(g * Math.PI * 2);
        const poro = ruido(u * 1.5, v * 140, 2);
        const t = 0.55 + 0.16 * (figura - 0.5) - 0.14 * (poro - 0.5) + 0.14 * (fbm(u * 0.2, v * 0.4, 3) - 0.5);
        const gasto = suave(0.5, 0.78, fbm(u * 0.32, v * 0.55, 5)) * 0.3;
        const r = 88 + (172 - 88) * t;
        const gg = 64 + (136 - 64) * t;
        const b = 46 + (102 - 46) * t;
        poner(px, o, r + (178 - r) * gasto, gg + (160 - gg) * gasto, b + (138 - b) * gasto);
      }
    }
    const r = azar(11);
    const top = h - borde;
    for (let n = 0; n < 70; n++) {
      const x = r() * w;
      const y = borde + r() * top;
      const ang = (r() - 0.5) * (r() < 0.7 ? 0.6 : 3);
      const largo = (0.15 + r() * 0.9) * k;
      trazo(px, w, h, x, y, x + Math.cos(ang) * largo, y + Math.sin(ang) * largo, 0.07 + r() * 0.12, 1, 0.3, n);
    }
    const cx = w * 0.83;
    const cy = borde + top * 0.3;
    const radio = 0.36 * k;
    for (let a = 0; a < Math.PI * 2; a += 0.5 / radio) {
      if (ruido(a * 3, 0, 21) < 0.35) continue;
      for (let d = 0; d < 2; d++) marcar(px, w, h, Math.round(cx + Math.cos(a) * (radio + d)), Math.round(cy + Math.sin(a) * (radio + d)), -0.12);
    }
  });

  // Stone tile floor (granito): two by two tiles of 400 mm, speckled, with the grout line.
  const piso = textura(256, 256, (px, w) => {
    for (let j = 0; j < w; j++) {
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4;
        if (i % 128 < 2 || j % 128 < 2) {
          poner(px, o, 146, 139, 128);
          continue;
        }
        const tinte = 0.95 + hash(i >> 7, j >> 7, 11) * 0.08;
        const h = hash(i, j, 12);
        if (h < 0.07) poner(px, o, 112, 104, 95);
        else if (h < 0.12) poner(px, o, 224, 217, 203);
        else if (h < 0.135) poner(px, o, 158, 118, 96);
        else poner(px, o, 186 * tinte, 177 * tinte, 162 * tinte);
      }
    }
  }, true);
  piso.repeat.set((X1 - X0) / 8, (Z1 - Z0) / 8);

  // Green board, wiped: broad hazes of chalk, the ghost of a plotted curve and its axes, the seams of the panels.
  const pizarron = textura(512, 256, (px, w, h) => {
    const r = azar(5);
    const manchas = Array.from({ length: 16 }, () => [r() * w, r() * h, 40 + r() * 110, 12 + r() * 26, 0.05 + r() * 0.12]);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let tiza = 0;
        for (const [cx, cy, rx, ry, a] of manchas) {
          const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2;
          if (d < 1) tiza += a * (1 - d) ** 2 * (0.4 + ruido(i * 0.04, j * 0.5, 3));
        }
        tiza = Math.min(0.42, tiza + 0.04 * ruido(i * 0.3, j * 0.3, 4));
        const seam = i % 128 === 0 ? 0.85 : 1;
        poner(px, (j * w + i) * 4, (46 + (214 - 46) * tiza) * seam, (82 + (222 - 82) * tiza) * seam, (67 + (210 - 67) * tiza) * seam);
      }
    }
    trazo(px, w, h, 80, 46, 80, 214, 0.16, 2, 0.35, 1);
    trazo(px, w, h, 62, 70, 290, 70, 0.16, 2, 0.35, 2);
    let antes = null;
    for (let x = 96; x <= 280; x += 3) {
      const y = 70 + 0.0042 * (x - 176) ** 2 + 18;
      if (antes) trazo(px, w, h, antes[0], antes[1], x, y, 0.14, 2, 0.4, x);
      antes = [x, y];
    }
    for (let a = 0.3; a < 4.6; a += 0.02) if (ruido(a * 4, 1, 7) > 0.4) marcar(px, w, h, Math.round(392 + Math.cos(a) * 52), Math.round(132 + Math.sin(a) * 52), 0.13);
  });

  // What the windows show: blurred trees and buildings low, sky above; at night, the city glow under a dark sky.
  const cielo = (claro) =>
    textura(4, 64, (px, w, h) => {
      for (let j = 0; j < h; j++) {
        const t = j / (h - 1);
        const c = claro
          ? t < 0.3 ? [150 + 60 * t, 162 + 50 * t, 146 + 70 * t] : [214 + 22 * t, 226 + 16 * t, 234 + 12 * t]
          : t < 0.2 ? [86 - 120 * t, 66 - 70 * t, 52 - 30 * t] : [26 - 12 * t, 32 - 12 * t, 48 - 10 * t];
        for (let i = 0; i < w; i++) poner(px, (j * w + i) * 4, ...c);
      }
    });
  const cielos = { dia: cielo(true), noche: cielo(false) };

  // ---------------------------------------------------------------------------------------------------------------
  // The room: floor, walls (tiles up to 1000 mm, cream paint above), ceiling with beams, sills.
  malla(anotar(new T.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, PISO, (Z0 + Z1) / 2)), lambert({ map: piso }), 'piso');

  const PINTURA = '#ecdfc2';
  const BLANCO = '#f0efe9';
  const GUARDA = '#8d8576';
  const muros = [
    bloque(X0, PISO, Z0 - 0.35, X1, AZULEJO, Z0, BLANCO),
    bloque(X0, AZULEJO, Z0 - 0.3, X1, TECHO, Z0 - 0.05, PINTURA),
    bloque(X0, PISO, Z1, X1, AZULEJO, Z1 + 0.35, BLANCO),
    bloque(X0, AZULEJO, Z1 + 0.05, X1, TECHO, Z1 + 0.3, PINTURA),
    bloque(X1, PISO, Z0, X1 + 0.35, AZULEJO, Z1, BLANCO),
    bloque(X1 + 0.05, AZULEJO, Z0, X1 + 0.3, TECHO, Z1, PINTURA),
    bloque(X0 - 0.35, PISO, Z0, X0, AZULEJO, Z1, BLANCO),
    bloque(X0, AZULEJO - 0.15, Z0 - 0.45, X1, AZULEJO, Z0 + 0.1, GUARDA),
    bloque(X0, AZULEJO - 0.15, Z1 - 0.1, X1, AZULEJO, Z1 + 0.45, GUARDA),
    bloque(X1 - 0.1, AZULEJO - 0.15, Z0, X1 + 0.45, AZULEJO, Z1, GUARDA),
    bloque(X0 - 1, TECHO, Z0 - 1, X1 + 1, TECHO + 0.3, Z1 + 1, '#efebe2'),
  ];
  let z = Z0;
  for (const c of VENTANAS) {
    muros.push(bloque(X0 - 0.3, AZULEJO, z, X0 - 0.05, TECHO, c - 9, PINTURA));
    muros.push(bloque(X0 - 0.3, DINTEL, c - 9, X0 - 0.05, TECHO, c + 9, PINTURA));
    muros.push(bloque(X0 - 0.4, AZULEJO, c - 9.3, X0 + 0.4, AZULEJO + 0.3, c + 9.3, '#c8bfae'));
    z = c + 9;
  }
  muros.push(bloque(X0 - 0.3, AZULEJO, z, X0 - 0.05, TECHO, Z1, PINTURA));
  if (!liviana) for (const v of VIGAS) muros.push(bloque(X0, TECHO - 2.2, v - 1.2, X1, TECHO, v + 1.2, '#e4ddcf'));
  malla(juntar(muros), lambert({ vertexColors: true }), 'paredes');

  // Glass, and the painted iron of the windows; the board's aluminium frame, tray, chalk and eraser.
  const vidrioMat = anotar(new T.MeshBasicMaterial({ map: cielos.dia }));
  malla(juntar(VENTANAS.map((c) => new T.PlaneGeometry(18, DINTEL - AZULEJO).rotateY(Math.PI / 2).translate(X0 - 0.18, (AZULEJO + DINTEL) / 2, c))), vidrioMat, 'vidrios');

  const HIERRO = '#878c84';
  const ALUMINIO = '#b4b6b2';
  const marcos = [];
  for (const c of VENTANAS) {
    const y0 = AZULEJO;
    const y1 = DINTEL;
    marcos.push(bloque(X0 - 0.3, y0, c - 9, X0, y0 + 0.5, c + 9, HIERRO), bloque(X0 - 0.3, y1 - 0.5, c - 9, X0, y1, c + 9, HIERRO));
    marcos.push(bloque(X0 - 0.3, y0, c - 9, X0, y1, c - 8.5, HIERRO), bloque(X0 - 0.3, y0, c + 8.5, X0, y1, c + 9, HIERRO));
    for (const dz of [-3, 3]) marcos.push(bloque(X0 - 0.28, y0, c + dz - 0.15, X0 - 0.02, y1, c + dz + 0.15, HIERRO));
    for (const dy of liviana ? [11.5] : [5.8, 11.5]) marcos.push(bloque(X0 - 0.28, y0 + dy - 0.15, c - 9, X0 - 0.02, y0 + dy + 0.15, c + 9, HIERRO));
  }
  const P = PIZARRON;
  const pz = Z0 + 0.05;
  marcos.push(
    bloque(-P.ancho / 2 - 0.4, P.base + P.alto, pz, P.ancho / 2 + 0.4, P.base + P.alto + 0.4, pz + 0.2, ALUMINIO),
    bloque(-P.ancho / 2 - 0.4, P.base - 0.4, pz, -P.ancho / 2, P.base + P.alto, pz + 0.2, ALUMINIO),
    bloque(P.ancho / 2, P.base - 0.4, pz, P.ancho / 2 + 0.4, P.base + P.alto, pz + 0.2, ALUMINIO),
    bloque(-P.ancho / 2 - 0.4, P.base - 0.5, pz, P.ancho / 2 + 0.4, P.base, pz + 0.9, ALUMINIO),
    bloque(-6, P.base, pz + 0.3, -4.6, P.base + 0.35, pz + 0.85, '#3b3a38'),
    bloque(-6, P.base + 0.35, pz + 0.3, -4.6, P.base + 0.55, pz + 0.85, '#8b6b4a'),
    caja(0.8, 0.1, 0.1, [3, P.base + 0.05, pz + 0.55], '#f2f0ea', { y: 0.2 }),
    caja(0.5, 0.1, 0.1, [8.5, P.base + 0.05, pz + 0.5], '#f2f0ea', { y: -0.4 }),
  );
  malla(juntar(marcos), lambert({ vertexColors: true }), 'marcos');
  malla(anotar(new T.PlaneGeometry(P.ancho, P.alto).translate(0, P.base + P.alto / 2, pz + 0.03)), lambert({ map: pizarron }), 'pizarron');

  // ---------------------------------------------------------------------------------------------------------------
  // Desks for two, in rows, and their chairs. The book's desk is the one at the origin, square to the room.
  const r = azar(3);
  const bancos = [];
  for (const fz of FILAS) for (const cx of COLUMNAS) if (!liviana || fz <= 0) bancos.push([cx, fz]);
  const tapaGeo = anotar(new T.BoxGeometry(12, 0.25, 6).translate(0, -0.125, 0));
  const uv = tapaGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (i >= 8 && i < 12) uv.setY(i, BORDE + 0.01 + uv.getY(i) * (1 - BORDE - 0.01));
    else uv.setY(i, BORDE / 2);
  }
  const tonos = ['#ffffff', '#f2e6d8', '#e9ddd0', '#fff4ea'];
  const lugares = bancos.map(([x, fz]) => (x || fz ? [x + (r() - 0.5) * 0.6, 0, fz + (r() - 0.5) * 0.8, (r() - 0.5) * 0.06, tonos[Math.floor(r() * 4)]] : [0, 0, 0, 0, '#ffffff']));
  const tapas = filas(tapaGeo, anotar(new T.MeshStandardMaterial({ map: madera, roughness: 0.62, metalness: 0 })), 'tapas', lugares);
  tapas.receiveShadow = !liviana;

  const PATA = '#2e3032';
  const estructura = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) estructura.push(bloque(sx * 5.75 - 0.15, PISO, sz * 2.75 - 0.15, sx * 5.75 + 0.15, -0.25, sz * 2.75 + 0.15, PATA));
  estructura.push(bloque(-5.6, -3.3, -2.8, 5.6, -0.25, -2.65, PATA), bloque(-5.6, -1.75, -2.6, 5.6, -1.65, 0.6, PATA));
  for (const sx of [-1, 1]) estructura.push(bloque(sx * 5.75 - 0.15, PISO + 0.8, -2.6, sx * 5.75 + 0.15, PISO + 1.1, 2.6, PATA));
  filas(juntar(estructura), lambert({ vertexColors: true }), 'estructuras', lugares);

  const silla = [bloque(-2.1, -3.1, -2, 2.1, -2.95, 2, '#ffffff'), caja(4, 2.4, 0.15, [0, -0.25, 2.1], '#ffffff', { x: 0.12 })];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) silla.push(tubo(0.1, 0.1, -3.1 - PISO, [sx * 1.8, (PISO - 3.1) / 2, sz * 1.75], '#3a3a3a'));
    silla.push(tubo(0.09, 0.09, 1.6, [sx * 1.6, -2.2, 2.05], '#3a3a3a'));
  }
  // A red one here and there, as in the photos; never right in front of the book, where it would pull the eye.
  const colores = ['#2b2c2e', '#3f4246', '#55595e', '#2b2c2e', '#6e433b'];
  const sillas = [];
  for (const [x, fz] of bancos) for (const sx of [-1, 1]) sillas.push([x + sx * 3 + (r() - 0.5) * 0.8, 0, fz + 4.7 + r() * 0.9, (r() - 0.5) * 0.5, colores[Math.floor(r() * (x === 0 && fz >= -15 ? 3 : 5))]]);
  filas(juntar(silla), lambert({ vertexColors: true }), 'sillas', sillas);

  // A soft shadow on the floor under each desk and its chairs, so nothing floats.
  const sombraTex = textura(64, 64, (px, w) => {
    for (let j = 0; j < w; j++) {
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4;
        const a = suave(0, 0.32, Math.min(i, w - 1 - i, j, w - 1 - j) / w);
        px[o] = px[o + 1] = px[o + 2] = 0;
        px[o + 3] = 120 * a;
      }
    }
  });
  sombraTex.colorSpace = T.NoColorSpace;
  filas(
    anotar(new T.PlaneGeometry(13.5, 13).rotateX(-Math.PI / 2).translate(0, PISO + 0.03, 2.4)),
    anotar(new T.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false })),
    'sombras',
    lugares.map(([x, , z, giro]) => [x, 0, z, giro]),
  );

  // ---------------------------------------------------------------------------------------------------------------
  // The rest of the furniture: teacher's desk and chair, door, and (full version) a clock without numbers, a bin
  // and a cork board at the back.
  const muebles = [
    bloque(4.5, -0.4, -51.75, 19.5, 0, -44.25, '#6a4831'),
    bloque(4.7, PISO, -51.5, 9.2, -0.4, -44.5, '#7b563a'),
    bloque(19, PISO, -51.5, 19.3, -0.4, -44.5, '#7b563a'),
    bloque(9.2, -5, -44.7, 19, -0.4, -44.5, '#7b563a'),
    bloque(X1 - 0.35, PISO, -54.6, X1, PISO + 21.6, -44.4, '#d9d2c2'),
    bloque(X1 - 0.45, PISO, -54, X1 - 0.3, PISO + 21, -45, '#7f8f84'),
    bloque(X1 - 0.75, PISO + 10, -53.4, X1 - 0.45, PISO + 10.25, -52.4, '#b0b0aa'),
    bloque(12, -3.1, -55.2, 16, -2.9, -51.4, '#2b2c2e'),
    bloque(12, -2.9, -55.4, 16, 0.4, -55.2, '#2b2c2e'),
    tubo(0.15, 0.15, 4.4, [14, -5.3, -53.3], '#2b2c2e'),
  ];
  // The clock's hands at 10:08, each one starting at the centre of the face: a box turned by its angle (clockwise from
  // 12) with its middle half its length out along it. Hour hand short and wide, minute hand long and thin, a cap over
  // both.
  const agujas = () => {
    const C = [0, 17.5];
    const aguja = (largo, ancho, horario, z) => {
      const a = (horario * Math.PI) / 180;
      return caja(ancho, largo, 0.06, [C[0] + (largo / 2) * Math.sin(a), C[1] + (largo / 2) * Math.cos(a), Z0 + z], '#2b2b2b', { z: -a });
    };
    return [aguja(0.85, 0.14, 304, 0.5), aguja(1.3, 0.08, 48, 0.54), tubo(0.13, 0.13, 0.08, [C[0], C[1], Z0 + 0.58], '#2b2b2b', { x: Math.PI / 2 }, 12)];
  };
  if (!liviana) {
    muebles.push(
      tubo(1.75, 1.75, 0.3, [0, 17.5, Z0 + 0.2], '#3a3937', { x: Math.PI / 2 }, 24),
      tubo(1.55, 1.55, 0.3, [0, 17.5, Z0 + 0.3], '#f1ede3', { x: Math.PI / 2 }, 24),
      ...agujas(),
      tubo(1.3, 1.1, 3.5, [22, PISO + 1.75, -47], '#40586a'),
      bloque(-15, 3, Z1 - 0.2, 15, 13, Z1 + 0.05, '#b2895c'),
    );
  }
  malla(juntar(muebles), lambert({ vertexColors: true }), 'muebles');

  // Fluorescent fittings in rows along the room, and (full version) four ceiling fans.
  const luzLugares = [];
  for (const lz of liviana ? LUZ_Z.slice(0, 3) : LUZ_Z) for (const cx of COLUMNAS) luzLugares.push([cx, TECHO, lz]);
  filas(anotar(new T.BoxGeometry(1.6, 0.5, 12.5).translate(0, -0.26, 0)), lambert({ color: '#f1efe8' }), 'artefactos', luzLugares);
  const tubos = juntar([-0.4, 0.4].map((dx) => tubo(0.13, 0.13, 12, [dx, -0.6, 0], '#ffffff', { x: Math.PI / 2 }, 6)));
  const tubosMat = lambert({ color: '#dcdfdc', emissive: '#000000' });
  filas(tubos, tubosMat, 'tubos', luzLugares);

  if (!liviana) {
    const aspa = (k) => caja(6.2, 0.06, 1.25, [0, 0, 0], '#e6e1d6', { x: 0.12 }).translate(3.8, 0, 0).rotateY((k * Math.PI * 2) / 3).translate(0, -4.3, 0);
    const ventilador = juntar([tubo(0.12, 0.12, 4, [0, -2, 0], '#e6e1d6'), tubo(0.9, 0.7, 0.7, [0, -4.3, 0], '#e6e1d6'), aspa(0), aspa(1), aspa(2)]);
    filas(ventilador, lambert({ vertexColors: true }), 'ventiladores', VENTILADORES.map(([x, vz], i) => [x, TECHO, vz, i * 0.7]));
  }

  // Daylight through the windows, on the floor: the shape of each window along the sun's direction.
  const sol0 = new T.Vector3(...MODOS.dia.desde).normalize();
  const manchas = new T.BufferGeometry();
  const vert = [];
  for (const c of VENTANAS) {
    const pie = (y, zz) => {
      const k = (y - PISO) / sol0.y;
      return [X0 - sol0.x * k, PISO + 0.04, zz - sol0.z * k];
    };
    const a = pie(AZULEJO + 0.5, c - 8.5);
    const b = pie(AZULEJO + 0.5, c + 8.5);
    const cc = pie(DINTEL - 0.5, c + 8.5);
    const d = pie(DINTEL - 0.5, c - 8.5);
    vert.push(...a, ...b, ...cc, ...a, ...cc, ...d);
  }
  manchas.setAttribute('position', new T.Float32BufferAttribute(vert, 3));
  manchas.computeVertexNormals();
  const manchasMat = anotar(new T.MeshBasicMaterial({ color: '#fff1d6', transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }));
  const luzSol = malla(anotar(manchas), manchasMat, 'sol');

  // ---------------------------------------------------------------------------------------------------------------
  // On the book's desk, behind it: a mate with its bombilla and an eraser. Away from the halo (x ±0.9). The pen in
  // front of the book is libro3d.js's, so it is there without the room too.
  const mm = (v) => v / 100;
  const vueltas = liviana ? 10 : 18;
  const mate = pintar(new T.LatheGeometry([[0, 0], [18, 1], [30, 8], [38, 22], [40, 38], [37, 56], [31, 70], [27, 80], [26.5, 84]].map(([a, b]) => new T.Vector2(mm(a), mm(b))), vueltas), '#6a4527');
  const MX = 1.75;
  const MZ = -2.45;
  const mesa = [
    mate.translate(MX, 0, MZ),
    pintar(new T.LatheGeometry([[26, 80], [28.5, 80], [28.5, 96], [26, 96], [26, 80]].map(([a, b]) => new T.Vector2(mm(a), mm(b))), vueltas).translate(MX, 0, MZ), '#c9c6bd'),
    tubo(mm(26), mm(26), mm(4), [MX, mm(88), MZ], '#7c8a3c'),
    tubo(mm(9), mm(25), mm(12), [MX - mm(5), mm(96), MZ], '#87943f'),
    tubo(mm(3), mm(3), mm(200), [MX + mm(8), mm(150), MZ + mm(4)], '#cfccc4', { z: -0.28 }, 6),
    caja(0.42, 0.1, 0.2, [-2.75, 0.05, -2.05], '#eeeae0', { y: -0.3 }),
  ];
  const objetos = malla(juntar(mesa), anotar(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 })), 'mesa');
  objetos.castShadow = !liviana;

  // ---------------------------------------------------------------------------------------------------------------
  // Lights: the sky and the floor, and one sun (or the tubes at night) that casts the only shadow, onto the desk.
  const hemi = new T.HemisphereLight();
  const sol = new T.DirectionalLight();
  sol.target.position.set(0, 0, -0.5);
  grupo.add(sol.target);
  sol.castShadow = !liviana;
  if (!liviana) {
    sol.shadow.mapSize.set(1024, 1024);
    Object.assign(sol.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 2, far: 40 });
    sol.shadow.camera.updateProjectionMatrix();
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.02;
    sol.shadow.radius = 3;
  }
  const luces = [hemi, sol];
  const fondo = new T.Color();
  const niebla = new T.Fog('#000000', 1, 2);

  let distancia = 9;
  let modo = MODOS.dia;
  // Distance from the camera to the book: the haze never reaches the book or its desk.
  const enfocar = (d) => {
    distancia = Math.max(1, Number(d) || 9);
    niebla.near = distancia + modo.cerca;
    niebla.far = distancia + modo.lejos;
  };
  const ponerNoche = (n) => {
    const m = (modo = n ? MODOS.noche : MODOS.dia);
    hemi.color.set(m.cielo);
    hemi.groundColor.set(m.suelo);
    hemi.intensity = m.hemi;
    sol.color.set(m.sol);
    sol.intensity = m.fuerza;
    sol.position.set(...m.desde);
    fondo.set(m.fondo);
    niebla.color.set(m.fondo);
    enfocar(distancia);
    vidrioMat.map = n ? cielos.noche : cielos.dia;
    tubosMat.emissive.set(m.tubos);
    tubosMat.color.set(n ? '#ffffff' : '#dcdfdc');
    luzSol.visible = !n;
  };
  ponerNoche(noche);

  // Nothing moves: matrices once.
  grupo.traverse((o) => {
    if (o === grupo) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });

  const liberar = () => {
    grupo.removeFromParent();
    for (const l of luces) {
      l.removeFromParent();
      l.dispose();
    }
    grupo.traverse((o) => o.isInstancedMesh && o.dispose());
    for (const x of usados) x.dispose();
    usados.clear();
  };

  return { grupo, luces, fondo, niebla, ponerNoche, enfocar, liberar };
}
