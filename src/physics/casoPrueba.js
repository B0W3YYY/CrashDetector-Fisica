// CrashDetector — caso de prueba con RESPUESTA CONOCIDA.
//
// Se construye "al revés" que el peritaje: se eligen las velocidades reales, se simula el choque
// hacia adelante y se registran, redondeadas como las mediría un perito en la escena
// (distancias a 0,1 m, ángulos a 1°), las marcas y posiciones finales. El software recibe SOLO
// esas mediciones y debe recuperar las velocidades que se eligieron al inicio.
import { G, ESCENARIO_EJEMPLO } from './crash.js';

const DEG = Math.PI / 180;

/**
 * Genera un caso hacia adelante a partir de la verdad física elegida.
 * @param {object} v verdad: masas, muReal, v0A/v0B (m/s al inicio de las marcas), dPreA/dPreB,
 *   alfaGrados (ángulo de la normal de contacto), restitucion
 */
export function generarCasoHaciaAdelante(v, g = G) {
  const a = v.muReal * g;
  const vA = Math.sqrt(v.v0A ** 2 - 2 * a * v.dPreA);
  const vB = Math.sqrt(v.v0B ** 2 - 2 * a * v.dPreB);
  // Normal de contacto (de B hacia A): A frena en x y es desviado hacia +y; B frena en y y es empujado a +x.
  // Con alfa ≤ ~23° el frente de A pega en el costado de B con el impulso pasando por los dos centros de masa
  // (choque central: sin giro) y con un rozamiento entre carrocerías de tan(alfa) ≈ 0,27.
  const al = v.alfaGrados * DEG;
  const n = { x: -Math.cos(al), y: Math.sin(al) };
  const mur = (v.mA * v.mB) / (v.mA + v.mB);
  const cierre = -(vA * n.x - vB * n.y);
  const J = (1 + v.restitucion) * mur * cierre;
  const uA = { x: vA + (J * n.x) / v.mA, y: (J * n.y) / v.mA };
  const uB = { x: -(J * n.x) / v.mB, y: vB - (J * n.y) / v.mB };
  const ang = (u) => { const t = Math.atan2(u.y, u.x); return t < 0 ? t + 2 * Math.PI : t; };
  const dPost = (u) => (u.x * u.x + u.y * u.y) / (2 * a);
  const ek = (m, s) => 0.5 * m * s * s;
  const ekAntes = ek(v.mA, vA) + ek(v.mB, vB);
  const ekDespues = ek(v.mA, Math.hypot(uA.x, uA.y)) + ek(v.mB, Math.hypot(uB.x, uB.y));
  const r1 = (x) => Math.round(x * 10) / 10;
  const grados = (t) => Math.round(t / DEG);
  return {
    // Lo que mide el perito (entradas del software):
    escenario: {
      mA: v.mA, mB: v.mB,
      dPreA: r1(v.dPreA), dPreB: r1(v.dPreB),
      dPostA: r1(dPost(uA)), dPostB: r1(dPost(uB)),
      thetaA: grados(ang(uA)) * DEG, thetaB: grados(ang(uB)) * DEG,
      muMin: v.muMin, muMax: v.muMax,
      vLimA: v.vLimA, vLimB: v.vLimB,
    },
    // La respuesta que el software NO conoce:
    verdad: {
      muReal: v.muReal,
      v0A: v.v0A, v0B: v.v0B, vA, vB,
      uA: Math.hypot(uA.x, uA.y), uB: Math.hypot(uB.x, uB.y),
      restitucion: v.restitucion,
      porcentajeDisipado: (100 * (ekAntes - ekDespues)) / ekAntes,
    },
  };
}

const kmh = (x) => x / 3.6;

/** Caso de prueba oficial: A circulaba a 78 km/h en una vía de 50 km/h; B a 52 km/h en una de 50. */
export const CASO_PRUEBA = (() => {
  const c = generarCasoHaciaAdelante({
    mA: 1500, mB: 1200, muReal: 0.72,
    v0A: kmh(78), v0B: kmh(52), dPreA: 18, dPreB: 8,
    alfaGrados: 15, restitucion: 0.2,
    muMin: 0.65, muMax: 0.8, vLimA: kmh(50), vLimB: kmh(50),
  });
  return Object.freeze({
    nombre: 'Caso de prueba (respuesta conocida)',
    descripcion: 'Intersección con vía de 50 km/h. A pasó el límite; B iba al límite. ' +
      'Cada conductor declara que iba a 50 km/h.',
    escenario: Object.freeze(c.escenario),
    declaracion: Object.freeze({ vA: kmh(50), vB: kmh(50) }),
    verdad: Object.freeze(c.verdad),
  });
})();

/** Ejemplo del Avance 2 (sin respuesta conocida) con declaraciones de ejemplo. */
export const CASO_EJEMPLO = Object.freeze({
  nombre: 'Ejemplo del Avance 2',
  descripcion: 'Escenario del README: sin respuesta conocida, útil para explorar el modelo.',
  escenario: ESCENARIO_EJEMPLO,
  declaracion: Object.freeze({ vA: kmh(40), vB: kmh(30) }),
  verdad: null,
});
