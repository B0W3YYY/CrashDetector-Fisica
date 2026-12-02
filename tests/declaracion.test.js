import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  G, propagarIncertidumbre, verificarReconstruccion, ESCENARIO_EJEMPLO,
} from '../src/physics/crash.js';
import {
  derivarColision, velocidadesPostConModelo, simularPar, compararDeclaracion,
  rapidezAlImpactoDeclarada, enriquecerMuestras,
} from '../src/physics/declaracion.js';
import { CASO_PRUEBA, CASO_EJEMPLO, generarCasoHaciaAdelante } from '../src/physics/casoPrueba.js';
import { dictamen, construirPasos, evaluarCalidad, fraseDeclaracion, pieEscenaDeclarada } from '../src/physics/informe.js';
import { configurarContacto, ubicarEnContacto, verificarSinTraspaso } from '../src/physics/geometria.js';

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);

test('derivarColision: la normal es unitaria y la restitución recupera la verdad del caso', () => {
  const e = CASO_PRUEBA.escenario;
  const r = propagarIncertidumbre(e).nominal;
  const c = derivarColision(e, r);
  cerca(Math.hypot(c.n.x, c.n.y), 1, 1e-12);
  assert.ok(c.valido);
  // La verdad usa e = 0,2; las mediciones están redondeadas, así que solo se espera cercanía.
  cerca(c.restitucion, CASO_PRUEBA.verdad.restitucion, 0.05);
});

test('velocidadesPostConModelo conserva el momento total para cualquier rapidez de llegada', () => {
  const e = CASO_PRUEBA.escenario;
  const col = derivarColision(e, propagarIncertidumbre(e).nominal);
  for (const [vA, vB] of [[10, 8], [20, 3], [5, 15]]) {
    const p = velocidadesPostConModelo(e, col, vA, vB);
    cerca(e.mA * p.uA.x + e.mB * p.uB.x, e.mA * vA, 1e-8);
    cerca(e.mA * p.uA.y + e.mB * p.uB.y, e.mB * vB, 1e-8);
  }
});

test('Una declaración igual a la reconstrucción reproduce exactamente la evidencia (ambos casos)', () => {
  for (const caso of [CASO_PRUEBA, CASO_EJEMPLO]) {
    const e = caso.escenario;
    const inc = propagarIncertidumbre(e);
    const r = inc.nominal;
    const par = simularPar(e, r, { vA: r.v0A, vB: r.v0B });
    const cmp = compararDeclaracion(e, inc, { vA: r.v0A, vB: r.v0B }, par.evidencia, par.declaracion);
    assert.ok(par.declaracion.colision, caso.nombre);
    cerca(cmp.A.errorFinal, 0, 1e-9, 'A');
    cerca(cmp.B.errorFinal, 0, 1e-9, 'B');
    assert.equal(cmp.coincide, true);
    assert.ok(verificarReconstruccion(e, par.evidencia).ok);
  }
});

test('Ambas simulaciones comparten el instante de impacto y el paso de tiempo', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  const par = simularPar(e, inc.nominal, CASO_PRUEBA.declaracion);
  cerca(par.evidencia.tImpacto, par.declaracion.tImpacto, 1e-12);
  cerca(par.evidencia.muestras[1].t, par.declaracion.muestras[1].t, 1e-12);
  // En el instante del impacto, la evidencia está en el origen.
  const i = par.evidencia.muestras.findIndex((m) => m.t >= par.T);
  cerca(par.evidencia.muestras[i].xA, 0, 0.1);
  cerca(par.evidencia.muestras[i].yB, 0, 0.1);
});

test('Caso de prueba: la respuesta conocida cae dentro de la banda reconstruida', () => {
  const inc = propagarIncertidumbre(CASO_PRUEBA.escenario);
  const v = CASO_PRUEBA.verdad;
  for (const id of ['A', 'B']) {
    for (const k of [`v0${id}`, `v${id}`]) {
      const real = v[k.replace(id, '') + id];
      assert.ok(real >= inc.min[k] - 0.1 && real <= inc.max[k] + 0.1, `${k}: ${real} en [${inc.min[k]}, ${inc.max[k]}]`);
    }
  }
  // El valor nominal queda a menos del 2 % de la verdad (el error de redondeo del perito es pequeño).
  cerca(inc.nominal.v0A / v.v0A, 1, 0.02);
  cerca(inc.nominal.v0B / v.v0B, 1, 0.02);
  cerca(inc.nominal.porcentajeDisipadoChoque, v.porcentajeDisipado, 1);
});

test('Caso de prueba: μ real está dentro del rango declarado y las entradas son válidas', () => {
  assert.ok(CASO_PRUEBA.verdad.muReal >= CASO_PRUEBA.escenario.muMin);
  assert.ok(CASO_PRUEBA.verdad.muReal <= CASO_PRUEBA.escenario.muMax);
  assert.doesNotThrow(() => propagarIncertidumbre(CASO_PRUEBA.escenario));
});

test('Caso de prueba: A y B declaran 50 km/h; solo B es compatible con la evidencia', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  const par = simularPar(e, inc.nominal, CASO_PRUEBA.declaracion);
  const cmp = compararDeclaracion(e, inc, CASO_PRUEBA.declaracion, par.evidencia, par.declaracion);
  assert.equal(cmp.A.veredicto, 'inferior');
  assert.equal(cmp.B.veredicto, 'compatible');
  assert.equal(cmp.coincide, false);
  // A 50 km/h con las marcas de A (18 m) el vehículo se detiene antes del punto de impacto.
  assert.equal(par.declaracion.alcanza.A, false);
  assert.equal(par.declaracion.colision, false);
  assert.match(fraseDeclaracion('A', cmp.A, par.declaracion), /detenido a 4,\d m del lugar del choque/);
});

test('rapidezAlImpactoDeclarada devuelve NaN si el vehículo se detiene antes', () => {
  assert.ok(Number.isNaN(rapidezAlImpactoDeclarada(5, 20, 0.7)));
  cerca(rapidezAlImpactoDeclarada(20, 10, 0.7), Math.sqrt(400 - 2 * 0.7 * G * 10), 1e-12);
});

test('Declarar una rapidez mayor produce choque más lejos que la evidencia', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  const r = inc.nominal;
  const par = simularPar(e, r, { vA: r.v0A * 1.15, vB: r.v0B * 1.15 });
  const cmp = compararDeclaracion(e, inc, { vA: r.v0A * 1.15, vB: r.v0B * 1.15 }, par.evidencia, par.declaracion);
  assert.equal(cmp.A.veredicto, 'superior');
  assert.ok(par.declaracion.colision);
  assert.ok(cmp.A.errorFinal > 1 && cmp.B.errorFinal > 1);
});

test('enriquecerMuestras añade rumbo y marca de frenado coherentes', () => {
  const e = CASO_PRUEBA.escenario;
  const par = simularPar(e, propagarIncertidumbre(e).nominal, null);
  assert.equal(par.declaracion, null);
  const m = par.evidencia.muestras;
  cerca(m[0].rA, 0, 1e-12);
  cerca(m[0].rB, Math.PI / 2, 1e-12);
  assert.equal(m[0].fA, false); // marcha a velocidad constante al inicio
  assert.ok(m.some((s) => s.fA) && m.some((s) => s.fB));
  assert.equal(enriquecerMuestras(par.evidencia), par.evidencia); // idempotente
});

test('generarCasoHaciaAdelante conserva el momento (verdad física coherente)', () => {
  const c = generarCasoHaciaAdelante({
    mA: 1300, mB: 1800, muReal: 0.7, v0A: 20, v0B: 15, dPreA: 10, dPreB: 6,
    alfaGrados: 40, restitucion: 0.3, muMin: 0.6, muMax: 0.8, vLimA: 13.9, vLimB: 13.9,
  });
  const inc = propagarIncertidumbre(c.escenario);
  cerca(inc.nominal.v0A / c.verdad.v0A, 1, 0.03);
});

test('dictamen: frase legible con ± y veredicto frente al límite', () => {
  const e = CASO_PRUEBA.escenario;
  const d = dictamen(e, propagarIncertidumbre(e));
  assert.match(d[0].frase, /^El vehículo A circulaba a \d+ ± \d+ km\/h en una vía de 50 km\/h\.$/);
  assert.equal(d[0].veredicto, 'excede');
  assert.equal(d[1].veredicto, 'indeterminado');
});

test('construirPasos: 9 pasos, cada uno con fórmulas y resultados', () => {
  const e = CASO_PRUEBA.escenario;
  const inc = propagarIncertidumbre(e);
  const par = simularPar(e, inc.nominal, null);
  const pasos = construirPasos(e, inc, verificarReconstruccion(e, par.evidencia), par.colision, configurarContacto(par.colision));
  assert.equal(pasos.length, 9);
  for (const p of pasos) {
    assert.ok(p.titulo && p.explicacion && p.lineas.length > 0);
    for (const l of p.lineas) assert.ok(l.formula && l.resultado);
  }
});

test('evaluarCalidad: caso consistente aprueba todo; el ejemplo del README advierte de la restitución', () => {
  const ok = (e) => {
    const inc = propagarIncertidumbre(e);
    const par = simularPar(e, inc.nominal, null);
    const geo = configurarContacto(par.colision);
    return evaluarCalidad(e, inc, par.evidencia, par.colision, geo, verificarSinTraspaso(ubicarEnContacto(par.evidencia, geo)));
  };
  const a = ok(CASO_PRUEBA.escenario);
  assert.equal(a.aprobados, a.total, JSON.stringify(a.checks.filter((c) => !c.ok)));
  const b = ok(ESCENARIO_EJEMPLO);
  assert.equal(b.checks.find((c) => c.id === 'restitucion').ok, false);
  assert.equal(b.checks.find((c) => c.id === 'sin-traspaso').ok, false); // el ejemplo implica solapar los cuerpos
  assert.equal(b.checks.find((c) => c.id === 'posiciones').ok, true);
});
