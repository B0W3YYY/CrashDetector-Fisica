// Capa de aplicación: convierte el formulario (unidades de escena) en una reconstrucción completa.
// No contiene fórmulas físicas: orquesta src/physics/*.
import { validarEscenario, reconstruirConMu, compararConLimite } from '../physics/crash.js';
import { compararDeclaracion } from '../physics/declaracion.js';
import { dictamen, construirPasosRigidos, evaluarCalidadRigida, orientacionFinal, num } from '../physics/informe.js';
import { reconstruirTodo, incertidumbreMedicionRigida } from '../physics/reconstruccion.js';

const DEG = Math.PI / 180;

/** Semilados posibles de la vista del plano (m). Se usa el menor que contiene todo el recorrido. */
export const NIVELES_VISTA = [20, 40, 80];

export const ETIQUETAS = {
  mA: 'Masa A', mB: 'Masa B',
  dPreA: 'Frenado previo A', dPreB: 'Frenado previo B',
  dPostA: 'Deslizamiento posterior A', dPostB: 'Deslizamiento posterior B',
  thetaA: 'Ángulo de salida A', thetaB: 'Ángulo de salida B',
  muMin: 'μ mínimo', muMax: 'μ máximo',
  vLimA: 'Límite de la vía A', vLimB: 'Límite de la vía B',
  vDeclA: 'Rapidez declarada A', vDeclB: 'Rapidez declarada B',
};

// [mínimo, máximo, unidad] en las unidades del formulario.
export const RANGOS = {
  mA: [800, 3500, 'kg'], mB: [800, 3500, 'kg'],
  dPreA: [0, 50, 'm'], dPreB: [0, 50, 'm'], dPostA: [0, 50, 'm'], dPostB: [0, 50, 'm'],
  thetaA: [0, 360, '°'], thetaB: [0, 360, '°'],
  muMin: [0.4, 0.9, ''], muMax: [0.4, 0.9, ''],
  vLimA: [30, 120, 'km/h'], vLimB: [30, 120, 'km/h'],
  vDeclA: [0, 250, 'km/h'], vDeclB: [0, 250, 'km/h'],
};

export const CAMPOS = Object.keys(ETIQUETAS);
const redondear = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

/** Caso (SI) → valores del formulario (grados, km/h). */
export function casoAFormulario(caso) {
  const e = caso.escenario;
  return {
    mA: e.mA, mB: e.mB, dPreA: e.dPreA, dPreB: e.dPreB, dPostA: e.dPostA, dPostB: e.dPostB,
    thetaA: redondear(e.thetaA / DEG, 4), thetaB: redondear(e.thetaB / DEG, 4),
    muMin: e.muMin, muMax: e.muMax,
    vLimA: redondear(e.vLimA * 3.6, 2), vLimB: redondear(e.vLimB * 3.6, 2),
    vDeclA: caso.declaracion ? redondear(caso.declaracion.vA * 3.6, 1) : null,
    vDeclB: caso.declaracion ? redondear(caso.declaracion.vB * 3.6, 1) : null,
  };
}

const aNumero = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));

/** Validación en unidades del formulario, con mensajes en lenguaje de perito. */
function validarFormulario(f) {
  for (const k of CAMPOS) {
    const v = aNumero(f[k]);
    const [min, max, u] = RANGOS[k];
    if (k.startsWith('vDecl') && Number.isNaN(v)) continue; // la declaración es opcional
    if (!Number.isFinite(v)) throw Object.assign(new Error(`${ETIQUETAS[k]}: ingrese un número.`), { campo: k });
    if (v < min || v > max) {
      throw Object.assign(new Error(`${ETIQUETAS[k]} debe estar entre ${min} y ${max}${u ? ' ' + u : ''}.`), { campo: k });
    }
  }
  if (aNumero(f.muMin) > aNumero(f.muMax)) {
    throw Object.assign(new Error('μ mínimo debe ser menor o igual que μ máximo.'), { campo: 'muMin' });
  }
  const dA = Number.isNaN(aNumero(f.vDeclA)), dB = Number.isNaN(aNumero(f.vDeclB));
  if (dA !== dB) {
    throw Object.assign(new Error('Ingrese la rapidez declarada de ambos conductores (o deje ambas vacías).'), { campo: dA ? 'vDeclA' : 'vDeclB' });
  }
}

export function formularioAEscenario(f) {
  const n = (k) => aNumero(f[k]);
  return {
    mA: n('mA'), mB: n('mB'),
    dPreA: n('dPreA'), dPreB: n('dPreB'), dPostA: n('dPostA'), dPostB: n('dPostB'),
    thetaA: n('thetaA') * DEG, thetaB: n('thetaB') * DEG,
    muMin: n('muMin'), muMax: n('muMax'),
    vLimA: n('vLimA') / 3.6, vLimB: n('vLimB') / 3.6,
  };
}

/** Rapidez de cada vehículo (km/h) en función de μ: base de la banda de incertidumbre continua. */
export function curvaMu(e, desde = 0.4, hasta = 0.9, n = 51) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const mu = desde + ((hasta - desde) * i) / (n - 1);
    const r = reconstruirConMu(e, mu);
    out.push({ mu, v0A: r.v0A * 3.6, v0B: r.v0B * 3.6, vA: r.vA * 3.6, vB: r.vB * 3.6 });
  }
  return out;
}

const reducir = (m, t0) => m.filter((s, i, a) => s.t >= t0 - 1e-9 && (i % 2 === 0 || i === a.length - 1));
const gps = (w) => (w * 180) / Math.PI;

/** Veredicto físico en lenguaje claro: ¿pudo ocurrir así?, ¿con giro?, ¿por qué no? */
function diagnosticar(e, rec) {
  const ref = rec.ref, c = ref.contacto;
  if (!rec.factible || !rec.valido) {
    const lineas = [];
    if (ref.factible && !ref.valido) {
      lineas.push(`Existe una posición del golpe cuyo impulso es posible, pero después los cuerpos, que giran mientras deslizan, se solaparían hasta ${num(ref.solapamiento.max, 2)} m (hacia t = ${num(ref.solapamiento.t, 2)} s). Un choque real no puede dejar así a los vehículos salvo que hubiera un segundo impacto que no está en los datos.`);
    } else if (ref.motivo === 'velocidad-negativa') {
      lineas.push('Con estos ángulos de salida, uno de los vehículos tendría que haber llegado al cruce en sentido contrario al supuesto (A en +X, B en +Y).');
    } else if (Number.isFinite(c.e) && c.e < 0) {
      lineas.push(`Para que los vehículos salgan hacia donde indica la evidencia, el impulso entre ellos debe tener una dirección que se calcula con la conservación del momento. Con esa dirección, justo después del choque los puntos de contacto seguirían acercándose a ${num(Math.abs(c.e * c.vn), 1)} m/s (restitución e = ${num(c.e, 2)}). Los cuerpos tendrían que atravesarse, y un choque real no deja eso.`);
    } else if (Number.isFinite(c.e) && c.e > 1) {
      lineas.push(`Los vehículos saldrían con más energía de la que traían (restitución e = ${num(c.e, 2)}): imposible.`);
    } else {
      lineas.push(`La dirección del impulso exige un rozamiento entre carrocerías de ${num(c.rozamiento, 2)}, mayor que cualquier rozamiento entre metales (≈ 0,8).`);
    }
    return {
      tipo: 'imposible', titulo: 'Estos datos no describen un choque posible',
      lineas, revisar: 'Revise los ángulos de salida y las distancias de deslizamiento (medidos desde el centro de masa, no desde el parachoques), la posición final de cada vehículo y las masas. Las velocidades de más abajo son solo una primera estimación sin giro y no son confiables.',
    };
  }
  const r = rec.inc.nominal;
  const gira = Math.abs(r.wA) > 0.05 || Math.abs(r.wB) > 0.05;
  if (gira) {
    return {
      tipo: 'giro', titulo: 'Choque posible, pero el golpe tuvo que ser descentrado y con giro',
      lineas: [
        `Para dejar a los vehículos donde indica la evidencia, el impulso no pudo pasar por los dos centros de masa. Eso hace girar a los cuerpos: A a ${num(Math.abs(gps(r.wA)), 0)} °/s y B a ${num(Math.abs(gps(r.wB)), 0)} °/s justo después del choque, y los hace dar vueltas mientras deslizan.`,
        `Orientación final prevista, desde +X: A ${num(orientacionFinal(r.psiFinalA), 0)}° y B ${num(orientacionFinal(r.psiFinalB), 0)}°. Es una predicción que se puede comprobar con las fotos de la escena: si los vehículos quedaron con otra orientación, algún dato de distancia o ángulo no es compatible.`,
      ],
      revisar: 'La evidencia no dice en qué punto exacto de la carrocería ocurrió el golpe. El programa elige el posible que menos hace girar; si conoce el punto de contacto o la orientación final, la reconstrucción mejora.',
    };
  }
  return {
    tipo: 'central', titulo: 'Choque posible y central: sin giro',
    lineas: ['La fuerza de contacto pasa por los dos centros de masa, así que ningún vehículo gira por el impacto, y los cuerpos se separan sin traspasarse.'],
    revisar: null,
  };
}

/**
 * Incertidumbre de masas, distancias y ángulos (solo si hay un choque rígido válido). Para cada vehículo
 * informa la banda total y si el veredicto frente al límite se mantiene al sumar los errores de medición.
 * Es un cálculo lento (16 reconstrucciones con giro): la interfaz lo pide en segundo plano, no en `analizar`.
 * @param {ReturnType<typeof analizar>} a análisis con estado 'ok'
 */
export function medirIncertidumbre(a) {
  if (a.estado !== 'ok') return null;
  const { e, rec, inc, dict } = a;
  if (!rec.factible || !rec.valido || inc.referencia !== 'rigido') return null;
  try {
    const m = incertidumbreMedicionRigida(e, inc);
    const vehiculos = dict.map((d) => {
      const t = m.total[d.id];
      const veredicto = compararConLimite(t.min, t.max, e[`vLim${d.id}`]);
      return { id: d.id, min: t.min * 3.6, max: t.max * 3.6, veredicto, seMantiene: veredicto === d.veredicto, veredictoMu: d.veredicto };
    });
    return { ...m, vehiculos };
  } catch { return null; }
}

/**
 * Reconstrucción completa para un formulario. Nunca lanza: devuelve estado 'ok', 'error', 'insuficiente',
 * 'imposible' o 'vacio' (formulario sin evidencia).
 */
export function analizar(f) {
  try {
    const vacio = (k) => f[k] === null || f[k] === undefined || f[k] === '';
    if (CAMPOS.filter((k) => !k.startsWith('vDecl')).every(vacio)) {
      return { estado: 'vacio', mensaje: 'Ingrese la evidencia de su caso para empezar la reconstrucción.' };
    }
    validarFormulario(f);
    const e = formularioAEscenario(f);
    if (e.dPostA === 0 && e.dPostB === 0) {
      return { estado: 'insuficiente', mensaje: 'Con ambas distancias post-impacto en 0 no hay momento posterior: no es posible reconstruir las velocidades.' };
    }
    validarEscenario(e);
    const hayDecl = !Number.isNaN(aNumero(f.vDeclA));
    const decl = hayDecl ? { vA: aNumero(f.vDeclA) / 3.6, vB: aNumero(f.vDeclB) / 3.6 } : null;

    const rec = reconstruirTodo(e, decl);
    if (rec.imposibleTotal) {
      return { estado: 'imposible', e, mensaje: 'Con estos ángulos de salida y distancias, la conservación del momento exigiría que un vehículo llegara al cruce en sentido contrario al supuesto (A hacia +X, B hacia +Y). Ningún choque posible los explica.' };
    }
    const { inc, evidencia: sim, declaracion: simDecl } = rec;
    const cmp = decl && simDecl ? compararDeclaracion(e, inc, decl, sim, simDecl) : null;
    const diag = diagnosticar(e, rec);

    const tIni = rec.tIni;
    let ext = 0, alcance = 0;
    const P = rec.contacto.P;
    for (const s of [sim, simDecl]) {
      if (!s) continue;
      for (const m of s.muestras) if (m.t >= tIni) ext = Math.max(ext, Math.abs(m.xA), Math.abs(m.yA), Math.abs(m.xB), Math.abs(m.yB));
      const u = s.muestras[s.muestras.length - 1];
      alcance = Math.max(alcance, Math.hypot(u.xA - P.x, u.yA - P.y), Math.hypot(u.xB - P.x, u.yB - P.y));
    }
    // Escala por niveles fijos (semilado de la vista en metros): el plano ya no se estira para que
    // cada caso llene la pantalla, así un frenado largo se ve más largo que uno corto.
    const extension = NIVELES_VISTA.find((n) => n >= ext + 3) ?? Math.ceil((ext + 3) / 80) * 80;
    const tMax = Math.max(sim.muestras[sim.muestras.length - 1].t, simDecl ? simDecl.muestras[simDecl.muestras.length - 1].t : 0);
    return {
      estado: 'ok', e, decl, inc, rec, verif: rec.verif, cmp, diag, finales: sim.finales, extension, alcance, tIni, tMax,
      impacto: P, trasp: rec.trasp, par: { T: rec.T, colision: rec.contacto }, geo: rec.contacto,
      sim, simDecl,
      dict: dictamen(e, inc),
      pasos: rec.factible ? construirPasosRigidos(e, inc, rec) : [],
      calidad: evaluarCalidadRigida(e, inc, rec),
      curva: curvaMu(e), // aproximación rápida sin giro; la rígida llega después, en segundo plano
      graf: { ev: reducir(sim.muestras, tIni), decl: simDecl ? reducir(simDecl.muestras, tIni) : null },
    };
  } catch (err) {
    return { estado: 'error', mensaje: err.message, campo: err.campo ?? null };
  }
}
