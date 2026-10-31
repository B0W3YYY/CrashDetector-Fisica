// CrashDetector — contraste entre la EVIDENCIA y la DECLARACIÓN de los conductores.
// Sin dependencias del navegador. Unidades SI. No modifica crash.js: lo reutiliza.
//
// Idea: la reconstrucción hacia atrás (crash.js) dice qué pasó según el pavimento.
// Aquí se simula hacia adelante lo que dice cada conductor ("yo iba a X km/h") con las
// MISMAS marcas de frenado y la MISMA física, y se mide cuánto se parece al resultado real.
import {
  G, validarEscenario, validarNumero, calcularEnergiaCinetica, simularHaciaAdelante,
} from './crash.js';

const EPS = 1e-9;

/**
 * Deduce de la evidencia cómo fue el choque: dirección del impulso (normal de contacto n,
 * apuntando de B hacia A) y coeficiente de restitución e.
 * Con impulso solo a lo largo de n y momento conservado:
 *   J = mA·(u⃗A − v⃗A),  n = J/|J|,  e = −(v⃗rel,post·n)/(v⃗rel,pre·n)
 * @returns {{n:{x,y}|null, impulso:number, restitucion:number, masaReducida:number,
 *            aproximacion:number, separacion:number, valido:boolean}}
 */
export function derivarColision(e, r) {
  const vA = { x: r.vA, y: 0 };
  const vB = { x: 0, y: r.vB };
  const uA = { x: r.uA * Math.cos(e.thetaA), y: r.uA * Math.sin(e.thetaA) };
  const uB = { x: r.uB * Math.cos(e.thetaB), y: r.uB * Math.sin(e.thetaB) };
  const masaReducida = (e.mA * e.mB) / (e.mA + e.mB);
  const Jx = e.mA * (uA.x - vA.x);
  const Jy = e.mA * (uA.y - vA.y);
  const impulso = Math.hypot(Jx, Jy);
  if (impulso < 1e-6) {
    return { n: null, impulso: 0, factor: 0, restitucion: 1, masaReducida, aproximacion: 0, separacion: 0, valido: false };
  }
  const n = { x: Jx / impulso, y: Jy / impulso };
  const aprox = (vA.x - vB.x) * n.x + (vA.y - vB.y) * n.y; // < 0 si se acercan
  const sep = (uA.x - uB.x) * n.x + (uA.y - uB.y) * n.y; // > 0 si se separan
  const seAcercan = aprox < -1e-9;
  const restitucion = seAcercan ? -sep / aprox : 0;
  return {
    n, impulso, restitucion, masaReducida,
    // Impulso por unidad de velocidad de cierre = (1 + e)·μ_reducida cuando e es físico.
    factor: seAcercan ? impulso / -aprox : 0,
    aproximacion: -aprox, separacion: sep,
    valido: seAcercan && restitucion >= -1e-6 && restitucion <= 1 + 1e-6,
  };
}

/**
 * Velocidades justo después del impacto si los vehículos llegaran con rapideces vA, vB (m/s),
 * aplicando la misma normal y el mismo factor de impulso (restitución) que reveló la evidencia.
 * @returns {{uA:{x,y}, uB:{x,y}, impulso:number, hayImpulso:boolean}}
 */
export function velocidadesPostConModelo(e, col, vA, vB) {
  const pasa = () => ({ uA: { x: vA, y: 0 }, uB: { x: 0, y: vB }, impulso: 0, hayImpulso: false });
  if (!col.n) return pasa();
  const cierre = -(vA * col.n.x - vB * col.n.y);
  if (cierre <= EPS || col.factor <= 0) return pasa();
  // J = (1 + e)·μ_red·cierre. Se usa el factor medido en la evidencia (no se recorta e) para que
  // una declaración igual a la reconstrucción reproduzca exactamente la evidencia.
  const J = col.factor * cierre;
  return {
    uA: { x: vA + (J * col.n.x) / e.mA, y: (J * col.n.y) / e.mA },
    uB: { x: -(J * col.n.x) / e.mB, y: vB - (J * col.n.y) / e.mB },
    impulso: J,
    hayImpulso: true,
  };
}

/** Rapidez al llegar al punto de impacto tras frenar dPre desde v0; NaN si se detiene antes. */
export function rapidezAlImpactoDeclarada(v0, dPre, mu, g = G) {
  const v2 = v0 * v0 - 2 * mu * g * dPre;
  return v2 >= 0 ? Math.sqrt(v2) : NaN;
}

/** Datos de aproximación de cada vehículo según lo declarado. */
export function aproximacion(e, mu, decl, g, tRef = null) {
  const a = mu * g;
  const calc = (v0, dPre, id) => {
    const vImp = rapidezAlImpactoDeclarada(v0, dPre, mu, g);
    const alcanza = Number.isFinite(vImp);
    // Si no llega al punto de impacto, el frenado empieza en el inicio de las marcas y en el mismo
    // instante que en la evidencia (tRef); sin referencia, ~2·dPre/v0 s antes del impacto.
    const tFren = alcanza ? (v0 - vImp) / a
      : (tRef?.[id] ?? Math.min(v0 / a, 2 * dPre / Math.max(v0, 0.1)));
    return { v0, vImp: alcanza ? vImp : 0, alcanza, tFren };
  };
  return { A: calc(decl.vA, e.dPreA, 'A'), B: calc(decl.vB, e.dPreB, 'B') };
}

/** Estado de un vehículo en el instante t (posición, velocidad vectorial). */
function estadoVehiculo(veh, t) {
  const { v0, dPre, a, T, tb, dir, post } = veh;
  if (t < tb) { // marcha a velocidad constante
    const s = -dPre - v0 * (tb - t);
    return { x: dir.x * s, y: dir.y * s, vx: dir.x * v0, vy: dir.y * v0 };
  }
  if (!post || t < T) { // frenando antes del impacto (o sin choque: hasta detenerse)
    const tau = Math.min(t - tb, v0 / a);
    const s = -dPre + v0 * tau - 0.5 * a * tau * tau;
    const v = Math.max(v0 - a * tau, 0);
    return { x: dir.x * s, y: dir.y * s, vx: dir.x * v, vy: dir.y * v };
  }
  const tau = Math.min(t - T, post.u / a); // deslizamiento posterior
  const s = post.u * tau - 0.5 * a * tau * tau;
  const v = Math.max(post.u - a * tau, 0);
  return { x: s * post.c, y: s * post.sn, vx: v * post.c, vy: v * post.sn };
}

/**
 * Simula hacia adelante lo que declara cada conductor (rapidez al INICIO de las marcas de
 * frenado), con las mismas marcas d_pre, el mismo mu y el mismo modelo de colisión que la evidencia.
 * @param {object} e escenario SI validado
 * @param {object} col resultado de derivarColision
 * @param {{vA:number, vB:number}} decl rapideces declaradas en m/s (al inicio de las marcas)
 * @param {{mu:number, T:number, dt?:number, g?:number, tFrenRef?:{A:number,B:number}}} opc
 *   T = instante del impacto (s); tFrenRef = duración del frenado previo en la evidencia
 * @returns {{tImpacto:number, muestras:Array, colision:boolean, alcanza:{A:boolean,B:boolean},
 *   rapidezImpacto:{A:number,B:number}, post:object|null, finales:{A:{x,y},B:{x,y}}}}
 */
export function simularDeclarada(e, col, decl, { mu, T, dt = 0.01, g = G, tFrenRef = null }) {
  validarEscenario(e);
  validarNumero('mu', mu, 0.4, 0.9);
  validarNumero('vDeclA', decl.vA, 0, 100);
  validarNumero('vDeclB', decl.vB, 0, 100);
  validarNumero('T', T, 0.01, 600);
  validarNumero('dt', dt, 1e-4, 1);
  const a = mu * g;
  const ap = aproximacion(e, mu, decl, g, tFrenRef);
  const colision = ap.A.alcanza && ap.B.alcanza;
  const post = colision ? velocidadesPostConModelo(e, col, ap.A.vImp, ap.B.vImp) : null;

  const mk = (id, m, dir, dPre) => {
    const q = ap[id];
    const u = post ? (id === 'A' ? post.uA : post.uB) : null;
    const uMod = u ? Math.hypot(u.x, u.y) : 0;
    const tb = Math.max(0, T - q.tFren);
    return {
      id, m, dir, dPre, a, T, tb, v0: q.v0,
      post: colision ? { u: uMod, c: uMod > EPS ? u.x / uMod : 1, sn: uMod > EPS ? u.y / uMod : 0 } : null,
      tFin: colision ? T + uMod / a : tb + q.v0 / a,
    };
  };
  const vehs = [mk('A', e.mA, { x: 1, y: 0 }, e.dPreA), mk('B', e.mB, { x: 0, y: 1 }, e.dPreB)];
  const tTotal = Math.max(T, vehs[0].tFin, vehs[1].tFin) + 0.5;
  const pasos = Math.ceil(tTotal / dt);
  const muestras = [];
  for (let i = 0; i <= pasos; i++) {
    const t = i * dt;
    const fila = { t };
    vehs.forEach((veh) => {
      const s = estadoVehiculo(veh, t);
      const v = Math.hypot(s.vx, s.vy);
      Object.assign(fila, {
        [`x${veh.id}`]: s.x, [`y${veh.id}`]: s.y, [`v${veh.id}`]: v,
        [`px${veh.id}`]: veh.m * s.vx, [`py${veh.id}`]: veh.m * s.vy,
        [`ek${veh.id}`]: calcularEnergiaCinetica(veh.m, v),
      });
    });
    muestras.push(fila);
  }
  const u = muestras[muestras.length - 1];
  return {
    tImpacto: T, muestras, colision,
    alcanza: { A: ap.A.alcanza, B: ap.B.alcanza },
    rapidezImpacto: { A: ap.A.vImp, B: ap.B.vImp },
    // metros que le faltarían para llegar al lugar del choque si no llega (0 si llega)
    faltan: {
      A: ap.A.alcanza ? 0 : e.dPreA - (decl.vA * decl.vA) / (2 * a),
      B: ap.B.alcanza ? 0 : e.dPreB - (decl.vB * decl.vB) / (2 * a),
    },
    post: post ? { uA: post.uA, uB: post.uB, impulso: post.impulso } : null,
    finales: { A: { x: u.xA, y: u.yA }, B: { x: u.xB, y: u.yB } },
  };
}

/**
 * Añade a cada muestra el rumbo (rad, desde +X) de cada vehículo y si está dejando marca de
 * frenado. Sirve para dibujar el auto orientado y las huellas de neumático.
 * Mutación idempotente de las muestras de cualquier simulación.
 */
export function enriquecerMuestras(sim) {
  const m = sim.muestras;
  const rumbo = { A: 0, B: Math.PI / 2 };
  for (let i = 0; i < m.length; i++) {
    for (const id of ['A', 'B']) {
      const px = m[i][`px${id}`], py = m[i][`py${id}`];
      if (Math.hypot(px, py) > 1e-6) rumbo[id] = Math.atan2(py, px);
      m[i][`r${id}`] = rumbo[id];
      const cruzaImpacto = i > 0 && m[i - 1].t < sim.tImpacto && m[i].t >= sim.tImpacto;
      m[i][`f${id}`] = i > 0 && !cruzaImpacto && m[i][`v${id}`] < m[i - 1][`v${id}`] - 1e-9;
    }
  }
  return sim;
}

/**
 * Corre las dos simulaciones sincronizadas (mismo reloj, mismo instante de impacto):
 * la EVIDENCIA (reconstrucción) y la DECLARACIÓN (si se proporcionan rapideces declaradas).
 * @param {object} e escenario SI
 * @param {object} rNominal reconstruirConMu(e, muNominal)
 * @param {{vA:number,vB:number}|null} decl m/s al inicio de las marcas, o null
 */
export function simularPar(e, rNominal, decl, { dt = 0.01, g = G, tPrevioMin = 0.4 } = {}) {
  const a = rNominal.mu * g;
  const tFrenRef = { A: (rNominal.v0A - rNominal.vA) / a, B: (rNominal.v0B - rNominal.vB) / a };
  const tFrenEv = Math.max(tFrenRef.A, tFrenRef.B);
  let tFrenDecl = 0;
  if (decl) {
    const ap = aproximacion(e, rNominal.mu, decl, g, tFrenRef);
    tFrenDecl = Math.max(ap.A.tFren, ap.B.tFren);
  }
  const T = Math.max(tFrenEv, tFrenDecl) + tPrevioMin;
  const evidencia = enriquecerMuestras(simularHaciaAdelante(e, rNominal, dt, g, T - tFrenEv));
  const col = derivarColision(e, rNominal);
  const declaracion = decl
    ? enriquecerMuestras(simularDeclarada(e, col, decl, { mu: rNominal.mu, T, dt, g, tFrenRef }))
    : null;
  // Ventana visible: arranca tPrevioMin antes del frenado de la evidencia (los vehículos no
  // se dibujan "desde el infinito" cuando la versión declarada frena más tiempo).
  const tIni = Math.max(0, T - tFrenEv - tPrevioMin);
  return { T, tIni, colision: col, evidencia, declaracion };
}

/**
 * Compara lo declarado con la banda reconstruida y con la posición final real.
 * @param {object} inc propagarIncertidumbre(e)
 * @param {{vA:number,vB:number}} decl m/s al inicio de las marcas
 * @returns resultados por vehículo: veredicto 'compatible' | 'inferior' (declaró menos de lo que
 *   indica la evidencia) | 'superior', y error de posición final en metros.
 */
export function compararDeclaracion(e, inc, decl, simEv, simDecl, tolerancia = 0.5 / 3.6) {
  const out = {};
  for (const id of ['A', 'B']) {
    const declarada = decl[`v${id}`];
    const min = inc.min[`v0${id}`], max = inc.max[`v0${id}`], nominal = inc.nominal[`v0${id}`];
    let veredicto = 'compatible';
    if (declarada < min - tolerancia) veredicto = 'inferior';
    else if (declarada > max + tolerancia) veredicto = 'superior';
    const fe = simEv.muestras[simEv.muestras.length - 1];
    const fd = simDecl.muestras[simDecl.muestras.length - 1];
    out[id] = {
      declarada, min, max, nominal, veredicto,
      diferencia: declarada - nominal,
      alcanzaImpacto: simDecl.alcanza[id],
      faltan: simDecl.faltan[id],
      errorFinal: Math.hypot(fd[`x${id}`] - fe[`x${id}`], fd[`y${id}`] - fe[`y${id}`]),
    };
  }
  out.hayColision = simDecl.colision;
  out.coincide = out.A.veredicto === 'compatible' && out.B.veredicto === 'compatible';
  return out;
}
