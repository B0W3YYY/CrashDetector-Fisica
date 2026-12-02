// CrashDetector — geometría de contacto: vehículos como rectángulos que se TOCAN y no se traspasan.
// Sin dependencias del navegador. Unidades SI.
//
// El motor de crash.js trata cada vehículo como un punto (su centro de masa) y supone que ambos
// centros coinciden en el origen al chocar. Eso es imposible para cuerpos con tamaño. Aquí se
// reubica el instante del impacto: cada vehículo sigue su misma trayectoria (la dinámica no cambia
// porque es invariante a traslaciones), pero se desplaza lo justo para que los rectángulos queden
// tangentes en el instante del choque, con la línea de centros paralela a la dirección del impulso
// deducida de la evidencia. Así, si el impulso pasa por los dos centros de masa, el choque es
// central y el modelo sin giro es exacto.

export const VEHICULO = Object.freeze({ largo: 4.5, ancho: 1.9 });
export const MU_CARROCERIAS_MAX = 0.8; // rozamiento metal–metal plausible como cota superior

const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);

/** Rectángulo orientado: centro (x, y), rumbo r (rad desde +X). */
export function rectangulo(x, y, r, v = VEHICULO) {
  return { x, y, r, hl: v.largo / 2, hw: v.ancho / 2 };
}

/**
 * Profundidad de penetración entre dos rectángulos orientados (teorema de ejes separadores, SAT).
 * 0 si están separados o solo se tocan.
 */
export function penetracion(a, b) {
  const ea = [[Math.cos(a.r), Math.sin(a.r)], [-Math.sin(a.r), Math.cos(a.r)]];
  const eb = [[Math.cos(b.r), Math.sin(b.r)], [-Math.sin(b.r), Math.cos(b.r)]];
  const dx = b.x - a.x, dy = b.y - a.y;
  const radio = (r, e, u) => r.hl * Math.abs(u[0] * e[0][0] + u[1] * e[0][1]) + r.hw * Math.abs(u[0] * e[1][0] + u[1] * e[1][1]);
  let min = Infinity;
  for (const u of [...ea, ...eb]) {
    const profundidad = radio(a, ea, u) + radio(b, eb, u) - Math.abs(dx * u[0] + dy * u[1]);
    if (profundidad <= 0) return 0;
    if (profundidad < min) min = profundidad;
  }
  return min;
}

/**
 * Configuración de contacto deducida de la colisión (normal n de B hacia A).
 * Posiciones de los centros de masa en el instante del impacto: A en (xA, 0), B en (0, yB).
 * @returns {{xA:number,yB:number,cara:string,punto:{x:number,y:number},central:boolean,
 *   desfase:number,muNecesario:number,posible:boolean,motivo:string|null}}
 */
export function configurarContacto(col, v = VEHICULO) {
  const hl = v.largo / 2, hw = v.ancho / 2, s = (v.largo + v.ancho) / 2;
  if (!col.n) {
    return { xA: -s, yB: -s, cara: 'sin contacto', punto: { x: 0, y: 0 }, central: false, desfase: Infinity, muNecesario: 0, posible: false, motivo: 'sin-impulso' };
  }
  const nx = Math.abs(col.n.x), ny = Math.abs(col.n.y);
  // Los vehículos llegan siempre "por detrás" del cruce: ambos centros quedan en el lado negativo.
  const posible = col.n.x < -1e-9 && col.n.y > 1e-9;
  const k = s / Math.max(nx, ny, 1e-12);
  const xA = -k * nx, yB = -k * ny;

  let cara, punto, desfase, muNecesario;
  if (nx >= ny) {
    // el frente de A toca el costado de B (plano x = −hw)
    cara = 'frente de A contra el costado de B';
    const lo = Math.max(-hw, yB - hl), hi = Math.min(hw, yB + hl);
    const tau = -hw / xA;
    const yStar = yB * (1 - tau); // donde la línea de centros cruza el plano de contacto
    desfase = yStar < lo ? lo - yStar : yStar > hi ? yStar - hi : 0;
    punto = { x: -hw, y: clamp(yStar, lo, hi) };
    muNecesario = ny / nx;
  } else {
    // el frente de B toca el costado de A (plano y = −hw)
    cara = 'frente de B contra el costado de A';
    const lo = Math.max(-hw, xA - hl), hi = Math.min(hw, xA + hl);
    const tau = 1 + hw / yB;
    const xStar = tau * xA;
    desfase = xStar < lo ? lo - xStar : xStar > hi ? xStar - hi : 0;
    punto = { x: clamp(xStar, lo, hi), y: -hw };
    muNecesario = nx / ny;
  }
  return { xA, yB, cara, punto, central: desfase < 1e-6, desfase, muNecesario, posible, motivo: posible ? null : 'impulso-invertido' };
}

/**
 * Copia de una simulación con los centros reubicados según la geometría de contacto y con
 * la orientación del cuerpo fija (sin giro): A mira a +X y B a +Y durante todo el movimiento.
 */
export function ubicarEnContacto(sim, geo) {
  const muestras = sim.muestras.map((m) => ({
    ...m,
    xA: m.xA + geo.xA, yA: m.yA,
    xB: m.xB, yB: m.yB + geo.yB,
    rA: 0, rB: Math.PI / 2,
  }));
  const u = muestras[muestras.length - 1];
  return {
    ...sim,
    muestras,
    finales: { A: { x: u.xA, y: u.yA, r: 0 }, B: { x: u.xB, y: u.yB, r: Math.PI / 2 } },
  };
}

/** Recorre toda la simulación y mide la mayor penetración entre los dos cuerpos. */
export function verificarSinTraspaso(sim, v = VEHICULO, tolerancia = 1e-3) {
  let max = 0, en = -1;
  sim.muestras.forEach((m, i) => {
    const p = penetracion(rectangulo(m.xA, m.yA, m.rA, v), rectangulo(m.xB, m.yB, m.rB, v));
    if (p > max) { max = p; en = i; }
  });
  return { ok: max <= tolerancia, maxPenetracion: max, instante: en >= 0 ? sim.muestras[en].t : null };
}
