// CrashDetector — contenido del informe pericial (texto y números, sin DOM).
// Convierte la reconstrucción en un dictamen legible y en un razonamiento paso a paso
// que cualquiera puede auditar con una calculadora.
import { G, compararConLimite, verificarReconstruccion } from './crash.js';
import { VEHICULO, MU_CARROCERIAS_MAX } from './geometria.js';

export const num = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '—');
export const kmh = (v, d = 1) => num(v * 3.6, d);
const kJ = (j, d = 1) => num(j / 1000, d);
const grad = (r) => (r * 180) / Math.PI;

/** Mitad del ancho de la banda y su centro, en km/h. */
function centroYSemiancho(min, nominal, max) {
  return { min: min * 3.6, max: max * 3.6, centro: nominal * 3.6, semi: ((max - min) / 2) * 3.6 };
}

const fraseMagnitud = ({ centro, semi }) =>
  `${num(centro, 0)} ± ${num(semi, semi < 1 ? 1 : 0)} km/h`;

/**
 * Dictamen por vehículo: frase legible + veredicto frente al límite legal.
 * El límite se compara con la rapidez que llevaba el conductor en la vía (antes de frenar, v₀);
 * también se informa la rapidez con la que llegó al punto de impacto.
 */
export function dictamen(e, inc) {
  return ['A', 'B'].map((id) => {
    const lim = e[`vLim${id}`];
    const v0 = centroYSemiancho(inc.min[`v0${id}`], inc.nominal[`v0${id}`], inc.max[`v0${id}`]);
    const vi = centroYSemiancho(inc.min[`v${id}`], inc.nominal[`v${id}`], inc.max[`v${id}`]);
    const veredicto = compararConLimite(inc.min[`v0${id}`], inc.max[`v0${id}`], lim);
    const limKmh = num(lim * 3.6, 0);
    const detalle = {
      excede: `Incluso con el extremo más bajo del rango (${num(v0.min)} km/h) superaba el límite de ${limKmh} km/h.`,
      'no excede': `Incluso con el extremo más alto del rango (${num(v0.max)} km/h) respetaba el límite de ${limKmh} km/h.`,
      indeterminado: `El rango ${num(v0.min)}–${num(v0.max)} km/h contiene el límite de ${limKmh} km/h: la evidencia no permite afirmar si lo superaba.`,
    }[veredicto];
    return {
      id, veredicto, detalle, v0, vImpacto: vi, limite: lim * 3.6,
      frase: `El vehículo ${id} circulaba a ${fraseMagnitud(v0)} en una vía de ${limKmh} km/h.`,
      fraseImpacto: `Llegó al punto de impacto a ${fraseMagnitud(vi)}.`,
    };
  });
}

/**
 * Reconstrucción paso a paso con fórmula, sustitución y resultado de cada cálculo.
 * Usa el μ nominal; el paso 7 amplía el resultado a la banda completa.
 */
export function construirPasos(e, inc, verif, col = null, geo = null) {
  const r = inc.nominal;
  const mu = r.mu;
  const g = G;
  const L = (formula, sustitucion, resultado) => ({ formula, sustitucion, resultado });
  const ang = (id) => num(grad(e[`theta${id}`]), 0);
  const px = (m, u, th) => m * u * Math.cos(th);
  const py = (m, u, th) => m * u * Math.sin(th);
  const pAx = px(e.mA, r.uA, e.thetaA), pAy = py(e.mA, r.uA, e.thetaA);
  const pBx = px(e.mB, r.uB, e.thetaB), pBy = py(e.mB, r.uB, e.thetaB);
  const nIc = (k) => `${kmh(inc.min[k])} – ${kmh(inc.max[k])} km/h`;

  return [
    {
      id: 'datos', titulo: 'Datos de la escena',
      explicacion: 'Se trabaja en el sistema SI. El origen es el punto de impacto; A circula en +X y B en +Y antes del choque. Los ángulos de salida se miden desde +X, en sentido antihorario.',
      lineas: [
        L('μ nominal = (μmín + μmáx) / 2', `(${num(e.muMin, 2)} + ${num(e.muMax, 2)}) / 2`, `μ = ${num(mu, 3)}`),
        L('g', '', `${num(g, 2)} m/s²`),
        L('Masas', '', `mA = ${num(e.mA, 0)} kg, mB = ${num(e.mB, 0)} kg`),
        L('Marcas de frenado previas', '', `dpreA = ${num(e.dPreA)} m, dpreB = ${num(e.dPreB)} m`),
        L('Deslizamiento posterior', '', `dpostA = ${num(e.dPostA)} m, dpostB = ${num(e.dPostB)} m`),
        L('Ángulos de salida', '', `θA = ${ang('A')}°, θB = ${ang('B')}°`),
      ],
    },
    {
      id: 'post', titulo: 'Del reposo final hacia atrás: rapidez justo después del impacto',
      explicacion: 'Desde que se separan hasta detenerse, la fricción cinética es la única fuerza que hace trabajo. Teorema trabajo–energía: ½·m·u² = μ·m·g·d, por lo que la masa se cancela.',
      lineas: [
        L('u = √(2·μ·g·dpost)  (vehículo A)', `√(2 · ${num(mu, 3)} · ${num(g, 2)} · ${num(e.dPostA)})`, `uA = ${num(r.uA, 2)} m/s = ${kmh(r.uA)} km/h`),
        L('u = √(2·μ·g·dpost)  (vehículo B)', `√(2 · ${num(mu, 3)} · ${num(g, 2)} · ${num(e.dPostB)})`, `uB = ${num(r.uB, 2)} m/s = ${kmh(r.uB)} km/h`),
      ],
    },
    {
      id: 'momento-post', titulo: 'Momento lineal justo después del impacto',
      explicacion: 'Con la rapidez y el ángulo de salida se obtienen las componentes del momento de cada vehículo.',
      lineas: [
        L('p′ₓ = m·u·cos θ,  p′ᵧ = m·u·sen θ  (A)', `${num(e.mA, 0)} · ${num(r.uA, 2)} · (cos ${ang('A')}°, sen ${ang('A')}°)`, `p′A = (${num(pAx, 0)}, ${num(pAy, 0)}) kg·m/s`),
        L('p′ₓ = m·u·cos θ,  p′ᵧ = m·u·sen θ  (B)', `${num(e.mB, 0)} · ${num(r.uB, 2)} · (cos ${ang('B')}°, sen ${ang('B')}°)`, `p′B = (${num(pBx, 0)}, ${num(pBy, 0)}) kg·m/s`),
        L('Σp′ = p′A + p′B', `(${num(pAx, 0)} + ${num(pBx, 0)}, ${num(pAy, 0)} + ${num(pBy, 0)})`, `Σp′ = (${num(pAx + pBx, 0)}, ${num(pAy + pBy, 0)}) kg·m/s`),
      ],
    },
    {
      id: 'conservacion', titulo: 'Conservación del momento: velocidades justo antes del impacto',
      explicacion: 'Durante el choque las fuerzas internas son enormes y la fricción con el piso es despreciable en esa fracción de segundo, así que Σp antes = Σp después, por componentes. Como A venía en +X y B en +Y, cada ecuación despeja una incógnita.',
      lineas: [
        L('Eje X:  mA·vA = p′Aₓ + p′Bₓ', `vA = (${num(pAx, 0)} + ${num(pBx, 0)}) / ${num(e.mA, 0)}`, `vA = ${num(r.vA, 2)} m/s = ${kmh(r.vA)} km/h`),
        L('Eje Y:  mB·vB = p′Aᵧ + p′Bᵧ', `vB = (${num(pAy, 0)} + ${num(pBy, 0)}) / ${num(e.mB, 0)}`, `vB = ${num(r.vB, 2)} m/s = ${kmh(r.vB)} km/h`),
      ],
    },
    {
      id: 'pre', titulo: 'Hacia atrás por el frenado previo: rapidez al iniciar las marcas',
      explicacion: 'Las marcas de frenado antes del choque permiten volver atrás: ½·m·v₀² = ½·m·v² + μ·m·g·dpre.',
      lineas: [
        L('v₀ = √(v² + 2·μ·g·dpre)  (A)', `√(${num(r.vA, 2)}² + 2 · ${num(mu, 3)} · ${num(g, 2)} · ${num(e.dPreA)})`, `v₀A = ${num(r.v0A, 2)} m/s = ${kmh(r.v0A)} km/h`),
        L('v₀ = √(v² + 2·μ·g·dpre)  (B)', `√(${num(r.vB, 2)}² + 2 · ${num(mu, 3)} · ${num(g, 2)} · ${num(e.dPreB)})`, `v₀B = ${num(r.v0B, 2)} m/s = ${kmh(r.v0B)} km/h`),
      ],
    },
    {
      id: 'energia', titulo: 'Energía disipada en la deformación y tipo de colisión',
      explicacion: 'La energía cinética que desaparece entre justo antes y justo después del impacto se invirtió en deformar carrocerías, calor y sonido.',
      lineas: [
        L('Ek antes = ½·mA·vA² + ½·mB·vB²', '', `${kJ(r.ekImpactoAntes)} kJ`),
        L('Ek después = ½·mA·uA² + ½·mB·uB²', '', `${kJ(r.ekImpactoDespues)} kJ`),
        L('ΔE = Ek antes − Ek después', `${kJ(r.ekImpactoAntes)} − ${kJ(r.ekImpactoDespues)}`, `${kJ(r.energiaDisipadaChoque)} kJ = ${num(r.porcentajeDisipadoChoque)} % de la energía de impacto`),
        L('Clasificación', 'según el % de energía perdida', r.clasificacion),
        L('Balance: Ek₀ = Wfricción,pre + ΔE + Wfricción,post', `${kJ(r.energiaFriccionPre)} + ${kJ(r.energiaDisipadaChoque)} + ${kJ(r.energiaFriccionPost)}`, `${kJ(r.energiaFriccionPre + r.energiaDisipadaChoque + r.energiaFriccionPost)} kJ  (Ek₀ = ${kJ(r.ekInicial)} kJ)`),
      ],
    },
    ...(col && geo && col.n ? [{
      id: 'contacto', titulo: 'Cómo se tocan los vehículos: sin traspasarse',
      explicacion: `Los vehículos son rectángulos de ${num(VEHICULO.largo)} × ${num(VEHICULO.ancho)} m. El impulso sobre A, J = mA·(u⃗A − v⃗A), da la dirección de la fuerza de contacto. Si esa fuerza pasa por los dos centros de masa el choque es central (no hay giro) y los rectángulos quedan tangentes en el instante del impacto.`,
      lineas: [
        L('Normal del impulso n = J / |J|', `J = (${num(col.impulso * col.n.x, 0)}, ${num(col.impulso * col.n.y, 0)}) N·s`, `n = (${num(col.n.x, 3)}, ${num(col.n.y, 3)})`),
        L('Restitución e = −(v⃗rel,post·n)/(v⃗rel,pre·n)', `${num(col.separacion, 2)} / ${num(col.aproximacion, 2)}`, `e = ${num(col.restitucion, 2)}`),
        L('Centros tangentes: s = (L + a)/2, k = s / máx(|nx|, |ny|)', `(${num(VEHICULO.largo)} + ${num(VEHICULO.ancho)}) / 2 = ${num((VEHICULO.largo + VEHICULO.ancho) / 2, 2)} m`, `A en (${num(geo.xA, 2)}; 0) m, B en (0; ${num(geo.yB, 2)}) m`),
        L('Superficies en contacto', '', geo.cara),
        L('Línea de centros contra la zona de contacto', `desfase = ${num(geo.desfase, 2)} m`, geo.central ? 'choque central: sin giro ✔' : 'NO es central: el modelo sin giro es aproximado ✘'),
        L('Rozamiento necesario entre carrocerías μc = |componente tangencial| / |normal|', '', `μc = ${num(geo.muNecesario, 2)} (límite ${num(MU_CARROCERIAS_MAX, 1)})`),
      ],
    }] : []),
    {
      id: 'incertidumbre', titulo: 'Propagación de la incertidumbre del coeficiente de fricción',
      explicacion: 'Todas las rapideces reconstruidas son proporcionales a √μ, por lo tanto son monótonas en μ y el rango completo se obtiene evaluando solo los extremos μmín y μmáx.',
      lineas: [
        L('v(μ) ∝ √μ', `μ de ${num(e.muMin, 2)} a ${num(e.muMax, 2)}`, `factor ${num(Math.sqrt(e.muMin / mu), 3)} … ${num(Math.sqrt(e.muMax / mu), 3)} sobre el valor nominal`),
        L('v₀A', '', nIc('v0A')),
        L('v₀B', '', nIc('v0B')),
        L('vA en el impacto', '', nIc('vA')),
        L('vB en el impacto', '', nIc('vB')),
      ],
    },
    {
      id: 'verificacion', titulo: 'Verificación obligatoria: simulación hacia adelante',
      explicacion: 'Con las rapideces calculadas se simula el accidente desde el principio. Si la reconstrucción es correcta, los vehículos deben terminar exactamente donde quedaron en la escena.',
      lineas: [
        L('Error de posición final, vehículo A', 'distancia simulada − dpostA', `${verif.errorFinalA.toExponential(1).replace('.', ',')} m`),
        L('Error de posición final, vehículo B', 'distancia simulada − dpostB', `${verif.errorFinalB.toExponential(1).replace('.', ',')} m`),
        L('Resultado', 'tolerancia 1 µm', verif.ok ? 'La simulación reproduce la evidencia ✔' : 'La simulación NO reproduce la evidencia ✘'),
      ],
    },
  ];
}

/**
 * Controles de calidad: qué tan bien se sostienen las conclusiones y cuánto se parece
 * la simulación a la física de la escena.
 * @returns {{checks:Array, aprobados:number, total:number}}
 */
export function evaluarCalidad(e, inc, sim, colision, geo = null, trasp = null) {
  const r = inc.nominal;
  const verif = verificarReconstruccion(e, sim);
  const checks = [];

  const errMax = Math.max(verif.errorFinalA, verif.errorFinalB);
  checks.push({
    id: 'posiciones', titulo: 'La simulación termina donde dice la evidencia',
    ok: verif.ok,
    valor: errMax < 1e-6 ? 'error < 1 µm' : `error ${num(errMax, 3)} m`,
    detalle: `Diferencia entre la posición final simulada y la medida en la escena: A ${verif.errorFinalA.toExponential(1).replace('.', ',')} m, B ${verif.errorFinalB.toExponential(1).replace('.', ',')} m.`,
  });

  const i = sim.muestras.findIndex((m) => m.t >= sim.tImpacto);
  const a = sim.muestras[Math.max(i - 1, 0)], b = sim.muestras[i];
  const pa = Math.hypot(a.pxA + a.pxB, a.pyA + a.pyB), pb = Math.hypot(b.pxA + b.pxB, b.pyA + b.pyB);
  const salto = Math.abs(pb - pa) / pa;
  checks.push({
    id: 'momento', titulo: 'El momento total se conserva en el impacto',
    ok: salto < 0.01,
    valor: `salto ${num(100 * salto, 2)} %`,
    detalle: `Entre los dos pasos de tiempo vecinos al impacto |Σp| cambia de ${num(pa, 0)} a ${num(pb, 0)} kg·m/s (solo la fricción de un paso de 0,01 s).`,
  });

  const cierre = Math.abs(r.ekInicial - (r.energiaFriccionPre + r.energiaDisipadaChoque + r.energiaFriccionPost)) / r.ekInicial;
  checks.push({
    id: 'energia', titulo: 'El balance de energía cierra',
    ok: cierre < 1e-6,
    valor: `residuo ${cierre.toExponential(1).replace('.', ',')}`,
    detalle: 'Ek inicial = trabajo de fricción previo + energía de deformación + trabajo de fricción posterior.',
  });

  checks.push({
    id: 'no-crea-energia', titulo: 'El choque no crea energía',
    ok: r.porcentajeDisipadoChoque >= -1e-6,
    valor: `${num(r.porcentajeDisipadoChoque)} % disipado`,
    detalle: 'Una colisión real solo puede perder (o conservar) energía cinética; ganarla indica datos inconsistentes.',
  });

  checks.push({
    id: 'restitucion', titulo: 'Restitución físicamente posible (0 ≤ e ≤ 1)',
    ok: colision.valido,
    valor: colision.n ? `e = ${num(colision.restitucion, 2)}` : 'sin impulso',
    detalle: colision.valido
      ? 'Los vehículos se acercan antes y se separan después, a lo largo de la normal de contacto deducida.'
      : 'Con estos ángulos de salida los vehículos seguirían acercándose después del impacto (e < 0) o rebotarían con más energía de la que traían: revise ángulos y distancias.',
  });

  const semis = ['A', 'B'].map((id) => (inc.max[`v0${id}`] - inc.min[`v0${id}`]) / 2 / inc.nominal[`v0${id}`]);
  const semi = Math.max(...semis);
  checks.push({
    id: 'banda', titulo: 'Banda de incertidumbre estrecha (≤ ±10 %)',
    ok: semi <= 0.1,
    valor: `±${num(100 * semi)} %`,
    detalle: 'Ancho relativo de la banda de la rapidez inicial. Una banda ancha indica que el rango de μ declarado limita las conclusiones.',
  });

  if (geo && trasp) {
    checks.push({
      id: 'sin-traspaso', titulo: 'Los vehículos nunca se traspasan',
      ok: trasp.ok,
      valor: trasp.maxPenetracion < 1e-3 ? 'penetración 0 mm' : `penetración ${num(trasp.maxPenetracion * 1000, 0)} mm`,
      detalle: trasp.ok
        ? `Con rectángulos de ${num(VEHICULO.largo)} × ${num(VEHICULO.ancho)} m, la distancia entre los cuerpos es mayor o igual a cero en todos los instantes de la animación.`
        : `Con estos datos los cuerpos se solaparían hasta ${num(trasp.maxPenetracion, 2)} m (hacia t = ${num(trasp.instante, 2)} s): la evidencia es físicamente incompatible con vehículos rígidos.`,
    });
    checks.push({
      id: 'central', titulo: 'El impacto es central (no hay giro)',
      ok: geo.central,
      valor: `desfase ${num(geo.desfase, 2)} m`,
      detalle: geo.central
        ? 'La fuerza de contacto pasa por los dos centros de masa, así que el modelo de partícula es exacto: ningún vehículo gira por el choque.'
        : 'La fuerza de contacto no pasa por los centros de masa: en la realidad los vehículos girarían y este modelo, que no incluye giro, solo es aproximado.',
    });
    checks.push({
      id: 'rozamiento', titulo: 'Rozamiento entre carrocerías posible',
      ok: geo.muNecesario <= MU_CARROCERIAS_MAX,
      valor: `μc = ${num(geo.muNecesario, 2)}`,
      detalle: `La dirección del impulso exige un rozamiento entre carrocerías de ${num(geo.muNecesario, 2)}; entre metales rara vez supera ${num(MU_CARROCERIAS_MAX, 1)}.`,
    });
  }

  const aprobados = checks.filter((c) => c.ok).length;
  return { checks, aprobados, total: checks.length };
}

/** Frase para el contraste entre lo declarado y lo reconstruido. */
export function fraseDeclaracion(id, c, simDecl) {
  const decl = kmh(c.declarada, 0);
  const banda = `${kmh(c.min, 0)}–${kmh(c.max, 0)} km/h`;
  if (c.veredicto === 'compatible') {
    return `El conductor ${id} declara ${decl} km/h: compatible con la evidencia (${banda}).`;
  }
  const dir = c.veredicto === 'inferior' ? 'por debajo' : 'por encima';
  let cola = '';
  if (!c.alcanzaImpacto) {
    cola = ` Con esa rapidez y las mismas marcas de frenado, su vehículo se habría detenido a ${num(c.faltan)} m del lugar del choque, sin llegar a chocar. Como el choque sí ocurrió, esa versión no es posible.`;
  } else if (!simDecl.colision) {
    cola = ' Con esa versión el otro vehículo no llega al lugar del choque, así que no habría choque. Como el choque sí ocurrió, esa versión no es posible.';
  } else {
    cola = ` Al simularlo, su vehículo termina a ${num(c.errorFinal)} m de donde quedó realmente.`;
  }
  return `El conductor ${id} declara ${decl} km/h: ${dir} de lo que indica la evidencia (${banda}).${cola}`;
}

/**
 * Texto al pie de la escena que muestra la hipótesis de los conductores. Se redacta como condicional
 * ("si fuera cierto…") porque es lo que es: una hipótesis que se contrasta con el choque real.
 * @returns {{negrita:string, texto:string, alerta:boolean}}
 */
export function pieEscenaDeclarada(cmp, simDecl) {
  if (!simDecl.colision) {
    const sin = ['A', 'B'].filter((id) => !simDecl.alcanza[id]);
    const quien = sin.length === 2 ? 'ambos vehículos se detendrían' : `el vehículo ${sin[0]} se detendría`;
    const cuanto = sin.map((id) => `${num(simDecl.faltan[id])} m${sin.length > 1 ? ` (${id})` : ''}`).join(' y ');
    return {
      negrita: 'Si esto fuera cierto, no habría choque.',
      texto: ` Con esas rapideces ${quien} a ${cuanto} del lugar del choque. Pero el choque sí ocurrió, así que esa versión es imposible.`,
      alerta: true,
    };
  }
  return {
    negrita: 'Si esto fuera cierto,',
    texto: ` al detenerse A quedaría a ${num(cmp.A.errorFinal, 1)} m y B a ${num(cmp.B.errorFinal, 1)} m de donde quedaron realmente.`,
    alerta: !cmp.coincide,
  };
}

// ---------------------------------------------------------------------------------------------
// Informe con cuerpo rígido (giro)
// ---------------------------------------------------------------------------------------------
import { inercia } from './rigido.js';

const gradosPorSegundo = (w) => (w * 180) / Math.PI;
/** Orientación final prevista, en grados dentro de (−180, 180], desde +X. */
export const orientacionFinal = (psi) => {
  let d = (psi * 180) / Math.PI;
  d = ((d + 180) % 360 + 360) % 360 - 180;
  return d;
};

/** Razonamiento paso a paso del modelo rígido. */
export function construirPasosRigidos(e, inc, rec) {
  const r = inc.nominal, c = r.contacto, mu = r.mu;
  const L = (formula, sustitucion, resultado) => ({ formula, sustitucion, resultado });
  const IA = inercia(e.mA), IB = inercia(e.mB);
  const J = r.J, Jm = Math.hypot(J.x, J.y);
  const ang = (id) => num(grad(e[`theta${id}`]), 0);
  const rango = c.rango;
  const nInc = (k) => `${kmh(inc.min[k])} – ${kmh(inc.max[k])} km/h`;
  return [
    {
      id: 'datos', titulo: 'Datos de la escena',
      explicacion: 'Se trabaja en el sistema SI. A avanza en +X y B en +Y antes del choque. Los ángulos de salida se miden desde +X, en sentido antihorario, y las distancias se miden sobre el centro de masa de cada vehículo.',
      lineas: [
        L('μ nominal = (μmín + μmáx) / 2', `(${num(e.muMin, 2)} + ${num(e.muMax, 2)}) / 2`, `μ = ${num(mu, 3)}`),
        L('Masas', '', `mA = ${num(e.mA, 0)} kg, mB = ${num(e.mB, 0)} kg`),
        L('Marcas de frenado previas', '', `dpreA = ${num(e.dPreA)} m, dpreB = ${num(e.dPreB)} m`),
        L('Deslizamiento posterior del centro de masa', '', `dpostA = ${num(e.dPostA)} m, dpostB = ${num(e.dPostB)} m`),
        L('Ángulos de salida', '', `θA = ${ang('A')}°, θB = ${ang('B')}°`),
        L('Cuerpos', `rectángulos de ${num(VEHICULO.largo)} × ${num(VEHICULO.ancho)} m`, `IA = ${num(IA, 0)} kg·m², IB = ${num(IB, 0)} kg·m²`),
      ],
    },
    {
      id: 'sin-giro', titulo: 'Primera estimación: del reposo final hacia atrás, sin giro',
      explicacion: 'Teorema trabajo–energía en el deslizamiento posterior: ½·m·u² = μ·m·g·d. Es exacta si el vehículo no gira; si gira, el paso 5 la corrige.',
      lineas: [
        L('u₀ = √(2·μ·g·dpost)  (A)', `√(2 · ${num(mu, 3)} · ${num(G, 2)} · ${num(e.dPostA)})`, `u₀A = ${num(r.u0.A, 2)} m/s`),
        L('u₀ = √(2·μ·g·dpost)  (B)', `√(2 · ${num(mu, 3)} · ${num(G, 2)} · ${num(e.dPostB)})`, `u₀B = ${num(r.u0.B, 2)} m/s`),
      ],
    },
    {
      id: 'contacto', titulo: 'Dónde y cómo se tocan los vehículos',
      explicacion: 'El impulso sobre A, J = mA·(u⃗A − v⃗A), es el mismo para cualquier forma de los cuerpos porque el momento lineal se conserva. Lo que la evidencia no fija es en qué punto del costado ocurrió el golpe: se buscan los golpes posibles (los cuerpos se separan, 0 ≤ e ≤ 1, y el rozamiento entre carrocerías ≤ 0,8) y se elige el que menos hace girar.',
      lineas: [
        L('Impulso sobre A: J = mA·(u⃗A − v⃗A)', `(${num(J.x, 0)}; ${num(J.y, 0)}) N·s`, `|J| = ${num(Jm, 0)} N·s`),
        L('Superficies en contacto', '', c.fam === 'X' ? 'frente de A contra el costado de B' : 'frente de B contra el costado de A'),
        L('Centros de masa en el instante del impacto (cuerpos tangentes)', '', `A en (${num(c.xA, 2)}; 0) m, B en (0; ${num(c.yB, 2)}) m`),
        L('Punto de contacto P', '', `(${num(c.P.x, 2)}; ${num(c.P.y, 2)}) m`),
        L('Restitución en el punto de contacto e = −v′ₙ / vₙ', '', `e = ${num(c.e, 2)}`),
        L('Rozamiento entre carrocerías ρ = |Jt| / Jn', '', `ρ = ${num(Math.abs(c.rho), 2)} (límite ${num(MU_CARROCERIAS_MAX, 1)})`),
      ],
    },
    {
      id: 'giro', titulo: 'El giro que produce el golpe',
      explicacion: 'Un impulso que no pasa por el centro de masa transmite impulso angular r × J. Con I = m(L² + a²)/12, la velocidad angular inmediatamente después es ω = (r × J)/I. El giro disipa parte de la energía y desvía al centro de masa, por eso se corrige en el paso 5.',
      lineas: [
        L('ωA = (rA × J) / IA', `rA = (${num(c.rA.x, 2)}; ${num(c.rA.y, 2)}) m`, `ωA = ${num(r.wA, 2)} rad/s (${num(gradosPorSegundo(r.wA), 0)} °/s)`),
        L('ωB = −(rB × J) / IB', `rB = (${num(c.rB.x, 2)}; ${num(c.rB.y, 2)}) m`, `ωB = ${num(r.wB, 2)} rad/s (${num(gradosPorSegundo(r.wB), 0)} °/s)`),
        L('Energía de giro tras el choque', '½·IA·ωA² + ½·IB·ωB²', `${kJ(r.ekRotacion)} kJ`),
        L('Orientación final prevista (integrando el deslizamiento con fricción en las 4 ruedas)', '', `A ${num(orientacionFinal(r.psiFinalA), 0)}°, B ${num(orientacionFinal(r.psiFinalB), 0)}°`),
        ...(rango ? [L('Giros posibles según dónde pegó (de ωmín a ωmáx)', `${rango.n} golpes posibles`, `ωA ${num(rango.wA[0], 1)} a ${num(rango.wA[1], 1)} rad/s; ωB ${num(rango.wB[0], 1)} a ${num(rango.wB[1], 1)} rad/s`)] : []),
      ],
    },
    {
      id: 'correccion', titulo: 'Del reposo final hacia atrás, corregido por el giro',
      explicacion: 'Con el giro calculado, se simula el deslizamiento de cada vehículo con fricción en las 4 ruedas y se ajusta la velocidad de salida hasta que el centro de masa termine exactamente donde se midió. Si no hay giro, la corrección es nula.',
      lineas: [
        L('Velocidad de salida corregida u⃗A', `u₀A = ${num(r.u0.A, 2)} m/s`, `uA = ${num(r.uA, 2)} m/s a ${num(grad(Math.atan2(r.uAvec.y, r.uAvec.x)), 1)}°`),
        L('Velocidad de salida corregida u⃗B', `u₀B = ${num(r.u0.B, 2)} m/s`, `uB = ${num(r.uB, 2)} m/s a ${num(grad(Math.atan2(r.uBvec.y, r.uBvec.x)), 1)}°`),
        L('Iteraciones y error de posición', '', `${r.iter} iteraciones, error ${num(r.residuo * 1000, 3)} mm`),
      ],
    },
    {
      id: 'conservacion', titulo: 'Conservación del momento: velocidades justo antes del impacto',
      explicacion: 'El momento lineal total se conserva en el impacto aunque haya giro (la fuerza de contacto es interna al sistema). Como A llegaba en +X y B en +Y, cada componente despeja una incógnita.',
      lineas: [
        L('Eje X: mA·vA = mA·uAₓ + mB·uBₓ', `(${num(e.mA * r.uAvec.x, 0)} + ${num(e.mB * r.uBvec.x, 0)}) / ${num(e.mA, 0)}`, `vA = ${num(r.vA, 2)} m/s = ${kmh(r.vA)} km/h`),
        L('Eje Y: mB·vB = mA·uAᵧ + mB·uBᵧ', `(${num(e.mA * r.uAvec.y, 0)} + ${num(e.mB * r.uBvec.y, 0)}) / ${num(e.mB, 0)}`, `vB = ${num(r.vB, 2)} m/s = ${kmh(r.vB)} km/h`),
      ],
    },
    {
      id: 'pre', titulo: 'Hacia atrás por el frenado previo: rapidez al iniciar las marcas',
      explicacion: '½·m·v₀² = ½·m·v² + μ·m·g·dpre.',
      lineas: [
        L('v₀ = √(v² + 2·μ·g·dpre)  (A)', `√(${num(r.vA, 2)}² + 2 · ${num(mu, 3)} · ${num(G, 2)} · ${num(e.dPreA)})`, `v₀A = ${num(r.v0A, 2)} m/s = ${kmh(r.v0A)} km/h`),
        L('v₀ = √(v² + 2·μ·g·dpre)  (B)', `√(${num(r.vB, 2)}² + 2 · ${num(mu, 3)} · ${num(G, 2)} · ${num(e.dPreB)})`, `v₀B = ${num(r.v0B, 2)} m/s = ${kmh(r.v0B)} km/h`),
      ],
    },
    {
      id: 'energia', titulo: 'Energía disipada en la deformación y tipo de colisión',
      explicacion: 'La energía que desaparece entre justo antes y justo después del impacto, contando también la de giro, se invirtió en deformar carrocerías, calor y sonido.',
      lineas: [
        L('Ek antes = ½·mA·vA² + ½·mB·vB²', '', `${kJ(r.ekImpactoAntes)} kJ`),
        L('Ek después = ½·m·u² + ½·I·ω² (ambos)', '', `${kJ(r.ekImpactoDespues)} kJ, de ellos ${kJ(r.ekRotacion)} kJ en giro`),
        L('ΔE = Ek antes − Ek después', `${kJ(r.ekImpactoAntes)} − ${kJ(r.ekImpactoDespues)}`, `${kJ(r.energiaDisipadaChoque)} kJ = ${num(r.porcentajeDisipadoChoque)} % de la energía de impacto`),
        L('Clasificación', 'según el % de energía perdida', r.clasificacion),
        L('Balance: Ek₀ = Wfricción,pre + ΔE + Wfricción,post', `${kJ(r.energiaFriccionPre)} + ${kJ(r.energiaDisipadaChoque)} + ${kJ(r.energiaFriccionPost)}`, `${kJ(r.energiaFriccionPre + r.energiaDisipadaChoque + r.energiaFriccionPost)} kJ  (Ek₀ = ${kJ(r.ekInicial)} kJ)`),
      ],
    },
    {
      id: 'incertidumbre', titulo: 'Propagación de la incertidumbre del coeficiente de fricción',
      explicacion: 'Se repite toda la reconstrucción, con el mismo golpe, en μmín, μ nominal y μmáx. Las rapideces crecen con μ, así que los extremos dan el rango completo.',
      lineas: [
        L('v₀A', '', nInc('v0A')), L('v₀B', '', nInc('v0B')),
        L('vA en el impacto', '', nInc('vA')), L('vB en el impacto', '', nInc('vB')),
      ],
    },
    {
      id: 'verificacion', titulo: 'Verificación obligatoria: simulación hacia adelante',
      explicacion: 'Con las rapideces calculadas se simula el accidente desde el principio, con cuerpos rígidos que giran. Si la reconstrucción es correcta, los centros de masa deben terminar donde quedaron en la escena.',
      lineas: [
        L('Error de posición final, vehículo A', 'distancia simulada − medida', `${num(rec.verif.errorFinalA * 1000, 3)} mm`),
        L('Error de posición final, vehículo B', 'distancia simulada − medida', `${num(rec.verif.errorFinalB * 1000, 3)} mm`),
        L('Resultado', 'tolerancia 0,5 mm', rec.verif.ok ? 'La simulación reproduce la evidencia ✔' : 'La simulación NO reproduce la evidencia ✘'),
      ],
    },
  ];
}

/** Controles de calidad del modelo rígido. */
export function evaluarCalidadRigida(e, inc, rec) {
  const r = inc.nominal, ref = rec.ref, c = ref.contacto;
  const sim = rec.evidencia;
  const checks = [];

  const razon = (() => {
    if (ref.factible && ref.valido) return null;
    if (ref.motivo === 'velocidad-negativa') return 'Las velocidades de salida implican que un vehículo venía en sentido contrario.';
    if (ref.factible && !ref.valido) return `Existe un golpe cuyo impulso es posible, pero después los cuerpos que giran se solaparían hasta ${num(ref.solapamiento.max, 2)} m: haría falta un segundo choque que no está en los datos.`;
    const e_ = Number.isFinite(c.e) ? c.e : NaN;
    if (e_ < 0) return `Justo después del choque los puntos de contacto seguirían acercándose (e = ${num(e_, 2)}): los cuerpos tendrían que atravesarse.`;
    if (e_ > 1) return `El choque devolvería más energía de la que traía (e = ${num(e_, 2)}).`;
    return `El rozamiento entre carrocerías necesario (${num(c.rozamiento, 2)}) supera lo posible entre metales.`;
  })();
  checks.push({
    id: 'factible', titulo: 'Existe un choque entre cuerpos rígidos que explique la evidencia',
    ok: !razon, valor: ref.factible ? `e = ${num(c.e, 2)}, ρ = ${num(Math.abs(c.rho ?? c.rozamiento), 2)}` : 'sin solución',
    detalle: razon ?? 'Se encontró una posición del golpe en la que los cuerpos se separan sin ganar energía, con un rozamiento entre carrocerías creíble y sin solaparse después.',
  });

  checks.push({
    id: 'sin-traspaso', titulo: 'Los cuerpos nunca se traspasan, ni mientras giran',
    ok: rec.trasp.ok,
    valor: rec.trasp.maxPenetracion < 1e-3 ? 'penetración 0 mm' : `penetración ${num(rec.trasp.maxPenetracion * 1000, 0)} mm`,
    detalle: rec.trasp.ok
      ? `Rectángulos de ${num(VEHICULO.largo)} × ${num(VEHICULO.ancho)} m con su orientación real en cada instante de la animación.`
      : `Los cuerpos se solaparían hasta ${num(rec.trasp.maxPenetracion, 2)} m hacia t = ${num(rec.trasp.instante, 2)} s.`,
  });

  checks.push({
    id: 'posiciones', titulo: 'La simulación termina donde dice la evidencia',
    ok: rec.verif.ok,
    valor: `error ${num(Math.max(rec.verif.errorFinalA, rec.verif.errorFinalB) * 1000, 3)} mm`,
    detalle: `Distancia entre el centro de masa simulado y el medido al detenerse: A ${num(rec.verif.errorFinalA * 1000, 3)} mm, B ${num(rec.verif.errorFinalB * 1000, 3)} mm.`,
  });

  const i = sim.muestras.findIndex((m) => m.t >= sim.tImpacto);
  const a = sim.muestras[Math.max(i - 1, 0)], b = sim.muestras[i];
  const pa = Math.hypot(a.pxA + a.pxB, a.pyA + a.pyB), pb = Math.hypot(b.pxA + b.pxB, b.pyA + b.pyB);
  const salto = Math.abs(pb - pa) / pa;
  checks.push({
    id: 'momento', titulo: 'El momento lineal total se conserva en el impacto',
    ok: salto < 0.01, valor: `salto ${num(100 * salto, 2)} %`,
    detalle: `|Σp| pasa de ${num(pa, 0)} a ${num(pb, 0)} kg·m/s entre los dos pasos vecinos al impacto (solo la fricción de 0,01 s).`,
  });

  checks.push({
    id: 'no-crea-energia', titulo: 'El choque no crea energía',
    ok: r.porcentajeDisipadoChoque >= -1e-6, valor: `${num(r.porcentajeDisipadoChoque)} % disipado`,
    detalle: 'La energía cinética total (traslación + giro) justo después del choque no puede superar la de justo antes.',
  });

  checks.push({
    id: 'restitucion', titulo: 'Restitución físicamente posible (0 ≤ e ≤ 1)',
    ok: Number.isFinite(c.e) && c.e >= -1e-6 && c.e <= 1 + 1e-6, valor: `e = ${num(c.e, 2)}`,
    detalle: 'Medida en el punto de contacto, incluyendo la velocidad que añade el giro.',
  });

  const rozamiento = Number.isFinite(c.rho) ? Math.abs(c.rho) : c.rozamiento;
  checks.push({
    id: 'rozamiento', titulo: 'Rozamiento entre carrocerías posible',
    ok: rozamiento <= MU_CARROCERIAS_MAX + 1e-9, valor: `ρ = ${num(rozamiento, 2)}`,
    detalle: `La dirección del impulso exige un rozamiento de ${num(rozamiento, 2)}; entre metales rara vez supera ${num(MU_CARROCERIAS_MAX, 1)}.`,
  });

  const semi = Math.max(...['A', 'B'].map((id) => (inc.max[`v0${id}`] - inc.min[`v0${id}`]) / 2 / inc.nominal[`v0${id}`]));
  checks.push({
    id: 'banda', titulo: 'Banda de incertidumbre estrecha (≤ ±10 %)',
    ok: semi <= 0.1, valor: `±${num(100 * semi)} %`,
    detalle: 'Ancho relativo de la banda de la rapidez inicial. Una banda ancha indica que el margen de μ limita las conclusiones.',
  });

  const gira = Math.abs(r.wA ?? 0) > 0.05 || Math.abs(r.wB ?? 0) > 0.05;
  checks.push({
    id: 'giro', titulo: gira ? 'El choque hace girar a los vehículos' : 'El choque es central: no hay giro',
    ok: true,
    valor: `ωA ${num(r.wA ?? 0, 2)}, ωB ${num(r.wB ?? 0, 2)} rad/s`,
    detalle: gira
      ? `Orientación final prevista: A ${num(orientacionFinal(r.psiFinalA), 0)}°, B ${num(orientacionFinal(r.psiFinalB), 0)}° desde +X. Compárela con la orientación en que quedaron los vehículos: si no coincide, los datos de distancia y ángulo no son compatibles.`
      : 'La fuerza de contacto pasa por los dos centros de masa, así que ningún vehículo gira por el impacto.',
  });

  return { checks, aprobados: checks.filter((k) => k.ok).length, total: checks.length };
}
