// CrashDetector — incertidumbre de las mediciones (masas, distancias y ángulos).
// Complementa la banda de μ: cada medición del perito tiene un margen de error, y aquí se calcula
// cuánto mueve ese margen la rapidez reconstruida. Funciones puras, sin dependencias de la interfaz.

const DEG = Math.PI / 180;

/**
 * Márgenes por defecto (semiancho del error de cada medición).
 * - masa: ±3 % (masa en vacío de la ficha técnica + ocupantes y carga, que el perito estima).
 * - distancia: ±0,1 m (cinta métrica sobre huellas de bordes difusos; el caso de prueba redondea a 0,1 m).
 * - ángulo: ±1° (dirección de salida medida con transportador sobre el croquis; el caso de prueba redondea a 1°).
 */
export const MARGENES_MEDICION = Object.freeze({ masa: 0.03, distancia: 0.1, angulo: 1 * DEG });

/** Mediciones que se perturban: campo del escenario, tipo de margen y unidad para mostrarlo. */
export const VARIABLES_MEDICION = Object.freeze([
  { campo: 'mA', tipo: 'masa' }, { campo: 'mB', tipo: 'masa' },
  { campo: 'dPreA', tipo: 'distancia' }, { campo: 'dPreB', tipo: 'distancia' },
  { campo: 'dPostA', tipo: 'distancia' }, { campo: 'dPostB', tipo: 'distancia' },
  { campo: 'thetaA', tipo: 'angulo' }, { campo: 'thetaB', tipo: 'angulo' },
]);

/** Escenario con un campo desplazado en ±margen. Las distancias no pueden ser negativas. */
function perturbar(e, { campo, tipo }, signo, margenes) {
  const m = margenes[tipo];
  let valor;
  if (tipo === 'masa') valor = e[campo] * (1 + signo * m);
  else if (tipo === 'distancia') valor = Math.max(0, e[campo] + signo * m);
  else valor = e[campo] + signo * m;
  return { ...e, [campo]: valor };
}

const intentar = (reconstruir, e) => {
  try {
    const r = reconstruir(e);
    return r && Number.isFinite(r.v0A) && Number.isFinite(r.v0B) ? r : null;
  } catch { return null; }
};

/**
 * Sensibilidad uno a uno (one-at-a-time): cada medición se mueve ±margen dejando las demás fijas.
 * El efecto de una medición es el mayor cambio de v0 entre +margen y −margen (se evalúan los dos lados
 * porque la relación no es lineal: v0 ∝ √d). Los errores de medición son independientes, así que se
 * combinan en suma cuadrática (RSS, criterio de la GUM a primer orden); la suma lineal es la cota del peor caso.
 *
 * @param {object} e escenario en SI
 * @param {(e:object)=>{v0A:number,v0B:number}|null} reconstruir reconstrucción a μ fijo (partícula o rígida)
 * @param {object} [margenes=MARGENES_MEDICION]
 * @returns {{nominal:{v0A,v0B}, variables:Array<{campo,tipo,margen,dA,dB,lados}>, rss:{A,B}, suma:{A,B}, completa:boolean}}
 *          dA, dB en m/s; `lados` = cuántos de los dos lados (±) dieron un choque posible.
 */
export function sensibilidadMedicion(e, reconstruir, margenes = MARGENES_MEDICION) {
  const nominal = intentar(reconstruir, e);
  if (!nominal) throw new Error('La reconstrucción nominal no es posible: no hay incertidumbre que propagar.');
  const variables = VARIABLES_MEDICION.map((v) => {
    let dA = 0, dB = 0, lados = 0;
    for (const s of [1, -1]) {
      const r = intentar(reconstruir, perturbar(e, v, s, margenes));
      if (!r) continue;
      lados++;
      dA = Math.max(dA, Math.abs(r.v0A - nominal.v0A));
      dB = Math.max(dB, Math.abs(r.v0B - nominal.v0B));
    }
    return { campo: v.campo, tipo: v.tipo, margen: margenes[v.tipo], dA, dB, lados };
  });
  const rss = (k) => Math.sqrt(variables.reduce((s, v) => s + v[k] ** 2, 0));
  const suma = (k) => variables.reduce((s, v) => s + v[k], 0);
  return {
    nominal: { v0A: nominal.v0A, v0B: nominal.v0B },
    variables,
    rss: { A: rss('dA'), B: rss('dB') },
    suma: { A: suma('dA'), B: suma('dB') },
    completa: variables.every((v) => v.lados === 2),
  };
}

/**
 * Banda total de v0 (m/s): el intervalo de μ (peor caso, ya calculado) ampliado a cada lado con la
 * incertidumbre combinada de las mediciones (RSS). Es conservadora: no supone que los errores se compensen con μ.
 * @param {{min:object,max:object}} inc banda de μ (propagarIncertidumbre o reconstruirConBanda)
 * @param {ReturnType<typeof sensibilidadMedicion>} sens
 */
export function bandaTotal(inc, sens) {
  return {
    A: { min: Math.max(0, inc.min.v0A - sens.rss.A), max: inc.max.v0A + sens.rss.A },
    B: { min: Math.max(0, inc.min.v0B - sens.rss.B), max: inc.max.v0B + sens.rss.B },
  };
}
