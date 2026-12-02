// CrashDetector — cuerpo rígido plano con giro (guiñada).
// Sin dependencias del navegador. Unidades SI.
//
// Qué añade respecto al modelo de partícula de crash.js:
//   · cada vehículo es un rectángulo con masa m e inercia I = m(L² + a²)/12;
//   · el impulso J de la colisión actúa en un punto de contacto P: además de cambiar la velocidad del
//     centro de masa (Δv = J/m, exactamente como en el modelo de partícula) produce un impulso angular
//     r × J que hace girar al vehículo;
//   · después del choque cada vehículo desliza con fricción cinética en sus cuatro ruedas, de modo que
//     el giro disipa energía y curva la trayectoria del centro de masa;
//   · el momento lineal total se conserva igual que antes, por lo que las velocidades previas siguen
//     saliendo de la conservación del momento. Lo que cambia es la rapidez de salida u, que se corrige
//     iterativamente para que el deslizamiento con giro termine EXACTAMENTE donde mide la evidencia.
// Con giro nulo, todo se reduce al modelo de partícula (propiedad verificada por pruebas).
import { G, clasificarColision } from './crash.js';
import { VEHICULO, MU_CARROCERIAS_MAX, rectangulo, penetracion } from './geometria.js';

const HL = VEHICULO.largo / 2, HW = VEHICULO.ancho / 2, S = HL + HW;
/** Contactos de las cuatro ruedas con el pavimento, en el sistema del vehículo (m). */
export const RUEDAS = Object.freeze([[1.35, 0.78], [1.35, -0.78], [-1.35, 0.78], [-1.35, -0.78]]);
/** Momento de inercia de un rectángulo homogéneo respecto a su centro (kg·m²). */
export const inercia = (m, v = VEHICULO) => (m * (v.largo ** 2 + v.ancho ** 2)) / 12;

const cruz = (a, b) => a.x * b.y - a.y * b.x;
const perp = (r) => ({ x: -r.y, y: r.x });
const punto = (a, b) => a.x * b.x + a.y * b.y;
const E_PARO = 0.1; // J: por debajo de esta energía cinética se da por detenido

/**
 * Deslizamiento libre con fricción de Coulomb en las cuatro ruedas (cada una soporta m·g/4).
 * Sin giro equivale a una desaceleración constante μ·g (mismo resultado que el modelo de partícula).
 * @returns {{x,y,psi,t,traza:Array|null}} estado final; traza = [t,x,y,ψ,vx,vy,ω] cada dt si registrar
 */
export function deslizar({ m, I, mu, g = G, x = 0, y = 0, psi = 0, vx, vy, w = 0, dt = 1e-3, registrar = false, tMax = 40 }) {
  const f0 = (mu * m * g) / 4;
  const traza = registrar ? [[0, x, y, psi, vx, vy, w]] : null;
  let t = 0;
  while (t < tMax) {
    if (0.5 * m * (vx * vx + vy * vy) + 0.5 * I * w * w < E_PARO) break;
    const c = Math.cos(psi), s = Math.sin(psi);
    let Fx = 0, Fy = 0, T = 0;
    for (let k = 0; k < 4; k++) {
      const px = RUEDAS[k][0], py = RUEDAS[k][1];
      const rx = c * px - s * py, ry = s * px + c * py;
      const wx = vx - w * ry, wy = vy + w * rx;
      const sp = Math.hypot(wx, wy);
      if (sp > 1e-9) {
        const fx = (-f0 * wx) / sp, fy = (-f0 * wy) / sp;
        Fx += fx; Fy += fy; T += rx * fy - ry * fx;
      }
    }
    vx += (Fx / m) * dt; vy += (Fy / m) * dt; w += (T / I) * dt;
    x += vx * dt; y += vy * dt; psi += w * dt; t += dt;
    if (traza) traza.push([t, x, y, psi, vx, vy, w]);
  }
  return { x, y, psi, t, traza };
}

/**
 * Evalúa una posición de golpe concreta. familia 'X': el frente de A toca el costado de B (plano x = −a/2);
 * familia 'Y': el frente de B toca el costado de A (plano y = −a/2). q = coordenada libre del centro de
 * masa que se desplaza (yB en X, xA en Y) y p = coordenada del punto de contacto a lo largo del plano.
 */
function evaluar(fam, q, p, d) {
  const { J, vA, vB, uA, uB, IA, IB, muMax } = d;
  const X = fam === 'X';
  const nC = X ? { x: -1, y: 0 } : { x: 0, y: 1 };
  const tC = X ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const Jn = punto(J, nC);
  const xA = X ? -S : q, yB = X ? q : -S;
  const P = X ? { x: -HW, y: p } : { x: p, y: -HW };
  const rA = { x: P.x - xA, y: P.y }, rB = { x: P.x, y: P.y - yB };
  const wA = cruz(rA, J) / IA, wB = -cruz(rB, J) / IB;
  const vn = punto({ x: vA.x - vB.x, y: vA.y - vB.y }, nC);
  const cA = { x: uA.x + wA * perp(rA).x, y: uA.y + wA * perp(rA).y };
  const cB = { x: uB.x + wB * perp(rB).x, y: uB.y + wB * perp(rB).y };
  const vnPost = punto({ x: cA.x - cB.x, y: cA.y - cB.y }, nC);
  const e = vn < -1e-9 ? -vnPost / vn : NaN;
  const rozamiento = Jn > 1e-9 ? Math.abs(punto(J, tC)) / Jn : Infinity;
  let viol = 0;
  if (!(Jn > 1e-9)) viol += 10 + Math.abs(Jn) * 1e-3;
  if (!(vn < -1e-9)) viol += 10;
  if (Number.isFinite(e)) viol += Math.max(0, -e) + Math.max(0, e - 1);
  if (Number.isFinite(rozamiento)) viol += Math.max(0, rozamiento - muMax);
  const costo = (cruz(rA, J) ** 2) / (2 * IA) + (cruz(rB, J) ** 2) / (2 * IB);
  return { fam, nC, tC, Jn, xA, yB, P, rA, rB, wA, wB, e, rozamiento, viol, costo, vn };
}

/**
 * Busca dónde pudo pegar cada vehículo para que el choque sea físicamente posible.
 * Un golpe es posible si (i) el impulso empuja los cuerpos uno contra el otro (Jn > 0),
 * (ii) justo después los puntos de contacto se separan sin ganar energía (0 ≤ e ≤ 1) y
 * (iii) el rozamiento entre carrocerías necesario es creíble (μc ≤ 0,8).
 * La evidencia no fija el lugar del golpe: se elige el posible que menos hace girar (menor energía de giro).
 */
export function buscarContacto(d) {
  const cand = [];
  const n = 41, m = 13;
  for (const fam of ['X', 'Y']) {
    const X = fam === 'X';
    for (let i = 0; i < n; i++) {
      const q = -S + 0.05 + ((2 * S - 0.1) * i) / (n - 1);
      const lo = X ? Math.max(-HW, q - HL) : Math.max(-HW, q - HL);
      const hi = X ? Math.min(HW, q + HL) : Math.min(HW, q + HL);
      if (hi <= lo) continue;
      for (let k = 0; k < m; k++) cand.push(evaluar(fam, q, lo + ((hi - lo) * k) / (m - 1), d));
    }
  }
  // Candidatos analíticos de choque central (línea de centros paralela al impulso, sin giro).
  const { J } = d;
  if (J.x < 0 && J.y > 0) {
    const yB = (S * J.y) / J.x;
    if (Math.abs(yB) < S) cand.push(evaluar('X', yB, yB * (1 - HW / S), d));
    const xA = (S * J.x) / J.y;
    if (Math.abs(xA) < S) cand.push(evaluar('Y', xA, xA * (1 - HW / S), d));
  }
  const posibles = cand.filter((c) => c.viol <= 1e-9);
  if (!posibles.length) {
    const mejor = cand.reduce((a, b) => (b.viol < a.viol ? b : a));
    return { ...mejor, factible: false, central: false, rango: null };
  }
  posibles.sort((a, b) => a.costo - b.costo);
  const mejor = posibles[0];
  // hasta 30 golpes alternativos repartidos entre los posibles (de menor a mayor giro)
  const candidatos = [];
  for (let i = 0; i < Math.min(30, posibles.length); i++) {
    const c = posibles[Math.round((i * (posibles.length - 1)) / Math.max(Math.min(30, posibles.length) - 1, 1))];
    candidatos.push({ fam: c.fam, q: c.fam === 'X' ? c.yB : c.xA, p: c.fam === 'X' ? c.P.y : c.P.x });
  }
  const rango = {
    wA: [Math.min(...posibles.map((c) => c.wA)), Math.max(...posibles.map((c) => c.wA))],
    wB: [Math.min(...posibles.map((c) => c.wB)), Math.max(...posibles.map((c) => c.wB))],
    n: posibles.length,
  };
  return { ...mejor, factible: true, central: Math.abs(mejor.wA) < 1e-6 && Math.abs(mejor.wB) < 1e-6, rango, candidatos, parametros: { fam: mejor.fam, q: mejor.fam === 'X' ? mejor.yB : mejor.xA, p: mejor.fam === 'X' ? mejor.P.y : mejor.P.x } };
}

/**
 * Ley de impacto con giro. Se mantienen la geometría del golpe, la restitución e y el cociente
 * ρ = Jt/Jn que reveló la evidencia, y se aplican a otras rapideces de llegada (p. ej., las declaradas).
 * @returns {{uA,uB,wA,wB,J,hayImpacto}}
 */
export function impactoRigido(c, vA, vB, { mA, mB, IA, IB }) {
  const nada = () => ({ uA: { ...vA }, uB: { ...vB }, wA: 0, wB: 0, J: { x: 0, y: 0 }, hayImpacto: false });
  const vn = punto({ x: vA.x - vB.x, y: vA.y - vB.y }, c.nC);
  if (vn >= -1e-9) return nada();
  const d = { x: c.nC.x + c.rho * c.tC.x, y: c.nC.y + c.rho * c.tC.y };
  const K = 1 / mA + 1 / mB + (cruz(c.rA, d) / IA) * punto(perp(c.rA), c.nC) + (cruz(c.rB, d) / IB) * punto(perp(c.rB), c.nC);
  const Jn = (-(1 + c.e) * vn) / K;
  const J = { x: Jn * d.x, y: Jn * d.y };
  return {
    uA: { x: vA.x + J.x / mA, y: vA.y + J.y / mA },
    uB: { x: vB.x - J.x / mB, y: vB.y - J.y / mB },
    wA: cruz(c.rA, J) / IA, wB: -cruz(c.rB, J) / IB, J, hayImpacto: true,
  };
}

/**
 * Reconstrucción inversa con giro para un μ dado. Parte de la estimación sin giro (u = √(2μgd)) y la corrige
 * hasta que el deslizamiento con giro termine en la posición medida de cada vehículo.
 * @returns resultado con `factible` (¿existe un choque rígido posible?) y todas las magnitudes de la reconstrucción.
 */
export function refinar(e, mu, g = G, forzado = null, muCarroceria = MU_CARROCERIAS_MAX) {
  const mA = e.mA, mB = e.mB, IA = inercia(mA), IB = inercia(mB);
  const meta = {
    A: { x: e.dPostA * Math.cos(e.thetaA), y: e.dPostA * Math.sin(e.thetaA) },
    B: { x: e.dPostB * Math.cos(e.thetaB), y: e.dPostB * Math.sin(e.thetaB) },
  };
  const arranque = (id, d, th) => ({ x: Math.cos(th) * Math.sqrt(2 * mu * g * d), y: Math.sin(th) * Math.sqrt(2 * mu * g * d) });
  let uA = arranque('A', e.dPostA, e.thetaA), uB = arranque('B', e.dPostB, e.thetaB);
  const u0 = { A: Math.hypot(uA.x, uA.y), B: Math.hypot(uB.x, uB.y) };
  let c = null, iter = 0, residuo = Infinity, sa = null, sb = null;

  for (iter = 1; iter <= 80; iter++) {
    const vA = { x: (mA * uA.x + mB * uB.x) / mA, y: 0 };
    const vB = { x: 0, y: (mA * uA.y + mB * uB.y) / mB };
    const J = { x: mA * (uA.x - vA.x), y: mA * uA.y };
    const dat = { J, vA, vB, uA, uB, mA, mB, IA, IB, muMax: muCarroceria };
    if (forzado) {
      const ev = evaluar(forzado.fam, forzado.q, forzado.p, dat);
      c = { ...ev, factible: ev.viol <= 1e-9, central: Math.abs(ev.wA) < 1e-6 && Math.abs(ev.wB) < 1e-6, rango: null, candidatos: [], parametros: forzado };
    } else c = buscarContacto(dat);
    if (!(vA.x > 0 && vB.y > 0) || !c.factible) {
      return { factible: false, mu, contacto: c, u0, uA, uB, vA: vA.x, vB: vB.y, motivo: !(vA.x > 0 && vB.y > 0) ? 'velocidad-negativa' : 'contacto-imposible', iter };
    }
    sa = deslizar({ m: mA, I: IA, mu, g, vx: uA.x, vy: uA.y, w: c.wA, psi: 0 });
    sb = deslizar({ m: mB, I: IB, mu, g, x: 0, y: 0, vx: uB.x, vy: uB.y, w: c.wB, psi: Math.PI / 2 });
    const eA = { x: meta.A.x - sa.x, y: meta.A.y - sa.y }, eB = { x: meta.B.x - sb.x, y: meta.B.y - sb.y };
    residuo = Math.max(Math.hypot(eA.x, eA.y), Math.hypot(eB.x, eB.y));
    if (residuo < 5e-5) break;
    const corregir = (u, s, m_) => {
      const dp = Math.hypot(s.x, s.y), dm = Math.hypot(m_.x, m_.y);
      const k = dp > 1e-9 ? Math.sqrt(dm / dp) : 1;
      const dphi = Math.atan2(m_.y, m_.x) - Math.atan2(s.y, s.x);
      const ang = Math.atan2(u.y, u.x) + Math.atan2(Math.sin(dphi), Math.cos(dphi));
      const mod = Math.hypot(u.x, u.y) * k;
      return { x: mod * Math.cos(ang), y: mod * Math.sin(ang) };
    };
    uA = corregir(uA, sa, meta.A); uB = corregir(uB, sb, meta.B);
  }

  const vA = (mA * uA.x + mB * uB.x) / mA, vB = (mA * uA.y + mB * uB.y) / mB;
  const v0 = (v, d) => Math.sqrt(v * v + 2 * mu * g * d);
  const J = { x: mA * (uA.x - vA), y: mA * uA.y };
  const Jn = punto(J, c.nC);
  const contacto = { ...c, rho: punto(J, c.tC) / Jn, Jn };
  const ek = (m, vx, vy, I, w) => 0.5 * m * (vx * vx + vy * vy) + 0.5 * I * w * w;
  const ekAntes = 0.5 * mA * vA * vA + 0.5 * mB * vB * vB;
  const ekDespues = ek(mA, uA.x, uA.y, IA, c.wA) + ek(mB, uB.x, uB.y, IB, c.wB);
  const ekInicial = 0.5 * mA * v0(vA, e.dPreA) ** 2 + 0.5 * mB * v0(vB, e.dPreB) ** 2;
  const perdida = ekAntes - ekDespues;
  const porcentaje = (100 * perdida) / ekAntes;
  const uAm = Math.hypot(uA.x, uA.y), uBm = Math.hypot(uB.x, uB.y);
  return {
    factible: true, mu, contacto, iter, residuo, convergio: residuo < 1e-3, u0,
    uA: uAm, uB: uBm, uAvec: uA, uBvec: uB, wA: c.wA, wB: c.wB, J,
    vA, vB, v0A: v0(vA, e.dPreA), v0B: v0(vB, e.dPreB),
    psiFinalA: sa.psi, psiFinalB: sb.psi,
    ekInicial, ekImpactoAntes: ekAntes, ekImpactoDespues: ekDespues,
    ekRotacion: 0.5 * IA * c.wA ** 2 + 0.5 * IB * c.wB ** 2,
    energiaDisipadaChoque: perdida, porcentajeDisipadoChoque: porcentaje,
    energiaFriccionPre: ekInicial - ekAntes, energiaFriccionPost: ekDespues,
    clasificacion: clasificarColision(porcentaje, false),
  };
}

/**
 * ¿Se solapan los cuerpos en algún instante después del choque? Cuerpos rígidos que giran mientras
 * deslizan no pueden atravesarse: si lo hicieran, la evidencia exigiría un segundo impacto no modelado.
 */
export function solapamientoPosterior(e, r, g = G) {
  const sa = deslizar({ m: e.mA, I: inercia(e.mA), mu: r.mu, g, psi: 0, vx: r.uAvec.x, vy: r.uAvec.y, w: r.wA, registrar: true }).traza;
  const sb = deslizar({ m: e.mB, I: inercia(e.mB), mu: r.mu, g, psi: Math.PI / 2, vx: r.uBvec.x, vy: r.uBvec.y, w: r.wB, registrar: true }).traza;
  const { xA, yB } = r.contacto;
  let max = 0, t = null;
  const n = Math.max(sa.length, sb.length);
  for (let i = 0; i < n; i += 5) {
    const a = sa[Math.min(i, sa.length - 1)], b = sb[Math.min(i, sb.length - 1)];
    const p = penetracion(rectangulo(xA + a[1], a[2], a[3]), rectangulo(b[1], yB + b[2], b[3]));
    if (p > max) { max = p; t = i * 1e-3; }
  }
  return { ok: max <= 1e-3, max, t };
}
