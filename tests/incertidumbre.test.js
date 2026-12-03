import { test } from 'node:test';
import assert from 'node:assert/strict';
import { G, ESCENARIO_EJEMPLO, reconstruirConMu, propagarIncertidumbre } from '../src/physics/crash.js';
import { sensibilidadMedicion, bandaTotal, MARGENES_MEDICION } from '../src/physics/incertidumbre.js';
import { reconstruirConBanda, incertidumbreMedicionRigida } from '../src/physics/reconstruccion.js';
import { CASO_PRUEBA } from '../src/physics/casoPrueba.js';

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);
const E = ESCENARIO_EJEMPLO;
const mu = (E.muMin + E.muMax) / 2;
const particula = (e) => reconstruirConMu(e, mu);
const dato = (s, campo) => s.variables.find((v) => v.campo === campo);

test('Medición — márgenes nulos: ninguna medición cambia la rapidez', () => {
  const s = sensibilidadMedicion(E, particula, { masa: 0, distancia: 0, angulo: 0 });
  assert.equal(s.rss.A, 0); assert.equal(s.rss.B, 0);
  assert.equal(s.suma.A, 0); assert.equal(s.suma.B, 0);
});

test('Medición — analítica: el frenado previo cambia v0 según v0 = √(v² + 2μg·d), sin tocar al otro vehículo', () => {
  const s = sensibilidadMedicion(E, particula);
  const r = particula(E), d = MARGENES_MEDICION.distancia;
  // Se evalúan los dos lados (d ± δ) y se toma el mayor cambio, igual que la librería.
  const esperado = Math.sqrt(r.vA ** 2 + 2 * mu * G * (E.dPreA + d)) - r.v0A;
  const esperadoMenos = r.v0A - Math.sqrt(r.vA ** 2 + 2 * mu * G * (E.dPreA - d));
  cerca(dato(s, 'dPreA').dA, Math.max(esperado, esperadoMenos), 1e-12);
  assert.equal(dato(s, 'dPreA').dB, 0);   // el frenado previo de A no afecta a B
  // A primer orden: Δv0 ≈ μ·g·δ / v0
  cerca(dato(s, 'dPreA').dA, (mu * G * d) / r.v0A, 1e-3);
});

test('Medición — escalar las dos masas por igual no cambia las rapideces (el momento es homogéneo en m)', () => {
  const r1 = particula(E), r2 = particula({ ...E, mA: E.mA * 1.03, mB: E.mB * 1.03 });
  cerca(r2.v0A, r1.v0A, 1e-9); cerca(r2.v0B, r1.v0B, 1e-9);
});

test('Medición — la suma cuadrática nunca supera al peor caso lineal y la banda total contiene la de μ', () => {
  const s = sensibilidadMedicion(E, particula);
  assert.ok(s.rss.A <= s.suma.A + 1e-12 && s.rss.B <= s.suma.B + 1e-12);
  const inc = propagarIncertidumbre(E), t = bandaTotal(inc, s);
  assert.ok(t.A.min <= inc.min.v0A && t.A.max >= inc.max.v0A);
  assert.ok(t.B.min <= inc.min.v0B && t.B.max >= inc.max.v0B);
  assert.ok(s.completa);
});

test('Medición — sin choque nominal posible se rechaza con un mensaje claro', () => {
  assert.throws(() => sensibilidadMedicion(E, () => null), /no es posible/);
});

test('Medición — modelo rígido sobre el caso de prueba: la banda total contiene las velocidades reales y es poco más ancha que la de μ', () => {
  const { inc } = reconstruirConBanda(CASO_PRUEBA.escenario);
  const m = incertidumbreMedicionRigida(CASO_PRUEBA.escenario, inc);
  const v = CASO_PRUEBA.verdad;
  assert.ok(m.total.A.min <= v.v0A && v.v0A <= m.total.A.max);
  assert.ok(m.total.B.min <= v.v0B && v.v0B <= m.total.B.max);
  // Con ±3 % en masa, ±0,1 m y ±1°, el error de medición queda por debajo de 2 km/h en cada vehículo.
  assert.ok(m.rss.A * 3.6 < 2 && m.rss.B * 3.6 < 2, `${m.rss.A * 3.6} ${m.rss.B * 3.6}`);
  assert.ok(m.completa);
});
