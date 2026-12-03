// CrashDetector — reconstrucción completa con cuerpo rígido (con giro).
// Orquesta rigido.js: banda de incertidumbre, simulación hacia adelante de la evidencia y de la
// declaración de los conductores, verificación obligatoria y diagnóstico de la física.
import { G, propagarIncertidumbre } from './crash.js';
import { aproximacion } from './declaracion.js';
import { refinar, impactoRigido, deslizar, inercia, solapamientoPosterior } from './rigido.js';
import { verificarSinTraspaso, penetracion, rectangulo } from './geometria.js';
import { sensibilidadMedicion, bandaTotal, MARGENES_MEDICION } from './incertidumbre.js';

const CAMPOS_BANDA = ['v0A', 'v0B', 'vA', 'vB', 'uA', 'uB'];

/** Rango de rapideces al propagar el margen de μ: se evalúa en μmín, μ nominal y μmáx. */
export function reconstruirConBanda(e, g = G) {
  const muNom = (e.muMin + e.muMax) / 2;
  let nominal = refinar(e, muNom, g);
  if (nominal.factible) {
    // Se prefiere el golpe de menor giro; si con él los cuerpos se solaparían después, se prueban otros golpes posibles.
    let sol = solapamientoPosterior(e, nominal, g);
    const primero = sol;
    if (!sol.ok) {
      for (const cand of nominal.contacto.candidatos) {
        const r = refinar(e, muNom, g, cand);
        if (!r.factible) continue;
        const s = solapamientoPosterior(e, r, g);
        if (s.ok) { nominal = r; sol = s; break; }
      }
    }
    nominal.solapamiento = sol.ok ? { ok: true, max: 0, t: null } : { ...primero, ok: false };
    nominal.valido = sol.ok;
  } else nominal.valido = false;
  const forzado = nominal.factible && nominal.valido ? nominal.contacto.parametros : null;
  if (!nominal.factible || !nominal.valido) {
    // Sin choque rígido posible: las rapideces que se informan son la primera estimación (sin giro).
    let part = null;
    try { part = propagarIncertidumbre(e, g); } catch { /* ni la estimación sin giro existe */ }
    return { ref: nominal, inc: part ? { ...part, referencia: 'sin-giro', bandaCompleta: false } : null };
  }
  const min = {}, max = {};
  const extremos = [e.muMin, e.muMax].filter((m, i, a) => i === 0 || m !== a[0]).map((m) => refinar(e, m, g, forzado));
  const validos = [nominal, ...extremos].filter((r) => r.factible);
  for (const k of CAMPOS_BANDA) {
    const vs = validos.map((r) => r[k]);
    min[k] = Math.min(...vs); max[k] = Math.max(...vs);
  }
  return { ref: nominal, inc: { nominal, min, max, referencia: 'rigido', bandaCompleta: validos.length === 1 + extremos.length } };
}

/**
 * Incertidumbre de las mediciones con el modelo rígido, a μ nominal. Cada perturbación se reconstruye con el
 * mismo punto de golpe que la nominal (como los extremos de μ); si con ese golpe ya no hay choque posible,
 * se busca otro. Devuelve la sensibilidad por medición y la banda total (μ + mediciones).
 * @param {object} e escenario
 * @param {object} inc banda de μ de reconstruirConBanda (referencia 'rigido')
 */
export function incertidumbreMedicionRigida(e, inc, margenes = MARGENES_MEDICION, g = G) {
  const mu = inc.nominal.mu, forzado = inc.nominal.contacto?.parametros ?? null;
  const reconstruir = (ep) => {
    let r = forzado ? refinar(ep, mu, g, forzado) : null;
    if (!r || !r.factible) r = refinar(ep, mu, g);
    return r.factible ? r : null;
  };
  const sens = sensibilidadMedicion(e, reconstruir, margenes);
  return { ...sens, total: bandaTotal(inc, sens) };
}

/** Curva rapidez–μ con el modelo rígido (pocos puntos: es una función suave, v ∝ √μ). */
export function curvaMuRigida(e, n = 11, desde = 0.4, hasta = 0.9, g = G) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const mu = desde + ((hasta - desde) * i) / (n - 1);
    const r = refinar(e, mu, g);
    if (r.factible) out.push({ mu, v0A: r.v0A * 3.6, v0B: r.v0B * 3.6, vA: r.vA * 3.6, vB: r.vB * 3.6 });
  }
  return out;
}

const posicionAntes = (v, t) => {
  if (t < v.tb) return { s: -v.dPre - v.v0 * (v.tb - t), v: v.v0, f: false };
  const tau = Math.min(t - v.tb, v.v0 / v.a);
  return { s: -v.dPre + v.v0 * tau - 0.5 * v.a * tau * tau, v: Math.max(v.v0 - v.a * tau, 0), f: v.v0 - v.a * tau > 1e-6 };
};

function estadoVehiculo(v, t) {
  if (v.traza && t >= v.T) {
    const tr = v.traza, k = (t - v.T) / 1e-3;
    const i = Math.min(Math.floor(k), tr.length - 1), j = Math.min(i + 1, tr.length - 1), w = Math.min(k - i, 1);
    const q = (idx) => tr[i][idx] + (tr[j][idx] - tr[i][idx]) * w;
    const vivo = i < tr.length - 1;
    return { x: v.base.x + q(1), y: v.base.y + q(2), psi: q(3), vx: q(4), vy: q(5), w: q(6), f: vivo };
  }
  if (v.traza === null && t >= v.T && v.colision) { // sin traza (no debería ocurrir)
    return { x: v.base.x, y: v.base.y, psi: v.psi0, vx: 0, vy: 0, w: 0, f: false };
  }
  const p = posicionAntes(v, t);
  return { x: v.base.x + v.dir.x * p.s, y: v.base.y + v.dir.y * p.s, psi: v.psi0, vx: v.dir.x * p.v, vy: v.dir.y * p.v, w: 0, f: p.f };
}

/**
 * Simula hacia adelante una versión de los hechos.
 * @param plan {mu, T, A:{v0,vImp,tFren,alcanza}, B:{...}, post:{uA,uB,wA,wB}|null, contacto}
 */
export function simularEscena(e, plan, dt = 0.01, g = G) {
  const a = plan.mu * g;
  const masas = { A: e.mA, B: e.mB }, I = { A: inercia(e.mA), B: inercia(e.mB) };
  const mk = (id) => {
    const q = plan[id];
    const dir = id === 'A' ? { x: 1, y: 0 } : { x: 0, y: 1 };
    const base = id === 'A' ? { x: plan.contacto.xA, y: 0 } : { x: 0, y: plan.contacto.yB };
    const psi0 = id === 'A' ? 0 : Math.PI / 2;
    const choca = !!plan.post;
    const tb = Math.max(0, plan.T - q.tFren);
    let traza = null, tFin = tb + q.v0 / a;
    if (choca) {
      const u = id === 'A' ? plan.post.uA : plan.post.uB, w = id === 'A' ? plan.post.wA : plan.post.wB;
      traza = deslizar({ m: masas[id], I: I[id], mu: plan.mu, g, psi: psi0, vx: u.x, vy: u.y, w, registrar: true }).traza;
      tFin = plan.T + traza.length * 1e-3;
    }
    return { id, dir, base, psi0, tb, T: plan.T, v0: q.v0, dPre: id === 'A' ? e.dPreA : e.dPreB, a, traza, colision: choca, tFin };
  };
  const vs = [mk('A'), mk('B')];
  const N = Math.ceil((Math.max(plan.T, vs[0].tFin, vs[1].tFin) + 0.5) / dt);
  const muestras = [];
  for (let i = 0; i <= N; i++) {
    const t = i * dt, fila = { t };
    for (const v of vs) {
      const s = estadoVehiculo(v, t), id = v.id, rapidez = Math.hypot(s.vx, s.vy);
      Object.assign(fila, {
        [`x${id}`]: s.x, [`y${id}`]: s.y, [`r${id}`]: s.psi, [`w${id}`]: s.w, [`v${id}`]: rapidez,
        [`px${id}`]: masas[id] * s.vx, [`py${id}`]: masas[id] * s.vy,
        [`ek${id}`]: 0.5 * masas[id] * rapidez * rapidez + 0.5 * I[id] * s.w * s.w, [`f${id}`]: s.f,
      });
    }
    muestras.push(fila);
  }
  const u = muestras[N];
  return {
    tImpacto: plan.T, muestras, colision: !!plan.post,
    alcanza: { A: plan.A.alcanza, B: plan.B.alcanza },
    faltan: plan.faltan ?? { A: 0, B: 0 },
    finales: { A: { x: u.xA, y: u.yA, r: u.rA }, B: { x: u.xB, y: u.yB, r: u.rB } },
  };
}

/** Error entre el desplazamiento simulado del centro de masa tras el choque y el medido (m). */
export function verificarPosiciones(e, sim, contacto, tolerancia = 5e-4) {
  const f = sim.finales;
  const medido = (d, th) => ({ x: d * Math.cos(th), y: d * Math.sin(th) });
  const mA = medido(e.dPostA, e.thetaA), mB = medido(e.dPostB, e.thetaB);
  const errorFinalA = Math.hypot(f.A.x - contacto.xA - mA.x, f.A.y - mA.y);
  const errorFinalB = Math.hypot(f.B.x - mB.x, f.B.y - contacto.yB - mB.y);
  return { errorFinalA, errorFinalB, ok: errorFinalA < tolerancia && errorFinalB < tolerancia };
}

/**
 * Reconstrucción completa de un escenario.
 * @param decl {vA, vB} m/s declaradas al iniciar el frenado, o null
 */
export function reconstruirTodo(e, decl, { dt = 0.01, g = G, tPrevioMin = 0.4 } = {}) {
  const { ref, inc } = reconstruirConBanda(e, g);
  if (!inc) return { imposibleTotal: true, ref, factible: false, valido: false };
  const mu = ref.mu, a = mu * g;

  // Si no hay choque rígido posible, se muestra el mejor intento (sin giro) para que se vea por qué falla.
  const post = ref.factible
    ? { uA: ref.uAvec, uB: ref.uBvec, wA: ref.wA, wB: ref.wB }
    : { uA: ref.uA, uB: ref.uB, wA: 0, wB: 0 };
  const vImp = { A: ref.vA, B: ref.vB };
  const v0 = { A: ref.factible ? ref.v0A : Math.sqrt(ref.vA ** 2 + 2 * a * e.dPreA), B: ref.factible ? ref.v0B : Math.sqrt(ref.vB ** 2 + 2 * a * e.dPreB) };
  const tRef = { A: (v0.A - vImp.A) / a, B: (v0.B - vImp.B) / a };
  const tFrenEv = Math.max(tRef.A, tRef.B);
  const contacto = ref.contacto;

  let ap = null, tFrenDecl = 0;
  if (decl && ref.factible && ref.valido) {
    ap = aproximacion(e, mu, decl, g, tRef);
    tFrenDecl = Math.max(ap.A.tFren, ap.B.tFren);
  }
  const T = Math.max(tFrenEv, tFrenDecl) + tPrevioMin;
  const tIni = Math.max(0, T - tFrenEv - tPrevioMin);

  const planEv = {
    mu, T, contacto,
    A: { v0: v0.A, vImp: vImp.A, tFren: tRef.A, alcanza: true },
    B: { v0: v0.B, vImp: vImp.B, tFren: tRef.B, alcanza: true },
    post,
  };
  const evidencia = simularEscena(e, planEv, dt, g);

  let declaracion = null;
  if (ap) {
    const choca = ap.A.alcanza && ap.B.alcanza;
    const impacto = choca
      ? impactoRigido(contacto, { x: ap.A.vImp, y: 0 }, { x: 0, y: ap.B.vImp }, { mA: e.mA, mB: e.mB, IA: inercia(e.mA), IB: inercia(e.mB) })
      : null;
    const hay = impacto?.hayImpacto;
    const faltan = {
      A: ap.A.alcanza ? 0 : e.dPreA - (decl.vA * decl.vA) / (2 * a),
      B: ap.B.alcanza ? 0 : e.dPreB - (decl.vB * decl.vB) / (2 * a),
    };
    declaracion = simularEscena(e, {
      mu, T, contacto, faltan,
      A: { v0: decl.vA, vImp: ap.A.vImp, tFren: ap.A.tFren, alcanza: ap.A.alcanza },
      B: { v0: decl.vB, vImp: ap.B.vImp, tFren: ap.B.tFren, alcanza: ap.B.alcanza },
      post: hay ? { uA: impacto.uA, uB: impacto.uB, wA: impacto.wA, wB: impacto.wB } : null,
    }, dt, g);
  }

  return {
    inc, ref, T, tIni, contacto, evidencia, declaracion, factible: ref.factible, valido: !!ref.valido,
    verif: verificarPosiciones(e, evidencia, contacto),
    trasp: verificarSinTraspaso(evidencia),
    traspDecl: declaracion ? verificarSinTraspaso(declaracion) : null,
  };
}

/** Instante y profundidad del peor solapamiento (para resaltarlo en pantalla). */
export function solapamientoEn(muestra) {
  return penetracion(rectangulo(muestra.xA, muestra.yA, muestra.rA), rectangulo(muestra.xB, muestra.yB, muestra.rB));
}

/**
 * Cuando no existe un choque posible: qué falla, en números, y el ángulo de salida más cercano que sí lo haría posible.
 */
export function diagnosticarImposible(e, ref, g = G) {
  const c = ref.contacto;
  const aproxPost = Number.isFinite(c.e) && c.e < 0 ? -c.e * Math.abs(c.vn) : 0;
  const sugerir = (campo) => {
    let mejor = null;
    for (let d = 1; d <= 60; d++) {
      for (const sg of [1, -1]) {
        const th = e[campo] + (sg * d * Math.PI) / 180;
        if (th < 0 || th > 2 * Math.PI) continue;
        const r = refinar({ ...e, [campo]: th }, ref.mu, g);
        if (r.factible) { mejor = (th * 180) / Math.PI; break; }
      }
      if (mejor !== null) break;
    }
    return mejor;
  };
  return {
    motivo: ref.motivo, restitucion: c.e, rozamiento: c.rozamiento, acercamientoPost: aproxPost,
    sugerencia: { thetaA: sugerir('thetaA'), thetaB: sugerir('thetaB') },
  };
}

/**
 * Ángulos de salida cercanos que SÍ darían un choque posible (aproximado: usa el golpe de menor giro).
 * Asíncrono: cede el hilo entre pruebas para no congelar la interfaz.
 */
export async function sugerirAngulos(e, mu, g = G) {
  const ok = (campo, th) => {
    const e2 = { ...e, [campo]: th };
    const r = refinar(e2, mu, g);
    return r.factible && solapamientoPosterior(e2, r, g).ok;
  };
  const res = { thetaA: null, thetaB: null };
  for (const [clave, campo] of [['thetaA', 'thetaA'], ['thetaB', 'thetaB']]) {
    busqueda: for (let d = 1; d <= 45; d++) {
      for (const sg of [1, -1]) {
        const th = e[campo] + (sg * d * Math.PI) / 180;
        if (th < 0 || th > 2 * Math.PI) continue;
        await new Promise((r) => setTimeout(r, 0));
        if (ok(campo, th)) { res[clave] = (th * 180) / Math.PI; break busqueda; }
      }
    }
  }
  return res;
}
