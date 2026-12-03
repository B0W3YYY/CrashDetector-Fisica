<script>
  // Escena de la colisión (vista superior) con PixiJS.
  // Todo se dibuja con UNA escala metros→píxeles (ppm) igual en X e Y.
  // Es una función pura del tiempo: arrastrar la línea de tiempo hacia atrás o adelante es consistente.
  import { onMount, untrack } from 'svelte';
  import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
  import urlA from '../assets/carro-a.png';
  import urlB from '../assets/carro-b.png';
  import { num } from '../physics/informe.js';
  import { capas } from '../lib/estado.svelte.js';
  import { RUEDAS } from '../physics/rigido.js';
  import { penetracion, rectangulo } from '../physics/geometria.js';

  let {
    sim,                 // simulación que se muestra
    fantasma = null,     // otra simulación dibujada translúcida encima (modo superpuesto)
    finales,             // posiciones finales de la evidencia {A:{x,y,r}, B:{...}}
    marcasRef = null,    // simulación de la evidencia para mostrar sus marcas tenues (escena declarada)
    extension,           // m: semilado de la vista general
    alcance,             // m: distancia máxima a la que llegan los vehículos tras el choque
    reproductor,
    titulo,
    impacto = { x: 0, y: 0 }, // punto de contacto entre los vehículos (m)
    pie = null,          // {negrita, texto, alerta}: explicación bajo el plano
    tono = 'ev',         // 'ev' | 'decl'
    masas,               // {A, B} kg
    limites,             // {A, B} km/h
    hayChoque = true,
    comparar = false,    // dibuja el error respecto a la evidencia al terminar
  } = $props();

  const COLOR = { A: 0xc2410c, B: 0x1d5fa8 };
  const TINTA = 0x16212b;
  const EVIDENCIA = 0xf2c200;
  const LARGO = 4.5;        // m, solo dibujo
  const VIA = 10;           // m, ancho de cada calzada
  const FUENTE = 'Archivo Variable, Archivo, system-ui, sans-serif';

  let host = $state();
  let listo = $state(false);
  let app = null;
  let L = {};
  let geo = { W: 1, H: 1, cx: 0, cy: 0, ppm: 1 };
  let marcasHasta = 0;
  let textoCache = {};

  // Zoom propio de cada escena (independiente de la otra). Con zoom se vuelve a dibujar el plano a la nueva
  // escala, así las líneas quedan nítidas, los rótulos conservan su tamaño y los ejes en metros siguen siendo válidos.
  const ZOOM_MAX = 8;
  let zoom = $state(1);
  let centro = { x: 0, y: 0 }; // m: punto del mundo en el centro del plano
  let arrastre = $state(null);
  let redibujo = 0;
  const pedirRedibujo = () => {
    if (redibujo) return;
    redibujo = requestAnimationFrame(() => { redibujo = 0; disponer(); });
  };
  const limitarCentro = () => {
    const m = extension * (1 - 1 / zoom);
    centro.x = Math.min(Math.max(centro.x, -m), m); centro.y = Math.min(Math.max(centro.y, -m), m);
  };
  /** Cambia el zoom manteniendo fijo el punto de pantalla (sx, sy); por defecto, el centro del plano. */
  function fijarZoom(nuevo, sx = geo.W / 2, sy = geo.H / 2) {
    nuevo = Math.min(Math.max(nuevo, 1), ZOOM_MAX);
    const ppm0 = geo.ppm, ppm1 = (geo.ppm / zoom) * nuevo;
    const wx = (sx - geo.cx) / ppm0, wy = (geo.cy - sy) / ppm0; // punto del mundo bajo el cursor
    centro.x = wx - (sx - geo.W / 2) / ppm1;
    centro.y = wy + (sy - geo.H / 2) / ppm1;
    zoom = nuevo;
    if (zoom === 1) centro = { x: 0, y: 0 };
    limitarCentro();
    disponer();
  }
  const puntoLocal = (ev) => { const r = host.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  function rueda(ev) {
    if (!ev.ctrlKey) return; // sin Ctrl, la rueda sigue desplazando la página
    ev.preventDefault();
    const [x, y] = puntoLocal(ev);
    fijarZoom(zoom * Math.exp(-ev.deltaY * 0.0025), x, y);
  }
  function inicioArrastre(ev) {
    if (zoom === 1) return;
    arrastre = { x: ev.clientX, y: ev.clientY, cx: centro.x, cy: centro.y };
    host.setPointerCapture(ev.pointerId);
  }
  function moverArrastre(ev) {
    if (!arrastre) return;
    centro.x = arrastre.cx - (ev.clientX - arrastre.x) / geo.ppm;
    centro.y = arrastre.cy + (ev.clientY - arrastre.y) / geo.ppm;
    limitarCentro();
    pedirRedibujo();
  }
  const finArrastre = () => { arrastre = null; };

  const dt0 = $derived(sim.muestras[1].t - sim.muestras[0].t);
  const idx = $derived(Math.min(Math.max(Math.round(reproductor.t / dt0), 0), sim.muestras.length - 1));
  const vA = $derived(sim.muestras[idx].vA * 3.6);
  const vB = $derived(sim.muestras[idx].vB * 3.6);
  const wA = $derived((sim.muestras[idx].wA * 180) / Math.PI);
  const wB = $derived((sim.muestras[idx].wB * 180) / Math.PI);

  // ---------- utilidades ----------
  const w2s = (x, y) => [geo.cx + x * geo.ppm, geo.cy - y * geo.ppm];
  const suave = (x) => { const c = Math.min(Math.max(x, 0), 1); return c * c * (3 - 2 * c); };
  const envuelve = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // paso de la retícula y de los ejes según el nivel de la vista (igual en X y en Y)
  const pasoEje = (ext) => (ext <= 20 ? 5 : ext <= 40 ? 10 : 20);
  /** Paso de la retícula para lo que se ve: con zoom, más fino (20, 10, 5, 2, 1 o 0,5 m). */
  const pasoVisible = () => {
    const base = pasoEje(extension);
    if (zoom === 1) return base;
    const semilado = extension / zoom;
    return [20, 10, 5, 2, 1, 0.5].find((p) => p <= base && semilado / p >= 3) ?? 0.5;
  };
  /** Múltiplos del paso que caen dentro del plano visible: [xmín, xmáx, ymín, ymáx] en metros. */
  const rangoVisible = (paso) => {
    const f = (v) => Math.floor(v / paso) * paso, c = (v) => Math.ceil(v / paso) * paso;
    return [f(-geo.cx / geo.ppm), c((geo.W - geo.cx) / geo.ppm), f((geo.cy - geo.H) / geo.ppm), c(geo.cy / geo.ppm)];
  };
  const pseudo = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

  function cargarImagen(url) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
  }
  function texto(contenido, tam = 12, color = TINTA, peso = '700', halo = false) {
    const style = { fontFamily: FUENTE, fontSize: tam, fontWeight: peso, fill: color };
    if (halo) style.stroke = { color: 0xffffff, width: 4, join: 'round' }; // se lee sobre la calle
    return new Text({ text: contenido, style });
  }
  // Símbolo convencional del centro de masa: círculo con dos cuadrantes opuestos rellenos.
  function simboloCM(g, x, y, r) {
    g.circle(x, y, r).fill({ color: 0xffffff }).stroke({ width: 1.6, color: TINTA });
    g.moveTo(x, y).arc(x, y, r, 0, Math.PI / 2).lineTo(x, y).fill({ color: TINTA });
    g.moveTo(x, y).arc(x, y, r, Math.PI, Math.PI * 1.5).lineTo(x, y).fill({ color: TINTA });
  }
  // Tienda de evidencia numerada: la convención real de las escenas de accidente.
  function tienda(g, x, y, k) {
    g.poly([x, y - 12, x + 11, y + 9, x - 11, y + 9]).fill({ color: EVIDENCIA }).stroke({ width: 1.6, color: TINTA });
    const t = L[`tN${k}`];
    t.position.set(x - t.width / 2, y - 2);
  }
  function fijarTexto(obj, clave, valor) {
    if (textoCache[clave] !== valor) { obj.text = valor; textoCache[clave] = valor; }
  }

  function lineaDiscontinua(g, x0, y0, x1, y1, raya, hueco) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1e-6) return;
    const ux = (x1 - x0) / d, uy = (y1 - y0) / d;
    for (let s = 0; s < d; s += raya + hueco) {
      const e = Math.min(s + raya, d);
      g.moveTo(x0 + ux * s, y0 + uy * s).lineTo(x0 + ux * e, y0 + uy * e);
    }
  }

  function punteado(g, pts, paso, radio, color, alpha) {
    let resto = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const d = Math.hypot(x1 - x0, y1 - y0);
      if (d < 1e-6) continue;
      let s = resto;
      while (s <= d) { const k = s / d; g.circle(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, radio); s += paso; }
      resto = s - d;
    }
    g.fill({ color, alpha });
  }

  // ---------- capas estáticas ----------
  function pintarFondo() {
    const g = L.fondo; g.clear();
    const { W, H, cx, cy, ppm } = geo;
    const m = (v) => v * ppm;
    const acera = VIA / 2 + 2.8;
    g.rect(0, 0, W, H).fill(0xf1f4ef);
    g.rect(0, cy - m(acera), W, m(acera * 2)).fill(0xe0e6df);
    g.rect(cx - m(acera), 0, m(acera * 2), H).fill(0xe0e6df);
    g.rect(0, cy - m(VIA / 2), W, m(VIA)).fill(0xccd3ce);
    g.rect(cx - m(VIA / 2), 0, m(VIA), H).fill(0xccd3ce);

    // bordes de calzada (fuera del cruce)
    const b = VIA / 2 - 0.35;
    for (const sg of [-1, 1]) {
      g.moveTo(0, cy + sg * m(b)).lineTo(cx - m(VIA / 2), cy + sg * m(b));
      g.moveTo(cx + m(VIA / 2), cy + sg * m(b)).lineTo(W, cy + sg * m(b));
      g.moveTo(cx + sg * m(b), 0).lineTo(cx + sg * m(b), cy - m(VIA / 2));
      g.moveTo(cx + sg * m(b), cy + m(VIA / 2)).lineTo(cx + sg * m(b), H);
    }
    g.stroke({ width: Math.max(1, m(0.13)), color: TINTA, alpha: 0.32 });

    // divisores de carril discontinuos
    const dv = VIA / 6, raya = m(2.2), hueco = m(3.4);
    for (const sg of [-1, 1]) {
      lineaDiscontinua(g, 0, cy + sg * m(dv), cx - m(VIA / 2 + 0.4), cy + sg * m(dv), raya, hueco);
      lineaDiscontinua(g, cx + m(VIA / 2 + 0.4), cy + sg * m(dv), W, cy + sg * m(dv), raya, hueco);
      lineaDiscontinua(g, cx + sg * m(dv), 0, cx + sg * m(dv), cy - m(VIA / 2 + 0.4), raya, hueco);
      lineaDiscontinua(g, cx + sg * m(dv), cy + m(VIA / 2 + 0.4), cx + sg * m(dv), H, raya, hueco);
    }
    g.stroke({ width: Math.max(1, m(0.13)), color: 0xffffff, alpha: 0.85 });

    // pasos peatonales
    for (let y = -4.4; y < 4.5; y += 1.2) {
      for (const sg of [-1, 1]) {
        g.rect(cx + sg * m(7.9) - m(1.5), cy - m(y) - m(0.3), m(3), m(0.6));
        g.rect(cx + m(y) - m(0.3), cy + sg * m(7.9) - m(1.5), m(0.6), m(3));
      }
    }
    g.fill({ color: 0xffffff, alpha: 0.8 });

    // retícula métrica: el mismo paso en X y en Y, alineado con los números de los ejes
    const paso = pasoVisible();
    const [x0, x1, y0, y1] = rangoVisible(paso);
    for (let v = x0; v <= x1; v += paso) g.moveTo(cx + m(v), 0).lineTo(cx + m(v), H);
    for (let v = y0; v <= y1; v += paso) g.moveTo(0, cy - m(v)).lineTo(W, cy - m(v));
    g.stroke({ width: 1, color: TINTA, alpha: 0.12 });

    // barra de escala (arriba a la derecha, lejos de los ejes)
    const largoBarra = paso;
    const bx = W - 14 - m(largoBarra), by = 30;
    g.moveTo(bx, by).lineTo(bx + m(largoBarra), by).moveTo(bx, by - 5).lineTo(bx, by + 5).moveTo(bx + m(largoBarra), by - 5).lineTo(bx + m(largoBarra), by + 5);
    g.stroke({ width: 2, color: TINTA, alpha: 0.9 });
    fijarTexto(L.tEscala, 'escala', `${num(largoBarra, largoBarra < 1 ? 1 : 0)} m`);
    L.tEscala.position.set(bx + m(largoBarra) / 2 - L.tEscala.width / 2, by - 22);

    // marcador 1: punto de contacto entre los vehículos
    const [ix, iy] = w2s(impacto.x, impacto.y);
    g.moveTo(ix - 7, iy).lineTo(ix + 7, iy).moveTo(ix, iy - 7).lineTo(ix, iy + 7).stroke({ width: 1.6, color: TINTA });
    g.moveTo(ix, iy - 8).lineTo(ix, iy - 30).stroke({ width: 1.2, color: TINTA, alpha: 0.55 });
    tienda(g, ix, iy - 42, 1);
  }

  // Ejes numerados en metros, fuera de la cámara: el mismo paso en X y en Y deja ver que la escala es 1:1.
  const BANDA_X = 20, BANDA_Y = 36;
  function pintarEjes() {
    const g = L.ejes; g.clear();
    const { W, H, ppm } = geo;
    const paso = pasoVisible();
    const [x0, x1, y0, y1] = rangoVisible(paso);
    g.rect(0, H - BANDA_X, W, BANDA_X).fill({ color: 0xffffff, alpha: 0.86 });
    g.rect(0, 0, BANDA_Y, H - BANDA_X).fill({ color: 0xffffff, alpha: 0.86 });
    g.moveTo(BANDA_Y, 0).lineTo(BANDA_Y, H - BANDA_X).lineTo(W, H - BANDA_X);
    let ix = 0, iy = 0;
    for (let v = Math.min(x0, y0); v <= Math.max(x1, y1); v += paso) {
      const [sx, sy] = w2s(v, v);
      const r = num(Math.abs(v), paso < 1 ? 1 : 0), rotulo = v < -1e-9 ? `−${r}` : r;
      if (sx > BANDA_Y + 8 && sx < W - 12 && ix < L.ejeX.length) {
        g.moveTo(sx, H - BANDA_X).lineTo(sx, H - BANDA_X + 5);
        const t = L.ejeX[ix++]; fijarTexto(t, `ex${ix}`, rotulo); t.visible = true;
        t.position.set(sx - t.width / 2, H - BANDA_X + 5);
      }
      if (sy > 10 && sy < H - BANDA_X - 10 && iy < L.ejeY.length) {
        g.moveTo(BANDA_Y, sy).lineTo(BANDA_Y - 5, sy);
        const t = L.ejeY[iy++]; fijarTexto(t, `ey${iy}`, rotulo); t.visible = true;
        t.position.set(BANDA_Y - 7 - t.width, sy - t.height / 2);
      }
    }
    for (let k = ix; k < L.ejeX.length; k++) L.ejeX[k].visible = false;
    for (let k = iy; k < L.ejeY.length; k++) L.ejeY[k].visible = false;
    g.stroke({ width: 1, color: TINTA, alpha: 0.8 });
    // rótulo de unidades en la esquina común de ambos ejes
    L.tUnidad.position.set(BANDA_Y / 2 - L.tUnidad.width / 2, H - BANDA_X + 4);
  }

  // Longitud de cada frenado (del inicio al fin de la huella), para leer la distancia y no solo verla.
  let tramosDist = [];
  function pintarDistancias() {
    tramosDist = [];
    const ms = sim.muestras;
    for (const id of ['A', 'B']) {
      let actual = null;
      for (let i = 1; i < ms.length; i++) {
        const m = ms[i];
        if (!m[`f${id}`]) { actual = null; continue; }
        const fase = m.t < sim.tImpacto ? 'pre' : 'post';
        if (!actual || actual.fase !== fase) {
          const p = ms[i - 1];
          actual = { id, fase, x0: p[`x${id}`], y0: p[`y${id}`], pts: [] };
          tramosDist.push(actual);
        }
        actual.pts.push([m[`x${id}`], m[`y${id}`]]);
        actual.tFin = m.t;
      }
    }
    tramosDist = tramosDist
      .map((tr) => {
        const [x1, y1] = tr.pts[tr.pts.length - 1];
        return { ...tr, x1, y1, largo: Math.hypot(x1 - tr.x0, y1 - tr.y0) };
      })
      .filter((tr) => tr.largo > 0.5)
      .slice(0, L.tDist.length);
    L.tDist.forEach((t, k) => {
      const tr = tramosDist[k];
      t.visible = false;
      if (!tr) return;
      fijarTexto(t, `d${k}`, `${num(tr.largo, 1)} m`);
      t.style.fill = COLOR[tr.id];
      // en el punto medio de la huella, desplazado hacia un lado para no tapar la marca
      const [mx, my] = tr.pts[Math.floor(tr.pts.length / 2)];
      const [sx, sy] = w2s(mx, my);
      const d = Math.hypot(tr.x1 - tr.x0, tr.y1 - tr.y0) || 1;
      const nx = -(tr.y1 - tr.y0) / d, ny = -(tr.x1 - tr.x0) / d; // normal en pantalla (y hacia abajo)
      const sep = geo.ppm * 1.6 + 8;
      t.position.set(sx + nx * sep - t.width / 2, sy + ny * sep - t.height / 2);
    });
  }

  function pintarMarcasReferencia() {
    const g = L.marcasRef; g.clear();
    if (!marcasRef) return;
    dibujarMarcas(g, marcasRef, 1, marcasRef.muestras.length - 1, 0x9aa5a0);
  }

  function pintarTrayectorias() {
    const g = L.tray; g.clear();
    const ttd = (s, col, alpha) => {
      for (const id of ['A', 'B']) {
        const pts = s.muestras.filter((_, i) => i % 3 === 0).map((m) => w2s(m[`x${id}`], m[`y${id}`]));
        punteado(g, pts, 8, 1.7, col[id], alpha);
      }
    };
    ttd(sim, COLOR, 0.85);
    if (fantasma) ttd(fantasma, { A: 0xe39a73, B: 0x7ea6d4 }, 0.55);
  }

  function pintarObjetivos() {
    const g = L.obj; g.clear();
    for (const [k, id] of [[2, 'A'], [3, 'B']]) {
      const f = finales[id];
      const c = Math.cos(f.r), sn = Math.sin(f.r);
      const hw = 1.05, hl = LARGO / 2;
      const esq = [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]].map(([a, b]) => w2s(f.x + a * c - b * sn, f.y + a * sn + b * c));
      g.poly(esq.flat()).fill({ color: EVIDENCIA, alpha: 0.26 });
      for (let i = 0; i < 4; i++) {
        const [x0, y0] = esq[i], [x1, y1] = esq[(i + 1) % 4];
        lineaDiscontinua(g, x0, y0, x1, y1, 6, 4);
      }
      g.stroke({ width: 1.6, color: TINTA, alpha: 0.85 });
      const [px, py] = w2s(f.x, f.y);
      g.moveTo(px, py).lineTo(px, py - 30).stroke({ width: 1.2, color: TINTA, alpha: 0.55 });
      tienda(g, px, py - 42, k);
    }
  }

  function dibujarMarcas(g, s, i0, i1, color) {
    const ancho = Math.max(1.4, 0.2 * geo.ppm);
    for (const id of ['A', 'B']) {
      for (let i = Math.max(i0, 1); i <= i1; i++) {
        const m = s.muestras[i], p = s.muestras[i - 1];
        if (!m[`f${id}`]) continue;
        const cm = Math.cos(m[`r${id}`]), sm = Math.sin(m[`r${id}`]), cp = Math.cos(p[`r${id}`]), sp = Math.sin(p[`r${id}`]);
        // las cuatro ruedas dejan huella: si el vehículo gira, las huellas se curvan
        for (const [qx, qy] of RUEDAS) {
          const [ax, ay] = w2s(p[`x${id}`] + cp * qx - sp * qy, p[`y${id}`] + sp * qx + cp * qy);
          const [bx, by] = w2s(m[`x${id}`] + cm * qx - sm * qy, m[`y${id}`] + sm * qx + cm * qy);
          g.moveTo(ax, ay).lineTo(bx, by);
        }
      }
    }
    g.stroke({ width: ancho, color, cap: 'round' });
  }

  function tamanoSprites() {
    for (const id of ['A', 'B']) {
      for (const clave of [id, `g${id}`]) {
        const sp = L.sprites[clave];
        if (!sp) continue;
        const h = LARGO * geo.ppm;
        sp.height = h;
        sp.width = h * L.aspecto[id] * 0.76;
      }
    }
  }

  function disponer() {
    if (!app || !L.fondo) return;
    const W = app.screen.width, H = app.screen.height;
    if (zoom === 1) centro = { x: 0, y: 0 }; else limitarCentro();
    const ppm = (((Math.min(W, H) / 2) * 0.93) / extension) * zoom;
    geo = { W, H, cx: W / 2 - centro.x * ppm, cy: H / 2 + centro.y * ppm, ppm };
    textoCache = {};
    pintarFondo();
    pintarMarcasReferencia();
    pintarTrayectorias();
    pintarObjetivos();
    pintarEjes();
    pintarDistancias();
    L.marcas.clear();
    marcasHasta = 0;
    tamanoSprites();
  }

  // ---------- cuadro dinámico ----------
  function posicion(s, id, f) {
    const m = s.muestras;
    const i = Math.floor(f), j = Math.min(i + 1, m.length - 1), w = f - i;
    return [m[i][`x${id}`] + (m[j][`x${id}`] - m[i][`x${id}`]) * w, m[i][`y${id}`] + (m[j][`y${id}`] - m[i][`y${id}`]) * w];
  }
  // Orientación real del cuerpo (integrada con el giro), interpolada entre muestras.
  function rumbo(s, id, t) {
    const m = s.muestras, dt = m[1].t - m[0].t;
    const f = Math.min(Math.max(t / dt, 0), m.length - 1), i = Math.floor(f), j = Math.min(i + 1, m.length - 1);
    return m[i][`r${id}`] + (m[j][`r${id}`] - m[i][`r${id}`]) * (f - i);
  }

  function camara(t) {
    const tauL = t - sim.tImpacto;
    let z = 1, px = geo.cx, py = geo.cy;
    if (capas.seguirCamara) {
      // Opcional: acerca la cámara tras el impacto. Apagado por defecto porque cambia la escala aparente.
      const zIn = Math.min(Math.max(extension / (alcance * 0.75 + 7), 1), 2.2);
      const k = suave((t - (sim.tImpacto - 1.0)) / 0.9);
      z = 1 + (zIn - 1) * k;
      // la cámara se desplaza hacia donde terminan los vehículos, sin perder de vista el punto de contacto
      const fx = (finales.A.x + finales.B.x) / 2, fy = (finales.A.y + finales.B.y) / 2;
      [px, py] = w2s(impacto.x + (fx - impacto.x) * 0.5 * k, impacto.y + (fy - impacto.y) * 0.5 * k);
    }
    let sx = 0, sy = 0;
    if (hayChoque && tauL >= 0 && tauL < 0.9) {
      const a = 6 * Math.exp(-tauL * 7);
      sx = Math.sin(tauL * 95) * a; sy = Math.cos(tauL * 80) * a * 0.8;
      if (capas.seguirCamara) z *= 1 + 0.035 * Math.exp(-tauL * 5);
    }
    L.mundo.pivot.set(px, py);
    L.mundo.position.set(geo.cx + sx, geo.cy + sy);
    L.mundo.scale.set(z);
  }

  function efectos(tauL) {
    const g = L.fx; g.clear();
    if (!hayChoque || tauL < 0 || tauL > 4) return;
    const [ox, oy] = w2s(impacto.x, impacto.y), ppm = geo.ppm;
    if (tauL > 0.05) {
      for (let k = 0; k < 4; k++) {
        const q = (tauL - 0.05) / 3.4;
        if (q >= 1) break;
        const a = pseudo(k, 1) * Math.PI * 2, v = 0.5 + pseudo(k, 2) * 1.1;
        g.circle(ox + Math.cos(a) * v * tauL * ppm, oy - Math.sin(a) * v * tauL * ppm - tauL * ppm * 0.6, ppm * (0.9 + 2.8 * q));
        g.fill({ color: 0x6b7780, alpha: 0.13 * (1 - q) });
      }
    }
    if (tauL < 0.9) {
      const q = tauL / 0.9;
      g.circle(ox, oy, ppm * (1 + 11 * Math.sqrt(q))).stroke({ width: 3 * (1 - q) + 0.6, color: 0xe0a800, alpha: (1 - q) * 0.95 });
      g.circle(ox, oy, ppm * (0.5 + 6 * Math.sqrt(q))).stroke({ width: 2, color: TINTA, alpha: (1 - q) * 0.45 });
    }
    if (tauL < 0.14) {
      const q = tauL / 0.14;
      g.circle(ox, oy, ppm * (2 + 3 * q)).fill({ color: 0xf2c200, alpha: (1 - q) * 0.75 });
      g.circle(ox, oy, ppm * (1 + 1.5 * q)).fill({ color: 0xfffbe0, alpha: 1 - q });
    }
    for (let k = 0; k < 26 && tauL < 1.2; k++) {
      const a = pseudo(k, 3) * Math.PI * 2, v = 5 + pseudo(k, 4) * 16;
      const q = tauL / (0.45 + pseudo(k, 5) * 0.7);
      if (q >= 1) continue;
      const d = (v * (1 - Math.exp(-4 * tauL))) / 4;
      const px = ox + Math.cos(a) * d * ppm, py = oy - Math.sin(a) * d * ppm;
      g.moveTo(px, py).lineTo(px - Math.cos(a) * ppm * 0.9 * (1 - q), py + Math.sin(a) * ppm * 0.9 * (1 - q));
      g.stroke({ width: 1.7, color: k % 3 ? 0xe08a00 : TINTA, alpha: 1 - q });
    }
    for (let k = 0; k < 14 && tauL < 2.0; k++) {
      const a = pseudo(k, 6) * Math.PI * 2, v = 3 + pseudo(k, 7) * 7;
      const q = tauL / (1.0 + pseudo(k, 8) * 1.0);
      if (q >= 1) continue;
      const d = (v * (1 - Math.exp(-2.2 * tauL))) / 2.2;
      const px = ox + Math.cos(a) * d * ppm, py = oy - Math.sin(a) * d * ppm, sz = ppm * 0.16;
      g.rect(px - sz, py - sz, sz * 2, sz * 2).fill({ color: 0x4f8fb5, alpha: (1 - q) * 0.9 });
    }
  }

  function flecha(g, x, y, ang, largo, color) {
    const ux = Math.cos(ang), uy = -Math.sin(ang);
    const x1 = x + ux * largo, y1 = y + uy * largo;
    g.moveTo(x, y).lineTo(x1, y1).stroke({ width: 3, color, alpha: 0.95 });
    const h = 9;
    g.poly([x1 + ux * h, y1 + uy * h, x1 - uy * h * 0.6, y1 + ux * h * 0.6, x1 + uy * h * 0.6, y1 - ux * h * 0.6]).fill({ color, alpha: 0.95 });
  }

  function cuadro() {
    if (!listo) return;
    const t = reproductor.t;
    const m = sim.muestras;
    const dt = m[1].t - m[0].t;
    const f = Math.min(Math.max(t / dt, 0), m.length - 1);
    const i = Math.floor(f);
    const tauL = t - sim.tImpacto;

    camara(t);

    // huellas de frenado, de forma incremental (se reconstruyen si se retrocede)
    if (i < marcasHasta) { L.marcas.clear(); marcasHasta = 0; }
    if (i > marcasHasta) { dibujarMarcas(L.marcas, sim, marcasHasta + 1, i, 0x2b353d); marcasHasta = i; }

    const pos = {};
    for (const id of ['A', 'B']) {
      const [x, y] = posicion(sim, id, f);
      pos[id] = [x, y];
      const [sx, sy] = w2s(x, y);
      const sp = L.sprites[id];
      sp.position.set(sx, sy);
      sp.rotation = -rumbo(sim, id, t) + Math.PI / 2;

      const gs = L.sprites[`g${id}`];
      if (fantasma) {
        const mf = fantasma.muestras;
        const ff = Math.min(Math.max(t / dt, 0), mf.length - 1);
        const [gx, gy] = posicion(fantasma, id, ff);
        const [gsx, gsy] = w2s(gx, gy);
        gs.visible = true;
        gs.position.set(gsx, gsy);
        gs.rotation = -rumbo(fantasma, id, t) + Math.PI / 2;
      } else if (gs) gs.visible = false;
    }

    // centro de masa de cada vehículo (con su masa) y del sistema: dónde está la masa en el choque
    const M = masas.A + masas.B;
    const cmx = (masas.A * pos.A[0] + masas.B * pos.B[0]) / M;
    const cmy = (masas.A * pos.A[1] + masas.B * pos.B[1]) / M;
    const [cx, cy] = w2s(cmx, cmy);
    const gcm = L.cm; gcm.clear();
    gcm.visible = capas.centroMasa;
    for (const id of ['A', 'B']) {
      const t = L.tMasa[id];
      // la masa se rotula hasta poco después del impacto; luego estorbaría a las posiciones medidas
      t.visible = capas.centroMasa && tauL < 0.8;
      if (!capas.centroMasa) continue;
      const [sx, sy] = w2s(pos[id][0], pos[id][1]);
      simboloCM(gcm, sx, sy, 5);
      fijarTexto(t, `m${id}`, `${num(masas[id], 0)} kg`);
      t.position.set(sx - t.width / 2, sy - geo.ppm * 1.6 - t.height - 4);
    }
    if (capas.centroMasa) {
      // CM del sistema: cruz dentro de un círculo, más grande que el de cada vehículo
      gcm.circle(cx, cy, 8).fill({ color: 0xffffff, alpha: 0.9 }).stroke({ width: 2, color: TINTA });
      gcm.moveTo(cx - 8, cy).lineTo(cx + 8, cy).moveTo(cx, cy - 8).lineTo(cx, cy + 8).stroke({ width: 1.4, color: TINTA });
    }

    // distancias de frenado: aparecen cuando termina de dibujarse cada huella
    L.tDist.forEach((tx, k) => { const tr = tramosDist[k]; tx.visible = !!tr && capas.distancias && t >= tr.tFin - 1e-9; });
    // los ejes están fuera de la cámara: solo son válidos si la cámara no hace zoom
    L.capaEjes.visible = !capas.seguirCamara;

    L.tray.visible = capas.trayectoria;
    // Si en esta versión no hay choque, no se dibujan las huellas ni las posiciones finales del choque real:
    // parecerían un choque que en esta versión no ocurre.
    L.marcas.visible = capas.huellas; L.marcasRef.visible = capas.huellas && hayChoque;
    L.obj.visible = capas.contornos && hayChoque;
    if (L.tN2) L.tN2.visible = L.tN3.visible = L.obj.visible; // números de las tiendas 2 y 3 (van en otra capa)
    L.flechas.visible = capas.vectores;

    // vectores de velocidad
    const gf = L.flechas; gf.clear();
    for (const id of capas.vectores ? ['A', 'B'] : []) {
      const a = m[i], b = m[Math.min(i + 1, m.length - 1)];
      const v = a[`v${id}`];
      if (v < 0.4) continue;
      const ang = Math.atan2(a[`py${id}`], a[`px${id}`]);
      const [sx, sy] = w2s(pos[id][0], pos[id][1]);
      flecha(gf, sx, sy, ang, geo.ppm * (LARGO / 2 + v * 0.16), COLOR[id]);
    }

    // si en este instante los cuerpos se solaparan, se marca en rojo: es físicamente imposible
    const ga = L.alerta; ga.clear();
    const a0 = m[i];
    if (penetracion(rectangulo(a0.xA, a0.yA, a0.rA), rectangulo(a0.xB, a0.yB, a0.rB)) > 1e-3) {
      for (const id of ['A', 'B']) {
        const c = Math.cos(a0[`r${id}`]), sn = Math.sin(a0[`r${id}`]);
        const pts = [[2.25, 0.95], [2.25, -0.95], [-2.25, -0.95], [-2.25, 0.95]].flatMap(([p, q]) => w2s(a0[`x${id}`] + p * c - q * sn, a0[`y${id}`] + p * sn + q * c));
        ga.poly(pts).fill({ color: 0xb3261e, alpha: 0.38 }).stroke({ width: 2.5, color: 0xb3261e });
      }
    }

    efectos(tauL);

    // diferencia con la evidencia al detenerse (escena de la declaración): solo la línea, la cifra va al pie
    const ge = L.err; ge.clear();
    const fin = m[m.length - 1];
    if (comparar && hayChoque && t >= fin.t - 0.4) {
      for (const id of ['A', 'B']) {
        const d = Math.hypot(fin[`x${id}`] - finales[id].x, fin[`y${id}`] - finales[id].y);
        if (d < 0.15) continue;
        const [ax, ay] = w2s(fin[`x${id}`], fin[`y${id}`]), [bx, by] = w2s(finales[id].x, finales[id].y);
        lineaDiscontinua(ge, ax, ay, bx, by, 5, 4);
        ge.stroke({ width: 2.2, color: 0xb3261e, alpha: 0.95 });
      }
    }
  }

  // ---------- ciclo de vida ----------
  onMount(() => {
    let destruido = false;
    let obs = null;
    (async () => {
      const [imA, imB] = await Promise.all([cargarImagen(urlA), cargarImagen(urlB)]);
      const a = new Application();
      await a.init({
        width: host.clientWidth || 500, height: host.clientHeight || 500,
        antialias: true, backgroundAlpha: 0, autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2), preference: 'webgl',
      });
      if (destruido) { a.destroy(true, { children: true, texture: true }); return; }
      app = a;
      host.appendChild(app.canvas);
      app.canvas.style.width = '100%'; app.canvas.style.height = '100%'; app.canvas.style.display = 'block';

      const mundo = new Container();
      L = { mundo, sprites: {}, aspecto: { A: imA.width / imA.height, B: imB.width / imB.height } };
      for (const n of ['fondo', 'marcasRef', 'marcas', 'tray', 'obj', 'fx', 'flechas', 'err', 'alerta']) { L[n] = new Graphics(); }
      L.cm = new Graphics();
      const capaCoches = new Container();
      const capaTextos = new Container();
      const texA = Texture.from(imA), texB = Texture.from(imB);
      for (const [id, tex] of [['A', texA], ['B', texB]]) {
        const g = new Sprite(tex); g.anchor.set(0.5); g.alpha = 0.4; g.visible = false;
        const s = new Sprite(tex); s.anchor.set(0.5);
        L.sprites[`g${id}`] = g; L.sprites[id] = s;
        capaCoches.addChild(g);
      }
      capaCoches.addChild(L.sprites.A, L.sprites.B);

      L.tEscala = texto('', 11);
      for (const k of [1, 2, 3]) L[`tN${k}`] = texto(String(k), 11, TINTA, '800');
      L.tMasa = { A: texto('', 11, COLOR.A, '800', true), B: texto('', 11, COLOR.B, '800', true) };
      L.tDist = Array.from({ length: 6 }, () => texto('', 12, TINTA, '800', true));
      capaTextos.addChild(L.tEscala, L.tN1, L.tN2, L.tN3, L.tMasa.A, L.tMasa.B, ...L.tDist);

      // ejes numerados: van en el escenario, no en el mundo, para que la cámara no los mueva
      L.ejes = new Graphics();
      L.ejeX = Array.from({ length: 16 }, () => texto('', 10, TINTA, '600'));
      L.ejeY = Array.from({ length: 16 }, () => texto('', 10, TINTA, '600'));
      L.tUnidad = texto('m', 10, TINTA, '800');
      L.capaEjes = new Container();
      L.capaEjes.addChild(L.ejes, ...L.ejeX, ...L.ejeY, L.tUnidad);

      // Grupos de render separados: la geometría estática (calle, trayectoria punteada, contornos) se sube a la
      // GPU una sola vez. Sin esto, PixiJS v8 re-sube TODO el lote en cada cuadro porque algo cambió.
      const grupo = () => new Container({ isRenderGroup: true });
      const g1 = grupo(), gMarcas = grupo(), g2 = grupo(), gDin = grupo();
      g1.addChild(L.fondo, L.marcasRef);
      gMarcas.addChild(L.marcas);
      g2.addChild(L.tray, L.obj);
      gDin.addChild(capaCoches, L.alerta, L.flechas, L.fx, L.cm, L.err, capaTextos);
      mundo.addChild(g1, gMarcas, g2, gDin);
      app.stage.addChild(mundo, L.capaEjes);

      obs = new ResizeObserver(() => {
        if (!app || !host) return;
        const w = host.clientWidth, h = host.clientHeight;
        if (w < 10 || h < 10) return;
        app.renderer.resize(w, h);
        disponer();
      });
      obs.observe(host);

      disponer();
      app.ticker.add(cuadro);
      listo = true;
    })().catch((err) => console.error('No se pudo iniciar la escena:', err));

    return () => {
      destruido = true;
      obs?.disconnect();
      if (app) { app.destroy(true, { children: true, texture: true }); app = null; }
      listo = false;
    };
  });

  // Si cambian los datos, se redibuja lo estático.
  $effect(() => {
    sim; fantasma; finales; marcasRef; extension; masas;
    if (listo) untrack(() => disponer());
  });
</script>

<figure class="escena" class:decl={tono === 'decl'}>
  <figcaption>
    <h3>{titulo}</h3>
    <div class="vels">
      <span class="v a"><i>A</i><b>{num(vA, 1)}</b> km/h<small>{num(masas.A, 0)} kg, límite {num(limites.A, 0)}</small>{#if vA > limites.A + 0.05}<em>sobre el límite</em>{/if}{#if Math.abs(wA) > 3}<small class="giro">gira {num(Math.abs(wA), 0)} °/s</small>{/if}</span>
      <span class="v b"><i>B</i><b>{num(vB, 1)}</b> km/h<small>{num(masas.B, 0)} kg, límite {num(limites.B, 0)}</small>{#if vB > limites.B + 0.05}<em>sobre el límite</em>{/if}{#if Math.abs(wB) > 3}<small class="giro">gira {num(Math.abs(wB), 0)} °/s</small>{/if}</span>
    </div>
  </figcaption>

  <div class="marco">
    <div class="lienzo" class:mano={zoom > 1} class:arrastrando={!!arrastre} bind:this={host} aria-label="Plano de la intersección: {titulo}" role="img"
      onwheel={rueda} onpointerdown={inicioArrastre} onpointermove={moverArrastre} onpointerup={finArrastre} onpointercancel={finArrastre}></div>
    {#if listo}
      <div class="zoom" role="group" aria-label="Zoom del plano">
        <button onclick={() => fijarZoom(zoom * 1.5)} disabled={zoom >= ZOOM_MAX} aria-label="Acercar">+</button>
        <button onclick={() => fijarZoom(zoom / 1.5)} disabled={zoom <= 1} aria-label="Alejar">−</button>
        {#if zoom > 1}<button class="ajustar" onclick={() => fijarZoom(1)}>Ajustar · {num(zoom, 1)}×</button>{/if}
      </div>
    {/if}
  </div>
  {#if !listo}<div class="cargando">Preparando el plano…</div>{/if}

  <p class="pie-escena" class:alerta={pie?.alerta}>
    {#if pie}
      <b>{pie.negrita}</b>{pie.texto}
    {:else}
      Chocan en el punto 1 y terminan en las posiciones medidas.
    {/if}
  </p>
</figure>

<style>
  .escena { margin: 0; display: grid; gap: 8px; min-width: 0; }
  figcaption { display: grid; gap: 6px; }
  h3 { margin: 0; font: 800 20px/1.1 var(--f-ui); font-stretch: 78%; }
  .vels { display: grid; gap: 4px; min-height: 3.6em; align-content: start; }
  .v { display: inline-flex; align-items: baseline; gap: 5px; font-size: 13px; color: var(--tinta-2); }
  .v i { align-self: center; display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 3px; color: #fff; font: 800 12px var(--f-ui); font-style: normal; }
  .v.a i { background: var(--A); } .v.b i { background: var(--B); }
  .v b { min-width: 3.2ch; text-align: right; font: 800 22px/1 var(--f-ui); font-stretch: 78%; color: var(--tinta); }
  .v small { font-size: 12px; margin-left: 4px; }
  .v small.giro { color: var(--B); font-weight: 700; }
  .v em { font: 700 12px var(--f-ui); font-style: normal; color: var(--bad); margin-left: 4px; }
  .marco { position: relative; }
  .lienzo { width: 100%; aspect-ratio: 1 / 1; border: 1px solid var(--tinta); background: #f1f4ef; overflow: hidden; touch-action: pan-y; }
  .lienzo.mano { cursor: grab; touch-action: none; } .lienzo.arrastrando { cursor: grabbing; }
  .zoom { position: absolute; top: 8px; left: 52px; display: flex; gap: 4px; }
  .zoom button { min-width: 30px; height: 30px; padding: 0 8px; border: 1px solid var(--tinta); border-radius: 4px; background: #fff; color: var(--tinta); font: 700 16px var(--f-ui); cursor: pointer; }
  .zoom button:disabled { opacity: 0.35; cursor: default; }
  .zoom button.ajustar { font-size: 13px; }
  @media print { .zoom { display: none; } }
  .pie-escena { margin: 0; min-height: 4.4em; font: 400 14px/1.45 var(--f-texto); color: var(--tinta-2); }
  .pie-escena b { color: var(--tinta); font-weight: 700; }
  .pie-escena.alerta b { color: var(--bad); }
  .cargando { position: absolute; font-size: 13px; color: var(--tinta-2); }
</style>
